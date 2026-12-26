const express = require('express');

const router = express.Router();

/**
 * GET /api/health
 * Basic service health check endpoint.
 */
router.get('/health', (_req, res) => {
  res.status(200).json({ status: 'ok' });
});

module.exports = router;
