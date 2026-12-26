const { pool } = require('../config/db');

/**
 * Convert legal delivery count into cricket overs notation (e.g., 33 -> "5.3").
 * Never uses ordinary decimal division.
 * @param {number} legalBalls
 * @returns {string}
 */
function formatCricketOvers(legalBalls) {
  const safeBalls = Math.max(0, Number(legalBalls) || 0);
  const completedOvers = Math.floor(safeBalls / 6);
  const ballsInOver = safeBalls % 6;
  return `${completedOvers}.${ballsInOver}`;
}

/**
 * Compute run rate from total runs and legal balls.
 * @param {number} totalRuns
 * @param {number} legalBalls
 * @returns {string}
 */
function calculateRunRate(totalRuns, legalBalls) {
  if (!legalBalls || legalBalls <= 0) return '0.00';
  return ((totalRuns * 6) / legalBalls).toFixed(2);
}

/**
 * Compute scoreboard summary from a raw array of ball rows.
 * @param {Array} balls
 */
function computeScoreboardFromBalls(balls) {
  let runs = 0;
  let extras = 0;
  let wickets = 0;
  let legalBalls = 0;

  for (const ball of balls) {
    const batterRuns = Number(ball.runs_batter) || 0;
    const ballExtras = Number(ball.extras) || 0;
    runs += batterRuns + ballExtras;
    extras += ballExtras;
    if (ball.wicket) wickets += 1;
    if (ball.is_legal) legalBalls += 1;
  }

  return {
    runs,
    extras,
    wickets,
    legal_balls: legalBalls,
    overs: formatCricketOvers(legalBalls),
    run_rate: calculateRunRate(runs, legalBalls),
  };
}

/**
 * Fetch full match details, innings summaries, and current scoreboard from PostgreSQL.
 * @param {string} matchId
 */
async function getMatchWithScoreboard(matchId) {
  const matchRes = await pool.query('SELECT * FROM matches WHERE id = $1', [matchId]);
  if (matchRes.rowCount === 0) {
    return null;
  }
  const match = matchRes.rows[0];

  const inningsRes = await pool.query(
    'SELECT * FROM innings WHERE match_id = $1 ORDER BY innings_number ASC',
    [matchId]
  );

  const aggRes = await pool.query(
    `SELECT
       innings,
       COALESCE(SUM(runs_batter + extras), 0)::int AS runs,
       COALESCE(SUM(extras), 0)::int AS extras,
       COALESCE(SUM(CASE WHEN wicket THEN 1 ELSE 0 END), 0)::int AS wickets,
       COALESCE(SUM(CASE WHEN is_legal THEN 1 ELSE 0 END), 0)::int AS legal_balls,
       COALESCE(MAX(seq), 0)::int AS last_seq
     FROM balls
     WHERE match_id = $1
     GROUP BY innings`,
    [matchId]
  );

  const statsByInnings = new Map();
  let lastSeq = 0;
  for (const row of aggRes.rows) {
    statsByInnings.set(row.innings, {
      runs: row.runs,
      extras: row.extras,
      wickets: row.wickets,
      legal_balls: row.legal_balls,
      overs: formatCricketOvers(row.legal_balls),
      run_rate: calculateRunRate(row.runs, row.legal_balls),
    });
    if (row.last_seq > lastSeq) {
      lastSeq = row.last_seq;
    }
  }

  const inningsSummaries = inningsRes.rows.map((inn) => {
    const stats = statsByInnings.get(inn.innings_number) || {
      runs: 0,
      extras: 0,
      wickets: 0,
      legal_balls: 0,
      overs: '0.0',
      run_rate: '0.00',
    };
    return {
      innings_number: inn.innings_number,
      batting_team: inn.batting_team,
      bowling_team: inn.bowling_team,
      target_runs: inn.target_runs,
      is_completed: inn.is_completed,
      ...stats,
    };
  });

  const currentInningsSummary =
    inningsSummaries.find((i) => i.innings_number === match.current_innings) ||
    inningsSummaries[0] ||
    null;

  return {
    match,
    innings: inningsSummaries,
    scoreboard: currentInningsSummary,
    last_seq: lastSeq,
  };
}

module.exports = {
  formatCricketOvers,
  calculateRunRate,
  computeScoreboardFromBalls,
  getMatchWithScoreboard,
};
