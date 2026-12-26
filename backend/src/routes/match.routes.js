const express = require('express');
const {
  listMatches,
  getMatchById,
  getMatchBalls,
  simulateMatch,
} = require('../controllers/match.controller');
const {
  submitPrediction,
  listMyPredictions,
  getMatchLeaderboard,
} = require('../controllers/prediction.controller');
const { postChatMessage, getChatHistory } = require('../controllers/chat.controller');
const { askMatch } = require('../controllers/ask.controller');
const { authenticate, requireRole } = require('../middleware/auth.middleware');
const { chatRateLimiter, askRateLimiter } = require('../middleware/rateLimit.middleware');

const router = express.Router();

router.get('/', listMatches);
router.get('/:id', getMatchById);
router.get('/:id/balls', getMatchBalls);
router.get('/:id/leaderboard', getMatchLeaderboard);
router.get('/:id/predictions/me', authenticate, listMyPredictions);
router.post('/:id/predictions', authenticate, requireRole('FAN'), submitPrediction);
router.get('/:id/chat', getChatHistory);
router.post('/:id/chat', authenticate, requireRole('FAN'), chatRateLimiter, postChatMessage);
router.post('/:id/ask', authenticate, requireRole('FAN', 'ADMIN'), askRateLimiter, askMatch);
router.post('/:id/simulate', authenticate, requireRole('ADMIN'), simulateMatch);

module.exports = router;
