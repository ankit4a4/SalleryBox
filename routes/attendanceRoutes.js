const express = require('express');
const attendanceController = require('../controllers/attendanceController');
const { requireAuth } = require('../middleware/authMiddleware');
const { requireRole } = require('../middleware/roleMiddleware');
const { selfieUploadMiddleware } = require('../middleware/selfieUpload');
const validate = require('../validators/validate');
const {
  checkInOutValidators,
  historyValidators,
  selfieIdParamValidators,
  requestCorrectionValidators,
} = require('../validators/attendanceValidators');

const router = express.Router();

// All attendance routes require the employee's existing persistent
// session — never a fresh login for the day (Phase 4 requirement).
router.use(requireAuth, requireRole('employee'));

router.post(
  '/check-in',
  selfieUploadMiddleware('selfie'),
  checkInOutValidators,
  validate,
  attendanceController.checkIn
);

router.post(
  '/check-out',
  selfieUploadMiddleware('selfie'),
  checkInOutValidators,
  validate,
  attendanceController.checkOut
);

router.post('/break-start', attendanceController.breakStart);
router.post('/break-end', attendanceController.breakEnd);

router.get('/today', attendanceController.getToday);
router.get('/history', historyValidators, validate, attendanceController.getHistory);

router.get(
  '/selfie/:id/:kind(checkin|checkout)',
  selfieIdParamValidators,
  validate,
  attendanceController.getMySelfie
);

router.post('/corrections', requestCorrectionValidators, validate, attendanceController.requestCorrection);
router.get('/corrections', attendanceController.listMyCorrections);

module.exports = router;
