const catchAsync = require('../utils/catchAsync');
const salaryService = require('../services/salaryService');
const Employee = require('../models/Employee');
const AppError = require('../utils/AppError');

// ---------- Admin ----------

// POST /api/admin/salary/:employeeId
const adminSetSalary = catchAsync(async (req, res) => {
  const structure = await salaryService.setSalary(req.params.employeeId, req.body, req.user._id);
  res.status(201).json({ success: true, message: 'Salary structure saved.', structure });
});

// GET /api/admin/salary/:employeeId
const adminGetCurrentSalary = catchAsync(async (req, res) => {
  const structure = await salaryService.getCurrentStructurePublic(req.params.employeeId);
  res.status(200).json({ success: true, structure });
});

// GET /api/admin/salary/:employeeId/history
const adminGetSalaryHistory = catchAsync(async (req, res) => {
  const history = await salaryService.getHistory(req.params.employeeId);
  res.status(200).json({ success: true, history });
});

// ---------- Employee (self) ----------

async function getSelfEmployee(req) {
  const employee = await Employee.findOne({ user: req.user._id });
  if (!employee) throw new AppError('Employee profile not found for this account.', 404);
  return employee;
}

// GET /api/salary/me
const getMySalary = catchAsync(async (req, res) => {
  const employee = await getSelfEmployee(req);
  const structure = await salaryService.getCurrentStructurePublic(employee._id);
  res.status(200).json({ success: true, structure });
});

// GET /api/salary/me/history
const getMySalaryHistory = catchAsync(async (req, res) => {
  const employee = await getSelfEmployee(req);
  const history = await salaryService.getHistory(employee._id);
  res.status(200).json({ success: true, history });
});

module.exports = {
  adminSetSalary,
  adminGetCurrentSalary,
  adminGetSalaryHistory,
  getMySalary,
  getMySalaryHistory,
};
