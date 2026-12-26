const { pool } = require('../config/db');

const VALID_BUCKETS = ['0-5', '6-10', '11+'];

/**
 * Determine the actual run bucket for a completed over's total runs (including extras).
 * @param {number} runsInOver
 * @returns {'0-5' | '6-10' | '11+'}
 */
function getActualBucket(runsInOver) {
  if (runsInOver <= 5) return '0-5';
  if (runsInOver <= 10) return '6-10';
  return '11+';
}

/**
 * Award 10 points for exact bucket, 3 for adjacent bucket, 0 otherwise.
 * @param {string} predictedBucket
 * @param {number} runsInOver
 * @returns {number}
 */
function calculatePredictionPoints(predictedBucket, runsInOver) {
  const actualBucket = getActualBucket(runsInOver);
  const predIdx = VALID_BUCKETS.indexOf(predictedBucket);
  const actualIdx = VALID_BUCKETS.indexOf(actualBucket);
  if (predIdx === -1 || actualIdx === -1) return 0;

  const diff = Math.abs(predIdx - actualIdx);
  if (diff === 0) return 10;
  if (diff === 1) return 3;
  return 0;
}

/**
 * Submit a fan prediction inside a transaction with server-side over-start locking.
 */
async function createPrediction({ matchId, userId, innings, over, bucket }) {
  if (!VALID_BUCKETS.includes(bucket)) {
    const err = new Error('Invalid bucket. Allowed values: 0-5, 6-10, 11+');
    err.status = 400;
    throw err;
  }

  if (!Number.isInteger(innings) || (innings !== 1 && innings !== 2)) {
    const err = new Error('Invalid innings. Must be 1 or 2');
    err.status = 400;
    throw err;
  }

  if (!Number.isInteger(over) || over < 0) {
    const err = new Error('Invalid over number. Must be a non-negative integer');
    err.status = 400;
    throw err;
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const matchRes = await client.query('SELECT * FROM matches WHERE id = $1 FOR UPDATE', [matchId]);
    if (matchRes.rowCount === 0) {
      const err = new Error('Match not found');
      err.status = 404;
      throw err;
    }

    const match = matchRes.rows[0];
    if (match.status !== 'LIVE') {
      const err = new Error('Predictions are closed because the match is not live');
      err.status = 409;
      throw err;
    }

    if (over >= match.overs_limit) {
      const err = new Error(`Over must be less than match overs limit (${match.overs_limit})`);
      err.status = 400;
      throw err;
    }

    if (innings < match.current_innings) {
      const err = new Error('Predictions are closed for a completed innings');
      err.status = 409;
      throw err;
    }

    if (innings === match.current_innings) {
      // Lock if any delivery (legal or extra) has already been bowled in or past this over
      const startedCheck = await client.query(
        `SELECT 1 FROM balls
         WHERE match_id = $1 AND innings = $2 AND over_number >= $3
         LIMIT 1`,
        [matchId, innings, over]
      );
      if (startedCheck.rowCount > 0) {
        const err = new Error(`Predictions are locked because over ${over} has already begun`);
        err.status = 409;
        throw err;
      }
    }

    const dupCheck = await client.query(
      `SELECT id FROM predictions
       WHERE match_id = $1 AND user_id = $2 AND innings = $3 AND over_number = $4`,
      [matchId, userId, innings, over]
    );
    if (dupCheck.rowCount > 0) {
      const err = new Error('You have already submitted a prediction for this over');
      err.status = 409;
      throw err;
    }

    const insertRes = await client.query(
      `INSERT INTO predictions (match_id, user_id, innings, over_number, bucket)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, match_id, user_id, innings, over_number, bucket, points, created_at`,
      [matchId, userId, innings, over, bucket]
    );

    await client.query('COMMIT');
    return insertRes.rows[0];
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    if (err.code === '23505') {
      const dupErr = new Error('You have already submitted a prediction for this over');
      dupErr.status = 409;
      throw dupErr;
    }
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Score all unscored predictions for a completed over inside an existing DB transaction.
 * Awards points only once (WHERE points IS NULL).
 * @param {import('pg').PoolClient} client
 * @param {string} matchId
 * @param {number} innings
 * @param {number} overNumber
 */
async function scoreCompletedOver(client, matchId, innings, overNumber) {
  const runsRes = await client.query(
    `SELECT COALESCE(SUM(runs_batter + extras), 0)::int AS runs_in_over
     FROM balls
     WHERE match_id = $1 AND innings = $2 AND over_number = $3`,
    [matchId, innings, overNumber]
  );

  const runsInOver = runsRes.rows[0].runs_in_over;
  const actualBucket = getActualBucket(runsInOver);

  const unscoredRes = await client.query(
    `SELECT id, bucket
     FROM predictions
     WHERE match_id = $1 AND innings = $2 AND over_number = $3 AND points IS NULL
     FOR UPDATE`,
    [matchId, innings, overNumber]
  );

  for (const row of unscoredRes.rows) {
    const pts = calculatePredictionPoints(row.bucket, runsInOver);
    await client.query('UPDATE predictions SET points = $1 WHERE id = $2 AND points IS NULL', [
      pts,
      row.id,
    ]);
  }

  return {
    innings,
    over_number: overNumber,
    runs_in_over: runsInOver,
    actual_bucket: actualBucket,
    scored_count: unscoredRes.rowCount,
  };
}

/**
 * Fetch match leaderboard sorted by total_points DESC, correct_predictions DESC,
 * earliest prediction ASC, user_id ASC.
 * @param {string} matchId
 */
async function getLeaderboard(matchId) {
  const { rows } = await pool.query(
    `SELECT
       u.id AS user_id,
       u.name,
       COALESCE(SUM(COALESCE(p.points, 0)), 0)::int AS total_points,
       COUNT(*) FILTER (WHERE p.points = 10)::int AS correct_predictions,
       COUNT(*)::int AS total_predictions,
       MIN(p.created_at) AS first_prediction_at
     FROM predictions p
     JOIN users u ON u.id = p.user_id
     WHERE p.match_id = $1
     GROUP BY u.id, u.name
     ORDER BY total_points DESC, correct_predictions DESC, first_prediction_at ASC, u.id ASC`,
    [matchId]
  );

  return rows.map((row, idx) => ({
    rank: idx + 1,
    user_id: row.user_id,
    name: row.name,
    total_points: row.total_points,
    correct_predictions: row.correct_predictions,
    total_predictions: row.total_predictions,
  }));
}

/**
 * Fetch all predictions made by a specific user for a match.
 */
async function getUserPredictions(matchId, userId) {
  const { rows } = await pool.query(
    `SELECT id, match_id, user_id, innings, over_number, bucket, points, created_at
     FROM predictions
     WHERE match_id = $1 AND user_id = $2
     ORDER BY innings DESC, over_number DESC`,
    [matchId, userId]
  );
  return rows;
}

module.exports = {
  VALID_BUCKETS,
  getActualBucket,
  calculatePredictionPoints,
  createPrediction,
  scoreCompletedOver,
  getLeaderboard,
  getUserPredictions,
};
