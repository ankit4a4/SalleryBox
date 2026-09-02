const mongoose = require('mongoose');
const LeaveRequest = require('../models/LeaveRequest');
const Employee = require('../models/Employee');
const AppError = require('../utils/AppError');
const { dateKeyFor, dayCountInclusive } = require('../utils/dateKey');
const leaveTypeService = require('./leaveTypeService');
const leaveBalanceService = require('./leaveBalanceService');
const notificationService = require('./notificationService');

async function getEmployeeForUser(userId) {
  const employee = await Employee.findOne({ user: userId });
  if (!employee) {
    throw new AppError('Employee profile not found for this account.', 404);
  }
  if (employee.status !== 'active') {
    throw new AppError('Your employee account is inactive.', 403);
  }
  return employee;
}

function isValidDateKey(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(new Date(`${value}T00:00:00Z`).getTime());
}

function calculateTotalDays(startDate, endDate) {
  return dayCountInclusive(startDate, endDate);
}

function toPublicRequest(doc) {
  if (!doc) return null;
  const obj = doc.toObject ? doc.toObject() : doc;
  const leaveType =
    obj.leaveType && obj.leaveType.name
      ? { id: obj.leaveType._id, name: obj.leaveType.name, paid: obj.leaveType.paid }
      : obj.leaveType;
  const employee =
    obj.employee && obj.employee.fullName
      ? { id: obj.employee._id, fullName: obj.employee.fullName, employeeCode: obj.employee.employeeCode, department: obj.employee.department }
      : obj.employee;

  return {
    id: obj._id,
    employee,
    leaveType,
    startDate: obj.startDate,
    endDate: obj.endDate,
    totalDays: obj.totalDays,
    reason: obj.reason,
    status: obj.status,
    adminRemark: obj.adminRemark,
    reviewedAt: obj.reviewedAt,
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
  };
}

/** Checks for any pending/approved leave overlapping [startDate, endDate] for this employee. */
async function hasOverlap(employeeId, startDate, endDate, excludeId) {
  const query = {
    employee: employeeId,
    status: { $in: ['pending', 'approved'] },
    startDate: { $lte: endDate },
    endDate: { $gte: startDate },
  };
  if (excludeId) query._id = { $ne: excludeId };
  const conflict = await LeaveRequest.findOne(query);
  return !!conflict;
}

// ---------- Employee ----------

async function applyLeave(userId, { leaveTypeId, startDate, endDate, reason }) {
  const employee = await getEmployeeForUser(userId);

  if (!mongoose.Types.ObjectId.isValid(leaveTypeId)) {
    throw new AppError('Invalid leave type.', 400);
  }
  if (!isValidDateKey(startDate) || !isValidDateKey(endDate)) {
    throw new AppError('startDate and endDate must be valid dates (YYYY-MM-DD).', 400);
  }
  if (endDate < startDate) {
    throw new AppError('endDate cannot be before startDate.', 400);
  }

  const leaveType = await leaveTypeService.getLeaveTypeById(leaveTypeId);
  if (!leaveType.active) {
    throw new AppError('This leave type is not currently active.', 400);
  }

  if (await hasOverlap(employee._id, startDate, endDate)) {
    throw new AppError('This leave request overlaps an existing pending or approved leave.', 409);
  }

  const totalDays = calculateTotalDays(startDate, endDate);
  const year = Number(startDate.slice(0, 4));

  await leaveBalanceService.reservePending(employee._id, leaveType, year, totalDays);

  let leaveRequest;
  try {
    leaveRequest = await LeaveRequest.create({
      employee: employee._id,
      leaveType: leaveType._id,
      startDate,
      endDate,
      totalDays,
      reason,
      status: 'pending',
    });
  } catch (err) {
    // Roll back the reservation if request creation failed.
    await leaveBalanceService.releasePending(employee._id, leaveType._id, year, totalDays);
    throw err;
  }

  notificationService
    .notifyUser(userId, {
      title: 'Leave request submitted',
      message: `Your leave request for ${startDate} to ${endDate} has been submitted.`,
      type: 'leave_submitted',
      data: { url: '/dashboard' },
    })
    .catch(() => {});

  return toPublicRequest(leaveRequest);
}

