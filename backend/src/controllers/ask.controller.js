const { answerMatchQuestion } = require('../services/askMatch.service');

/**
 * POST /api/matches/:id/ask
 */
async function askMatch(req, res, next) {
  try {
    const answer = await answerMatchQuestion(req.params.id, req.body?.question);
    return res.status(200).json({ answer });
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ error: err.message });
    }
    return next(err);
  }
}

module.exports = {
  askMatch,
};
