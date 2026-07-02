const express = require('express');
const router = express.Router();
const treatmentController = require('../controllers/treatmentController');
const { verifyToken, authorizeRoles } = require('../middleware/authMiddleware');

router.use(verifyToken);

// Accessible by both, but scheduling requires Doctor role
router.get('/', treatmentController.getTreatmentsCatalog);
router.post('/schedule', authorizeRoles('Doctor'), treatmentController.scheduleTreatment);
router.post('/follow-up', authorizeRoles('Doctor'), treatmentController.scheduleFollowUp);

module.exports = router;