async function listMyRequests(userId, { status, page = 1, limit = 20 } = {}) {
  const employee = await getEmployeeForUser(userId);
  const query = { employee: employee._id };
  if (status) query.status = status;

  const pageNum = Math.max(parseInt(page, 10) || 1, 1);
  const limitNum = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100);

  const [items, total] = await Promise.all([
    LeaveRequest.find(query)
      .populate('leaveType', 'name paid')
      .sort({ createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum),
    LeaveRequest.countDocuments(query),
  ]);

  return {
    records: items.map(toPublicRequest),
    pagination: { page: pageNum, limit: limitNum, total, pages: Math.max(Math.ceil(total / limitNum), 1) },
  };
}

async function cancelMyRequest(userId, requestId) {
  const employee = await getEmployeeForUser(userId);
  if (!mongoose.Types.ObjectId.isValid(requestId)) {
    throw new AppError('Invalid leave request id.', 400);
  }

  const leaveRequest = await LeaveRequest.findOne({ _id: requestId, employee: employee._id });
  if (!leaveRequest) {
    throw new AppError('Leave request not found.', 404);
  }

  const today = dateKeyFor();
  const isCancellable =
    leaveRequest.status === 'pending' || (leaveRequest.status === 'approved' && leaveRequest.startDate > today);

  if (!isCancellable) {
    throw new AppError('This leave request can no longer be cancelled.', 409);
  }

  const year = Number(leaveRequest.startDate.slice(0, 4));
  if (leaveRequest.status === 'pending') {
    await leaveBalanceService.releasePending(employee._id, leaveRequest.leaveType, year, leaveRequest.totalDays);
  } else {
    await leaveBalanceService.restoreUsed(employee._id, leaveRequest.leaveType, year, leaveRequest.totalDays);
  }

  leaveRequest.status = 'cancelled';
  await leaveRequest.save();

  notificationService
    .notifyUser(userId, {
      title: 'Leave request cancelled',
      message: `Your leave request for ${leaveRequest.startDate} to ${leaveRequest.endDate} was cancelled.`,
      type: 'leave_cancelled',
      data: { url: '/dashboard' },
    })
    .catch(() => {});

  return toPublicRequest(leaveRequest);
}

// ---------- Admin ----------

async function adminListRequests({ employeeId, leaveTypeId, status, from, to, page = 1, limit = 20 } = {}) {
  const query = {};
  if (employeeId) {
    if (!mongoose.Types.ObjectId.isValid(employeeId)) throw new AppError('Invalid employeeId.', 400);
    query.employee = employeeId;
  }
  if (leaveTypeId) {
    if (!mongoose.Types.ObjectId.isValid(leaveTypeId)) throw new AppError('Invalid leaveTypeId.', 400);
    query.leaveType = leaveTypeId;
  }
  if (status) query.status = status;
  if (from || to) {
    query.startDate = {};
    if (from) query.startDate.$gte = from;
    if (to) query.startDate.$lte = to;
  }

  const pageNum = Math.max(parseInt(page, 10) || 1, 1);
  const limitNum = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100);

  const [items, total, pendingCount, approvedCount, rejectedCount] = await Promise.all([
    LeaveRequest.find(query)
      .populate('employee', 'fullName employeeCode department')
      .populate('leaveType', 'name paid')
      .sort({ createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum),
    LeaveRequest.countDocuments(query),
    LeaveRequest.countDocuments({ status: 'pending' }),
    LeaveRequest.countDocuments({ status: 'approved' }),
    LeaveRequest.countDocuments({ status: 'rejected' }),
  ]);

  return {
    records: items.map(toPublicRequest),
    counts: { pending: pendingCount, approved: approvedCount, rejected: rejectedCount },
    pagination: { page: pageNum, limit: limitNum, total, pages: Math.max(Math.ceil(total / limitNum), 1) },
  };
}

