const express = require('express');
const router = express.Router();
const reminderController = require('../controllers/reminderController');
const { verifyToken, authorizeRoles } = require('../middleware/authMiddleware');

router.use(verifyToken);

// Doctor dashboard aggregated widget endpoint
router.get('/doctor-dashboard', authorizeRoles('Doctor'), reminderController.getDoctorDashboardData);

// Notifications endpoints
router.get('/in-app', reminderController.getInAppNotifications);
router.put('/in-app/:id/read', reminderController.markNotificationRead);

// Simulated SMS log endpoint
router.get('/sms', reminderController.getSMSRemindersLog);

module.exports = router;
