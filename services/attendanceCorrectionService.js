const mongoose = require('mongoose');
const AttendanceCorrection = require('../models/AttendanceCorrection');
const Attendance = require('../models/Attendance');
const Employee = require('../models/Employee');
const AppError = require('../utils/AppError');
const attendanceService = require('./attendanceService');
const notificationService = require('./notificationService');

// Only these Attendance fields may be changed via a correction — never
// selfie/GPS/status fields, which stay as the original proof-of-attendance.
const CORRECTABLE_FIELDS = ['checkInTime', 'checkOutTime', 'remarks'];

function toPublicCorrection(doc) {
  if (!doc) return null;
  const obj = doc.toObject ? doc.toObject() : doc;
  return {
    id: obj._id,
    employee: obj.employee && obj.employee.fullName
      ? { id: obj.employee._id, fullName: obj.employee.fullName, employeeCode: obj.employee.employeeCode }
      : obj.employee,
    date: obj.date,
    reason: obj.reason,
    requestedChange: obj.requestedChange,
    status: obj.status,
    adminRemark: obj.adminRemark,
    reviewedAt: obj.reviewedAt,
    originalSnapshot: obj.originalSnapshot,
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
  };
}

async function requestCorrection(userId, { date, reason, requestedChange }) {
  const employee = await attendanceService.getEmployeeForUser(userId);

  const filteredChange = {};
  Object.keys(requestedChange || {}).forEach((key) => {
    if (CORRECTABLE_FIELDS.includes(key)) filteredChange[key] = requestedChange[key];
  });
  if (Object.keys(filteredChange).length === 0) {
    throw new AppError('No valid fields were requested for correction.', 400);
  }

  const attendance = await Attendance.findOne({ employee: employee._id, date });

  const correction = await AttendanceCorrection.create({
    employee: employee._id,
    attendance: attendance ? attendance._id : null,
    date,
    reason,
    requestedChange: filteredChange,
    status: 'pending',
  });

  return toPublicCorrection(correction);
}

async function listMyCorrections(userId) {
  const employee = await attendanceService.getEmployeeForUser(userId);
  const items = await AttendanceCorrection.find({ employee: employee._id }).sort({ createdAt: -1 });
  return items.map(toPublicCorrection);
}

async function adminListCorrections({ status } = {}) {
  const query = {};
  if (status) query.status = status;
  const items = await AttendanceCorrection.find(query)
    .populate('employee', 'fullName employeeCode')
    .sort({ createdAt: -1 });
  return items.map(toPublicCorrection);
}

/**
 * Approve applies the requested change to the Attendance record after
 * first snapshotting the fields being overwritten — the original data
 * is never silently discarded.
 */
async function reviewCorrection(correctionId, reviewerUserId, { decision, adminRemark }) {
  if (!mongoose.Types.ObjectId.isValid(correctionId)) {
    throw new AppError('Invalid correction id.', 400);
  }
  if (!['approved', 'rejected'].includes(decision)) {
    throw new AppError('decision must be "approved" or "rejected".', 400);
  }

  const correction = await AttendanceCorrection.findById(correctionId);
  if (!correction) {
    throw new AppError('Correction request not found.', 404);
  }
  if (correction.status !== 'pending') {
    throw new AppError('This correction request has already been reviewed.', 409);
  }

  if (decision === 'approved') {
    let attendance = correction.attendance ? await Attendance.findById(correction.attendance) : null;
    if (!attendance) {
      attendance = await Attendance.findOne({ employee: correction.employee, date: correction.date });
    }
    if (!attendance) {
      attendance = new Attendance({ employee: correction.employee, date: correction.date, status: 'present' });
    }

    const snapshot = {};
    Object.keys(correction.requestedChange).forEach((key) => {
      snapshot[key] = attendance[key];
    });
    correction.originalSnapshot = snapshot;

    Object.keys(correction.requestedChange).forEach((key) => {
      const value = correction.requestedChange[key];
      if (key === 'checkInTime' || key === 'checkOutTime') {
        attendance[key] = value ? new Date(value) : null;
      } else {
        attendance[key] = value;
      }
    });

    await attendance.save();
    correction.attendance = attendance._id;
  }

  correction.status = decision;
  correction.adminRemark = adminRemark || null;
  correction.reviewedBy = reviewerUserId;
  correction.reviewedAt = new Date();
  await correction.save();

  const employee = await Employee.findById(correction.employee).select('user');
  if (employee) {
    notificationService
      .notifyUser(employee.user, {
        title: 'Attendance correction updated',
        message: `Your attendance correction request for ${correction.date} was ${decision}.`,
        type: 'attendance_correction',
        data: { url: '/dashboard' },
      })
      .catch(() => {});
  }

  return toPublicCorrection(correction);
}

module.exports = { requestCorrection, listMyCorrections, adminListCorrections, reviewCorrection };