async function approveRequest(requestId, adminUserId, { adminRemark } = {}) {
  if (!mongoose.Types.ObjectId.isValid(requestId)) {
    throw new AppError('Invalid leave request id.', 400);
  }
  const leaveRequest = await LeaveRequest.findById(requestId);
  if (!leaveRequest) {
    throw new AppError('Leave request not found.', 404);
  }
  if (leaveRequest.status !== 'pending') {
    throw new AppError('Only pending requests can be approved.', 409);
  }

  const leaveType = await leaveTypeService.getLeaveTypeById(leaveRequest.leaveType);
  if (!leaveType.active) {
    throw new AppError('This leave type is no longer active.', 400);
  }

  const employee = await Employee.findById(leaveRequest.employee);
  if (!employee || employee.status !== 'active') {
    throw new AppError('Employee is not active.', 400);
  }

  if (await hasOverlap(leaveRequest.employee, leaveRequest.startDate, leaveRequest.endDate, leaveRequest._id)) {
    throw new AppError('This request overlaps another approved/pending leave for the employee.', 409);
  }

  const year = Number(leaveRequest.startDate.slice(0, 4));
  await leaveBalanceService.confirmUsed(leaveRequest.employee, leaveType, year, leaveRequest.totalDays);

  leaveRequest.status = 'approved';
  leaveRequest.adminRemark = adminRemark || null;
  leaveRequest.reviewedBy = adminUserId;
  leaveRequest.reviewedAt = new Date();
  await leaveRequest.save();

  notificationService
    .notifyUser(employee.user, {
      title: 'Leave request approved',
      message: `Your leave request for ${leaveRequest.startDate} to ${leaveRequest.endDate} was approved.`,
      type: 'leave_approved',
      data: { url: '/dashboard' },
    })
    .catch(() => {});

  return toPublicRequest(leaveRequest);
}

async function rejectRequest(requestId, adminUserId, { adminRemark } = {}) {
  if (!mongoose.Types.ObjectId.isValid(requestId)) {
    throw new AppError('Invalid leave request id.', 400);
  }
  const leaveRequest = await LeaveRequest.findById(requestId);
  if (!leaveRequest) {
    throw new AppError('Leave request not found.', 404);
  }
  if (leaveRequest.status !== 'pending') {
    throw new AppError('Only pending requests can be rejected.', 409);
  }

  const year = Number(leaveRequest.startDate.slice(0, 4));
  await leaveBalanceService.releasePending(leaveRequest.employee, leaveRequest.leaveType, year, leaveRequest.totalDays);

  leaveRequest.status = 'rejected';
  leaveRequest.adminRemark = adminRemark || null;
  leaveRequest.reviewedBy = adminUserId;
  leaveRequest.reviewedAt = new Date();
  await leaveRequest.save();

  const employee = await Employee.findById(leaveRequest.employee).select('user');
  if (employee) {
    notificationService
      .notifyUser(employee.user, {
        title: 'Leave request rejected',
        message: `Your leave request for ${leaveRequest.startDate} to ${leaveRequest.endDate} was rejected.`,
        type: 'leave_rejected',
        data: { url: '/dashboard' },
      })
      .catch(() => {});
  }

  return toPublicRequest(leaveRequest);
}

// ---------- Integration helper (used by attendanceService) ----------

/** Returns the approved LeaveRequest covering dateKey for this employee, or null. */
async function getApprovedLeaveForDate(employeeId, dateKey) {
  const leaveRequest = await LeaveRequest.findOne({
    employee: employeeId,
    status: 'approved',
    startDate: { $lte: dateKey },
    endDate: { $gte: dateKey },
  });
  return leaveRequest;
}

module.exports = {
  applyLeave,
  listMyRequests,
  cancelMyRequest,
  adminListRequests,
  approveRequest,
  rejectRequest,
  getApprovedLeaveForDate,
  calculateTotalDays,
};
