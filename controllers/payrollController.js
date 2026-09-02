const catchAsync = require('../utils/catchAsync');
const payrollService = require('../services/payrollService');

// ---------- Admin ----------

// POST /api/admin/payroll/generate
const adminGeneratePayroll = catchAsync(async (req, res) => {
  const { year, month, employeeIds } = req.body;
  const result = await payrollService.generatePayroll({ year, month, employeeIds }, req.user._id);
  res.status(201).json({ success: true, message: 'Payroll generation complete.', ...result });
});

// GET /api/admin/payroll
const adminListPayroll = catchAsync(async (req, res) => {
  const { year, month, status, employeeId, department, page, limit } = req.query;
  const result = await payrollService.adminListPayroll({ year, month, status, employeeId, department, page, limit });
  res.status(200).json({ success: true, ...result });
});

// GET /api/admin/payroll/summary?year=&month=
const adminSummary = catchAsync(async (req, res) => {
  const { year, month } = req.query;
  const summary = await payrollService.adminSummary({ year, month });
  res.status(200).json({ success: true, summary });
});

// GET /api/admin/payroll/:id
const adminGetPayroll = catchAsync(async (req, res) => {
  const result = await payrollService.adminGetPayroll(req.params.id);
  res.status(200).json({ success: true, ...result });
});

// POST /api/admin/payroll/:id/adjustments
const adminAddAdjustment = catchAsync(async (req, res) => {
  const { category, type, amount, reason } = req.body;
  const result = await payrollService.addAdjustment(req.params.id, { category, type, amount, reason }, req.user._id);
  res.status(201).json({ success: true, message: 'Adjustment added.', ...result });
});

// DELETE /api/admin/payroll/:id/adjustments/:adjustmentId
const adminRemoveAdjustment = catchAsync(async (req, res) => {
  const payroll = await payrollService.removeAdjustment(req.params.id, req.params.adjustmentId);
  res.status(200).json({ success: true, message: 'Adjustment removed.', payroll });
});

// PATCH /api/admin/payroll/:id/finalize
const adminFinalizePayroll = catchAsync(async (req, res) => {
  const payroll = await payrollService.finalizePayroll(req.params.id, req.user._id);
  res.status(200).json({ success: true, message: 'Payroll finalized.', payroll });
});

// PATCH /api/admin/payroll/:id/mark-paid
const adminMarkPaid = catchAsync(async (req, res) => {
  const payroll = await payrollService.markPaid(req.params.id, req.user._id);
  res.status(200).json({ success: true, message: 'Payroll marked as paid.', payroll });
});

// GET /api/admin/payroll/:id/payslip
const adminGetPayslip = catchAsync(async (req, res) => {
  const payslip = await payrollService.adminGetPayslip(req.params.id);
  res.status(200).json({ success: true, payslip });
});

// ---------- Employee (self) ----------

// GET /api/payroll/me
const getMyPayrollHistory = catchAsync(async (req, res) => {
  const { page, limit } = req.query;
  const result = await payrollService.getMyPayrollHistory(req.user._id, { page, limit });
  res.status(200).json({ success: true, ...result });
});

// GET /api/payroll/me/payslip?year=&month=
const getMyPayslip = catchAsync(async (req, res) => {
  const { year, month } = req.query;
  const payslip = await payrollService.getMyPayslip(req.user._id, year, month);
  res.status(200).json({ success: true, payslip });
});

module.exports = {
  adminGeneratePayroll,
  adminListPayroll,
  adminSummary,
  adminGetPayroll,
  adminAddAdjustment,
  adminRemoveAdjustment,
  adminFinalizePayroll,
  adminMarkPaid,
  adminGetPayslip,
  getMyPayrollHistory,
  getMyPayslip,
};
