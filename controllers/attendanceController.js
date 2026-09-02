const catchAsync = require('../utils/catchAsync');
const AppError = require('../utils/AppError');
const attendanceService = require('../services/attendanceService');
const attendanceCorrectionService = require('../services/attendanceCorrectionService');
const Employee = require('../models/Employee');

// POST /api/attendance/check-in (employee)
const checkIn = catchAsync(async (req, res) => {
  const { latitude, longitude, accuracy } = req.body;
  const attendance = await attendanceService.checkIn(req.user._id, { latitude, longitude, accuracy }, req.file);
  res.status(200).json({ success: true, message: 'Checked in successfully.', attendance });
});

// POST /api/attendance/check-out (employee)
const checkOut = catchAsync(async (req, res) => {
  const { latitude, longitude, accuracy } = req.body;
  const attendance = await attendanceService.checkOut(req.user._id, { latitude, longitude, accuracy }, req.file);
  res.status(200).json({ success: true, message: 'Checked out successfully.', attendance });
});

// POST /api/attendance/break-start (employee)
const breakStart = catchAsync(async (req, res) => {
  const attendance = await attendanceService.startBreak(req.user._id);
  res.status(200).json({ success: true, message: 'Break started.', attendance });
});

// POST /api/attendance/break-end (employee)
const breakEnd = catchAsync(async (req, res) => {
  const attendance = await attendanceService.endBreak(req.user._id);
  res.status(200).json({ success: true, message: 'Break ended.', attendance });
});

// GET /api/attendance/today (employee)
const getToday = catchAsync(async (req, res) => {
  const attendance = await attendanceService.getToday(req.user._id);
  res.status(200).json({ success: true, attendance });
});

// GET /api/attendance/history (employee)
const getHistory = catchAsync(async (req, res) => {
  const { page, limit, from, to } = req.query;
  const result = await attendanceService.getHistory(req.user._id, { page, limit, from, to });
  res.status(200).json({ success: true, ...result });
});

// GET /api/attendance/selfie/:id/:kind — employee can view only their
// own selfies; admin roles (checked in route) can view any.
const getMySelfie = catchAsync(async (req, res) => {
  const { id, kind } = req.params;
  const { url, employeeId } = await attendanceService.getSelfieUrl(id, kind);
  const employee = await Employee.findOne({ user: req.user._id });

  const isOwner = employee && String(employeeId) === String(employee._id);
  const isAdmin = ['super_admin', 'admin', 'hr', 'manager'].includes(req.user.role);
  if (!isOwner && !isAdmin) {
    throw new AppError('You do not have permission to view this selfie.', 403);
  }

  res.redirect(url);
});

// POST /api/attendance/corrections (employee)
const requestCorrection = catchAsync(async (req, res) => {
  const correction = await attendanceCorrectionService.requestCorrection(req.user._id, req.body);
  res.status(201).json({ success: true, message: 'Correction request submitted.', correction });
});

// GET /api/attendance/corrections (employee, own requests)
const listMyCorrections = catchAsync(async (req, res) => {
  const corrections = await attendanceCorrectionService.listMyCorrections(req.user._id);
  res.status(200).json({ success: true, corrections });
});

// ---------- Admin ----------

// GET /api/admin/attendance
const adminListAttendance = catchAsync(async (req, res) => {
  const { date, from, to, employeeId, department, page, limit } = req.query;
  const result = await attendanceService.adminListAttendance({ date, from, to, employeeId, department, page, limit });
  res.status(200).json({ success: true, ...result });
});

// GET /api/admin/attendance/:id/selfie/:kind(checkin|checkout)
const adminGetSelfie = catchAsync(async (req, res) => {
  const { id, kind } = req.params;
  const { url } = await attendanceService.getSelfieUrl(id, kind);
  res.redirect(url);
});

// GET /api/admin/attendance/corrections
const adminListCorrections = catchAsync(async (req, res) => {
  const corrections = await attendanceCorrectionService.adminListCorrections({ status: req.query.status });
  res.status(200).json({ success: true, corrections });
});

// PATCH /api/admin/attendance/corrections/:id
const adminReviewCorrection = catchAsync(async (req, res) => {
  const correction = await attendanceCorrectionService.reviewCorrection(req.params.id, req.user._id, req.body);
  res.status(200).json({ success: true, message: 'Correction reviewed.', correction });
});

module.exports = {
  checkIn,
  checkOut,
  breakStart,
  breakEnd,
  getToday,
  getHistory,
  getMySelfie,
  requestCorrection,
  listMyCorrections,
  adminListAttendance,
  adminGetSelfie,
  adminListCorrections,
  adminReviewCorrection,
};
