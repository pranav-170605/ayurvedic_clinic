const express = require('express');
const router = express.Router();
const patientController = require('../controllers/patientController');
const { verifyToken, authorizeRoles } = require('../middleware/authMiddleware');

// All patient management routes require verification and are accessible by Doctor
// (Medicine maker can search patients to check history if needed, let's allow both or just Doctor.
// The prompt says: "All clinical workflow happens through the Doctor and Medicine Maker dashboards."
// Doctor dashboard handles registering and editing patients, so Doctor role is required.)
router.use(verifyToken);

router.get('/search', patientController.searchPatients);
router.post('/', authorizeRoles('Doctor'), patientController.createPatient);
router.put('/:id', authorizeRoles('Doctor'), patientController.updatePatient);
router.get('/:id/history', patientController.getPatientHistory);

module.exports = router;
