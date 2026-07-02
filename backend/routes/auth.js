const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const { verifyToken } = require('../middleware/authMiddleware');

// Public route
router.post('/login', authController.login);

// Protected route
router.get('/me', verifyToken, authController.getProfile);

module.exports = router;
