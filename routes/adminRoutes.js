const express = require('express');
const adminDashboardController = require('../controllers/adminDashboardController');
const notificationController = require('../controllers/notificationController');
const attendanceController = require('../controllers/attendanceController');
const leaveController = require('../controllers/leaveController');
const holidayController = require('../controllers/holidayController');
const salaryController = require('../controllers/salaryController');
const payrollController = require('../controllers/payrollController');
const { requireAuth } = require('../middleware/authMiddleware');
const { requireRole } = require('../middleware/roleMiddleware');
const validate = require('../validators/validate');
const { ADMIN_ROLES } = require('../services/authService');
const {
  adminListValidators,
  reviewCorrectionValidators,
} = require('../validators/attendanceValidators');
const {
  createLeaveTypeValidators,
  updateLeaveTypeValidators,
  leaveTypeStatusValidators,
  adminListRequestsValidators,
  reviewLeaveValidators,
  adminBalanceQueryValidators,
  setAllocationValidators,
  leaveIdParamValidators,
} = require('../validators/leaveValidators');
const {
  createHolidayValidators,
  updateHolidayValidators,
  adminListHolidaysValidators,
} = require('../validators/holidayValidators');
const {
  employeeIdParamValidators,
  setSalaryValidators,
  generatePayrollValidators,
  adminListPayrollValidators,
  summaryQueryValidators,
  payrollIdParamValidators,
  adjustmentValidators,
  removeAdjustmentValidators,
} = require('../validators/payrollValidators');
const { broadcastValidators } = require('../validators/notificationValidators');

const router = express.Router();

router.get(
  '/dashboard-stats',
  requireAuth,
  requireRole(...ADMIN_ROLES),
  adminDashboardController.getDashboardStats
);

// --- Phase 4: Attendance management ---
router.use('/attendance', requireAuth, requireRole(...ADMIN_ROLES));

router.get('/attendance', adminListValidators, validate, attendanceController.adminListAttendance);
router.get('/attendance/corrections', attendanceController.adminListCorrections);
router.patch(
  '/attendance/corrections/:id',
  reviewCorrectionValidators,
  validate,
  attendanceController.adminReviewCorrection
);
router.get('/attendance/:id/selfie/:kind(checkin|checkout)', attendanceController.adminGetSelfie);

// --- Phase 5: Leave management ---
router.use('/leave-types', requireAuth, requireRole(...ADMIN_ROLES));
router.get('/leave-types', leaveController.adminListLeaveTypes);
router.post('/leave-types', createLeaveTypeValidators, validate, leaveController.adminCreateLeaveType);
router.put('/leave-types/:id', updateLeaveTypeValidators, validate, leaveController.adminUpdateLeaveType);
router.patch('/leave-types/:id/status', leaveTypeStatusValidators, validate, leaveController.adminSetLeaveTypeStatus);

router.use('/leave-requests', requireAuth, requireRole(...ADMIN_ROLES));
router.get('/leave-requests', adminListRequestsValidators, validate, leaveController.adminListRequests);
router.patch(
  '/leave-requests/:id/approve',
  leaveIdParamValidators,
  reviewLeaveValidators,
  validate,
  leaveController.adminApproveRequest
);
router.patch(
  '/leave-requests/:id/reject',
  leaveIdParamValidators,
  reviewLeaveValidators,
  validate,
  leaveController.adminRejectRequest
);

router.use('/leave-balances', requireAuth, requireRole(...ADMIN_ROLES));
router.get('/leave-balances', adminBalanceQueryValidators, validate, leaveController.adminListBalances);
router.put('/leave-balances', setAllocationValidators, validate, leaveController.adminSetAllocation);

// --- Phase 5: Holidays ---
router.use('/holidays', requireAuth, requireRole(...ADMIN_ROLES));
router.get('/holidays', adminListHolidaysValidators, validate, holidayController.adminListHolidays);
router.post('/holidays', createHolidayValidators, validate, holidayController.adminCreateHoliday);
router.put('/holidays/:id', updateHolidayValidators, validate, holidayController.adminUpdateHoliday);
router.delete('/holidays/:id', holidayController.adminDeleteHoliday);

// --- Phase 6: Salary management ---
router.use('/salary', requireAuth, requireRole(...ADMIN_ROLES));
router.post('/salary/:employeeId', setSalaryValidators, validate, salaryController.adminSetSalary);
router.get('/salary/:employeeId', employeeIdParamValidators, validate, salaryController.adminGetCurrentSalary);
router.get(
  '/salary/:employeeId/history',
  employeeIdParamValidators,
  validate,
  salaryController.adminGetSalaryHistory
);

// --- Phase 6: Payroll management ---
router.use('/payroll', requireAuth, requireRole(...ADMIN_ROLES));
router.post('/payroll/generate', generatePayrollValidators, validate, payrollController.adminGeneratePayroll);
router.get('/payroll/summary', summaryQueryValidators, validate, payrollController.adminSummary);
router.get('/payroll', adminListPayrollValidators, validate, payrollController.adminListPayroll);
router.get('/payroll/:id', payrollIdParamValidators, validate, payrollController.adminGetPayroll);
router.get('/payroll/:id/payslip', payrollIdParamValidators, validate, payrollController.adminGetPayslip);
router.post('/payroll/:id/adjustments', adjustmentValidators, validate, payrollController.adminAddAdjustment);
router.delete(
  '/payroll/:id/adjustments/:adjustmentId',
  removeAdjustmentValidators,
  validate,
  payrollController.adminRemoveAdjustment
);
router.patch('/payroll/:id/finalize', payrollIdParamValidators, validate, payrollController.adminFinalizePayroll);
router.patch('/payroll/:id/mark-paid', payrollIdParamValidators, validate, payrollController.adminMarkPaid);

// --- Phase 7: Admin company-wide notification broadcast ---
router.post(
  '/notifications/broadcast',
  requireAuth,
  requireRole(...ADMIN_ROLES),
  broadcastValidators,
  validate,
  notificationController.adminBroadcast
);

module.exports = router;
