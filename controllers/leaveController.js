const catchAsync = require('../utils/catchAsync');
const leaveService = require('../services/leaveService');
const leaveTypeService = require('../services/leaveTypeService');
const leaveBalanceService = require('../services/leaveBalanceService');
const Employee = require('../models/Employee');
const AppError = require('../utils/AppError');

// ---------- Employee ----------

// GET /api/leaves/types
const listLeaveTypes = catchAsync(async (req, res) => {
  const leaveTypes = await leaveTypeService.listLeaveTypes({ activeOnly: true });
  res.status(200).json({ success: true, leaveTypes });
});

// GET /api/leaves/balance?year=
const getMyBalance = catchAsync(async (req, res) => {
  const employee = await Employee.findOne({ user: req.user._id });
  if (!employee) throw new AppError('Employee profile not found for this account.', 404);
  const year = req.query.year ? Number(req.query.year) : new Date().getFullYear();
  const balances = await leaveBalanceService.getBalancesForEmployee(employee._id, year);
  res.status(200).json({ success: true, year, balances });
});

// POST /api/leaves
const applyLeave = catchAsync(async (req, res) => {
  const { leaveTypeId, startDate, endDate, reason } = req.body;
  const leaveRequest = await leaveService.applyLeave(req.user._id, { leaveTypeId, startDate, endDate, reason });
  res.status(201).json({ success: true, message: 'Leave request submitted.', leaveRequest });
});

// GET /api/leaves
const listMyRequests = catchAsync(async (req, res) => {
  const { status, page, limit } = req.query;
  const result = await leaveService.listMyRequests(req.user._id, { status, page, limit });
  res.status(200).json({ success: true, ...result });
});

// PATCH /api/leaves/:id/cancel
const cancelMyRequest = catchAsync(async (req, res) => {
  const leaveRequest = await leaveService.cancelMyRequest(req.user._id, req.params.id);
  res.status(200).json({ success: true, message: 'Leave request cancelled.', leaveRequest });
});

// ---------- Admin: leave types ----------

const adminListLeaveTypes = catchAsync(async (req, res) => {
  const leaveTypes = await leaveTypeService.listLeaveTypes({});
  res.status(200).json({ success: true, leaveTypes });
});

const adminCreateLeaveType = catchAsync(async (req, res) => {
  const leaveType = await leaveTypeService.createLeaveType(req.body);
  res.status(201).json({ success: true, message: 'Leave type created.', leaveType });
});

const adminUpdateLeaveType = catchAsync(async (req, res) => {
  const leaveType = await leaveTypeService.updateLeaveType(req.params.id, req.body);
  res.status(200).json({ success: true, message: 'Leave type updated.', leaveType });
});

const adminSetLeaveTypeStatus = catchAsync(async (req, res) => {
  const leaveType = await leaveTypeService.setLeaveTypeStatus(req.params.id, req.body.active);
  res.status(200).json({ success: true, message: 'Leave type status updated.', leaveType });
});

// ---------- Admin: leave requests ----------

const adminListRequests = catchAsync(async (req, res) => {
  const { employeeId, leaveTypeId, status, from, to, page, limit } = req.query;
  const result = await leaveService.adminListRequests({ employeeId, leaveTypeId, status, from, to, page, limit });
  res.status(200).json({ success: true, ...result });
});

const adminApproveRequest = catchAsync(async (req, res) => {
  const leaveRequest = await leaveService.approveRequest(req.params.id, req.user._id, { adminRemark: req.body.adminRemark });
  res.status(200).json({ success: true, message: 'Leave request approved.', leaveRequest });
});

const adminRejectRequest = catchAsync(async (req, res) => {
  const leaveRequest = await leaveService.rejectRequest(req.params.id, req.user._id, { adminRemark: req.body.adminRemark });
  res.status(200).json({ success: true, message: 'Leave request rejected.', leaveRequest });
});

// ---------- Admin: leave balances ----------

const adminListBalances = catchAsync(async (req, res) => {
  const { employeeId, leaveTypeId, year } = req.query;
  const balances = await leaveBalanceService.adminListBalances({ employeeId, leaveTypeId, year });
  res.status(200).json({ success: true, balances });
});

const adminSetAllocation = catchAsync(async (req, res) => {
  const { employeeId, leaveTypeId, year, allocated } = req.body;
  const leaveType = await leaveTypeService.getLeaveTypeById(leaveTypeId);
  const balance = await leaveBalanceService.setAllocation(employeeId, leaveType, Number(year), Number(allocated));
  res.status(200).json({ success: true, message: 'Leave allocation updated.', balance });
});

module.exports = {
  listLeaveTypes,
  getMyBalance,
  applyLeave,
  listMyRequests,
  cancelMyRequest,
  adminListLeaveTypes,
  adminCreateLeaveType,
  adminUpdateLeaveType,
  adminSetLeaveTypeStatus,
  adminListRequests,
  adminApproveRequest,
  adminRejectRequest,
  adminListBalances,
  adminSetAllocation,
};
