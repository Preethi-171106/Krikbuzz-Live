const { pool } = require('../config/db');
const {
  createPrediction,
  getLeaderboard,
  getUserPredictions,
} = require('../services/prediction.service');

/**
 * POST /api/matches/:id/predictions
 */
async function submitPrediction(req, res, next) {
  try {
    const matchId = req.params.id;
    const { innings, over, bucket } = req.body || {};

    const prediction = await createPrediction({
      matchId,
      userId: req.user.id,
      innings: Number(innings),
      over: Number(over),
      bucket,
    });

    return res.status(201).json({ prediction });
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ error: err.message });
    }
    return next(err);
  }
}

/**
 * GET /api/matches/:id/predictions/me
 */
async function listMyPredictions(req, res, next) {
  try {
    const matchId = req.params.id;
    const matchCheck = await pool.query('SELECT id FROM matches WHERE id = $1', [matchId]);
    if (matchCheck.rowCount === 0) {
      return res.status(404).json({ error: 'Match not found' });
    }

    const predictions = await getUserPredictions(matchId, req.user.id);
    return res.status(200).json({ predictions });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/matches/:id/leaderboard
 */
async function getMatchLeaderboard(req, res, next) {
  try {
    const matchId = req.params.id;
    const matchCheck = await pool.query('SELECT id FROM matches WHERE id = $1', [matchId]);
    if (matchCheck.rowCount === 0) {
      return res.status(404).json({ error: 'Match not found' });
    }

    const leaderboard = await getLeaderboard(matchId);
    return res.status(200).json({ leaderboard });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  submitPrediction,
  listMyPredictions,
  getMatchLeaderboard,
};
