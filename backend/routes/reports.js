const express = require('express');
const router = express.Router();
const reportController = require('../controllers/reportController');
const { verifyToken, authorizeRoles } = require('../middleware/authMiddleware');

// Report generation is restricted to the Doctor
router.use(verifyToken, authorizeRoles('Doctor'));

router.get('/patient/:id', reportController.getPatientReport);
router.get('/treatments', reportController.getTreatmentReport);
router.get('/medicines', reportController.getMedicineReport);
router.get('/follow-ups', reportController.getFollowUpReport);
router.get('/daily', reportController.getDailyReport);
router.get('/monthly', reportController.getMonthlyReport);

module.exports = router;
