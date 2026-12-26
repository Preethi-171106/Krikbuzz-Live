const { pool } = require('../config/db');
const { getMatchWithScoreboard } = require('../services/scoreboard.service');
const {
  generateNextBall,
  startSimulator,
  stopSimulator,
  isSimulatorRunning,
  resetMatch,
} = require('../services/simulator.service');

/**
 * GET /api/matches
 * Lists all matches with their current scoreboard summary.
 */
async function listMatches(_req, res, next) {
  try {
    const { rows } = await pool.query('SELECT id FROM matches ORDER BY created_at DESC');
    const matches = await Promise.all(rows.map((r) => getMatchWithScoreboard(r.id)));
    return res.status(200).json({ matches: matches.filter(Boolean) });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/matches/:id
 * Returns match metadata, innings details, and current scoreboard.
 */
async function getMatchById(req, res, next) {
  try {
    const data = await getMatchWithScoreboard(req.params.id);
    if (!data) {
      return res.status(404).json({ error: 'Match not found' });
    }
    return res.status(200).json(data);
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/matches/:id/balls?since=0
 * Returns deliveries in ascending sequence order (seq > since).
 */
async function getMatchBalls(req, res, next) {
  try {
    const matchId = req.params.id;
    const matchCheck = await pool.query('SELECT id FROM matches WHERE id = $1', [matchId]);
    if (matchCheck.rowCount === 0) {
      return res.status(404).json({ error: 'Match not found' });
    }

    const sinceRaw = Number(req.query.since);
    const since = Number.isFinite(sinceRaw) && sinceRaw >= 0 ? Math.floor(sinceRaw) : 0;

    const { rows } = await pool.query(
      `SELECT id, match_id, innings, seq, over_number, ball_number,
              batter, bowler, runs_batter, extras, total_runs,
              wicket, dismissal_type, is_legal, commentary, created_at
       FROM balls
       WHERE match_id = $1 AND seq > $2
       ORDER BY seq ASC`,
      [matchId, since]
    );

    return res.status(200).json({ balls: rows });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/matches/:id/simulate
 * ADMIN-only endpoint to control or step the ball simulator.
 */
async function simulateMatch(req, res, next) {
  try {
    const matchId = req.params.id;
    const matchCheck = await pool.query('SELECT id FROM matches WHERE id = $1', [matchId]);
    if (matchCheck.rowCount === 0) {
      return res.status(404).json({ error: 'Match not found' });
    }

    const action = req.body?.action || 'step';

    if (action === 'start') {
      startSimulator(matchId);
      return res.status(200).json({ message: 'Simulator started', running: isSimulatorRunning() });
    }

    if (action === 'stop') {
      stopSimulator();
      return res.status(200).json({ message: 'Simulator stopped', running: isSimulatorRunning() });
    }

    if (action === 'reset') {
      const resetResult = await resetMatch(matchId);
      return res.status(200).json({
        message: 'Demo match reset successfully',
        ...resetResult,
      });
    }

    const ball = await generateNextBall(matchId);
    return res.status(200).json({
      message: ball ? 'Delivery simulated' : 'Match is not live or simulator busy',
      ball,
      running: isSimulatorRunning(),
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listMatches,
  getMatchById,
  getMatchBalls,
  simulateMatch,
};
