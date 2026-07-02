const express = require('express');
const router = express.Router();
const prescriptionController = require('../controllers/prescriptionController');
const { verifyToken, authorizeRoles } = require('../middleware/authMiddleware');

// All prescription routes require authentication
router.use(verifyToken);

// Doctor specific routes
router.post('/', authorizeRoles('Doctor'), prescriptionController.createPrescription);
router.put('/:id/send', authorizeRoles('Doctor'), prescriptionController.sendPrescription);

// Medicine Maker specific routes
router.get('/pending', authorizeRoles('MedicineMaker'), prescriptionController.getPendingPrescriptions);
router.put('/:id/status', authorizeRoles('MedicineMaker'), prescriptionController.updateStatus);
router.get('/maker-stats', authorizeRoles('MedicineMaker'), prescriptionController.getMakerStats);

module.exports = router;
