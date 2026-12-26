const express = require('express');
const { signup, login, getMe } = require('../controllers/auth.controller');
const { authenticate, requireRole } = require('../middleware/auth.middleware');

const router = express.Router();

router.post('/signup', signup);
router.post('/login', login);
router.get('/me', authenticate, getMe);
router.get('/admin-test', authenticate, requireRole('ADMIN'), (req, res) => {
  res.status(200).json({ message: 'Admin access granted', user: req.user });
});

module.exports = router;
