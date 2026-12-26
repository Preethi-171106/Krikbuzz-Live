const allLimiters = [];

/**
 * Create an in-memory sliding-window per-user rate limiter middleware.
 * @param {{ windowMs: number, maxRequests: number, message: string }} options
 */
function createRateLimiter({ windowMs, maxRequests, message }) {
  /** @type {Map<number, number[]>} */
  const userTimestamps = new Map();
  allLimiters.push(userTimestamps);

  return function rateLimiter(req, res, next) {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const now = Date.now();
    const windowStart = now - windowMs;
    const recent = (userTimestamps.get(userId) || []).filter((ts) => ts > windowStart);

    if (recent.length >= maxRequests) {
      userTimestamps.set(userId, recent);
      return res.status(429).json({ error: message });
    }

    recent.push(now);
    userTimestamps.set(userId, recent);
    return next();
  };
}

const chatRateLimiter = createRateLimiter({
  windowMs: 10 * 1000,
  maxRequests: 5,
  message: 'Rate limit exceeded. Maximum 5 messages per 10 seconds.',
});

const askRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 10,
  message: 'Rate limit exceeded. Maximum 10 AI questions per minute.',
});

function resetRateLimiter() {
  for (const map of allLimiters) {
    map.clear();
  }
}

module.exports = {
  createRateLimiter,
  chatRateLimiter,
  askRateLimiter,
  resetRateLimiter,
};
