const mongoose = require('mongoose');
const Attendance = require('../models/Attendance');
const Employee = require('../models/Employee');
const AppError = require('../utils/AppError');
const companySettingsService = require('../services/companySettingsService');
const { distanceInMeters, isValidCoordinate } = require('../utils/geo');
const { uploadSelfie, deleteSelfie } = require('../utils/cloudinaryUpload');
const { dateKeyFor } = require('../utils/dateKey');
const leaveService = require('./leaveService');
const holidayService = require('./holidayService');
const notificationService = require('./notificationService');

// Standard workday cutoff used only to flag a check-in as 'late'.
// Kept as a simple constant (no separate shift-management phase yet).
const LATE_AFTER_HOUR = 9; // 09:30 local server time
const LATE_AFTER_MINUTE = 30;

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

/**
 * Server-side geofence validation. Throws if coordinates are missing,
 * invalid, or outside the configured radius. Never trusts a
 * client-calculated distance.
 */
async function validateGeofence(latitude, longitude) {
  if (!isValidCoordinate(latitude, longitude)) {
    throw new AppError('Invalid GPS coordinates.', 400);
  }

  const settings = await companySettingsService.getSettings();
  if (settings.officeLatitude === null || settings.officeLongitude === null) {
    throw new AppError('Office location is not configured yet. Contact your admin.', 400);
  }

  const distance = distanceInMeters(latitude, longitude, settings.officeLatitude, settings.officeLongitude);
  const radius = settings.allowedRadiusMeters || 0;

  if (distance > radius) {
    throw new AppError(
      `You are outside the allowed attendance radius (${Math.round(distance)}m away, allowed ${radius}m).`,
      403
    );
  }

  return distance;
}

// Called only after all other check-in/check-out validations pass, so
// we never burn a Cloudinary upload on a request that was going to be
// rejected anyway. Returns { url, publicId }.
async function requireSelfieUpload(file) {
  if (!file) {
    throw new AppError('A selfie photo is required.', 400);
  }
  return uploadSelfie(file.buffer, file.mimetype);
}

function toPublicAttendance(doc) {
  if (!doc) return null;
  const obj = doc.toObject ? doc.toObject() : doc;
  return {
    id: obj._id,
    date: obj.date,
    checkInTime: obj.checkInTime,
    checkOutTime: obj.checkOutTime,
    hasCheckInSelfie: !!obj.checkInSelfie,
    hasCheckOutSelfie: !!obj.checkOutSelfie,
    breaks: obj.breaks || [],
    totalWorkingMinutes: obj.totalWorkingMinutes,
    breakMinutes: obj.breakMinutes,
    status: obj.status,
    remarks: obj.remarks,
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
  };
}

// ---------- Check-in ----------

async function checkIn(userId, { latitude, longitude, accuracy }, selfieFile) {
  const employee = await getEmployeeForUser(userId);
  const now = new Date();
  const today = dateKeyFor(now);

  const holiday = await holidayService.isHoliday(today);
  if (holiday) {
    throw new AppError('Today is a company holiday. Check-in is not required.', 409);
  }
  const onLeave = await leaveService.getApprovedLeaveForDate(employee._id, today);
  if (onLeave) {
    throw new AppError('You are on approved leave today. Check-in is not required.', 409);
  }

  const existing = await Attendance.findOne({ employee: employee._id, date: today });
  if (existing && existing.checkInTime) {
    throw new AppError('You have already checked in today.', 409);
  }

  const distance = await validateGeofence(latitude, longitude);

  // Upload last, once we know the check-in is actually going to happen.
  const { url: checkInSelfieUrl, publicId: checkInSelfiePublicId } = await requireSelfieUpload(selfieFile);

  // Late-after threshold is admin-configurable (Company Settings); fall
  // back to the historical default if a settings doc predates the field.
  const settings = await companySettingsService.getSettings();
  const lateAfterHour = typeof settings.lateAfterHour === 'number' ? settings.lateAfterHour : LATE_AFTER_HOUR;
  const lateAfterMinute = typeof settings.lateAfterMinute === 'number' ? settings.lateAfterMinute : LATE_AFTER_MINUTE;
  const isLate =
    now.getHours() > lateAfterHour ||
    (now.getHours() === lateAfterHour && now.getMinutes() > lateAfterMinute);

  let attendance = existing;
  if (!attendance) {
    attendance = new Attendance({ employee: employee._id, date: today });
  }

  attendance.checkInTime = now;
  attendance.checkInSelfie = checkInSelfieUrl;
  attendance.checkInSelfiePublicId = checkInSelfiePublicId;
  attendance.checkInLatitude = latitude;
  attendance.checkInLongitude = longitude;
  attendance.checkInAccuracy = typeof accuracy === 'number' ? accuracy : null;
  attendance.checkInDistanceMeters = Math.round(distance);
  attendance.status = isLate ? 'late' : 'working';

  try {
    await attendance.save();
  } catch (err) {
    deleteSelfie(checkInSelfiePublicId);
    if (err && err.code === 11000) {
      throw new AppError('You have already checked in today.', 409);
    }
    throw err;
  }

  notificationService
    .notifyUser(userId, {
      title: 'Checked in',
      message: `You checked in successfully at ${now.toLocaleTimeString()}.`,
      type: 'attendance_checkin',
      data: { url: '/dashboard' },
    })
    .catch(() => {});

  return toPublicAttendance(attendance);
}

// ---------- Check-out ----------

async function checkOut(userId, { latitude, longitude, accuracy }, selfieFile) {
  const employee = await getEmployeeForUser(userId);
  const now = new Date();
  const today = dateKeyFor(now);

  const attendance = await Attendance.findOne({ employee: employee._id, date: today });
  if (!attendance || !attendance.checkInTime) {
    throw new AppError('You must check in before checking out.', 409);
  }
  if (attendance.checkOutTime) {
    throw new AppError('You have already checked out today.', 409);
  }
  if (attendance.breaks.some((b) => !b.endedAt)) {
    throw new AppError('End your active break before checking out.', 409);
  }

  const distance = await validateGeofence(latitude, longitude);

  // Upload last, once we know the check-out is actually going to happen.
  const { url: checkOutSelfieUrl, publicId: checkOutSelfiePublicId } = await requireSelfieUpload(selfieFile);

  const breakMinutes = attendance.breaks.reduce((total, b) => {
    if (b.startedAt && b.endedAt) {
      total += Math.max(0, Math.round((b.endedAt.getTime() - b.startedAt.getTime()) / 60000));
    }
    return total;
  }, 0);

  const totalMinutes = Math.max(
    0,
    Math.round((now.getTime() - attendance.checkInTime.getTime()) / 60000) - breakMinutes
  );

  attendance.checkOutTime = now;
  attendance.checkOutSelfie = checkOutSelfieUrl;
  attendance.checkOutSelfiePublicId = checkOutSelfiePublicId;
  attendance.checkOutLatitude = latitude;
  attendance.checkOutLongitude = longitude;
  attendance.checkOutAccuracy = typeof accuracy === 'number' ? accuracy : null;
  attendance.checkOutDistanceMeters = Math.round(distance);
  attendance.breakMinutes = breakMinutes;
  attendance.totalWorkingMinutes = totalMinutes;
  attendance.status = 'checked_out';

  try {
    await attendance.save();
  } catch (err) {
    deleteSelfie(checkOutSelfiePublicId);
    throw err;
  }

  notificationService
    .notifyUser(userId, {
      title: 'Checked out',
      message: `You checked out successfully at ${now.toLocaleTimeString()}.`,
      type: 'attendance_checkout',
      data: { url: '/dashboard' },
    })
    .catch(() => {});

  return toPublicAttendance(attendance);
}

// ---------- Breaks ----------

async function startBreak(userId) {
  const employee = await getEmployeeForUser(userId);
  const today = dateKeyFor();

  const attendance = await Attendance.findOne({ employee: employee._id, date: today });
  if (!attendance || !attendance.checkInTime) {
    throw new AppError('You must check in before starting a break.', 409);
  }
  if (attendance.checkOutTime) {
    throw new AppError('You have already checked out today.', 409);
  }
  if (attendance.breaks.some((b) => !b.endedAt)) {
    throw new AppError('You already have an active break.', 409);
  }

  attendance.breaks.push({ startedAt: new Date(), endedAt: null });
  await attendance.save();
  return toPublicAttendance(attendance);
}

async function endBreak(userId) {
  const employee = await getEmployeeForUser(userId);
  const today = dateKeyFor();

  const attendance = await Attendance.findOne({ employee: employee._id, date: today });
  if (!attendance || !attendance.checkInTime) {
    throw new AppError('You must check in before ending a break.', 409);
  }

  const activeBreak = [...attendance.breaks].reverse().find((b) => !b.endedAt);
  if (!activeBreak) {
    throw new AppError('There is no active break to end.', 409);
  }

  activeBreak.endedAt = new Date();
  await attendance.save();
  return toPublicAttendance(attendance);
}

// ---------- Reads (self) ----------

async function getToday(userId) {
  const employee = await getEmployeeForUser(userId);
  const today = dateKeyFor();
  const attendance = await Attendance.findOne({ employee: employee._id, date: today });
  if (attendance) {
    return toPublicAttendance(attendance);
  }

  // No attendance record yet today — overlay holiday/leave status
  // without persisting a fake record (per Phase 5 spec).
  const holiday = await holidayService.isHoliday(today);
  if (holiday) {
    return { id: null, date: today, status: 'holiday', holidayName: holiday.name };
  }
  const onLeave = await leaveService.getApprovedLeaveForDate(employee._id, today);
  if (onLeave) {
    return { id: null, date: today, status: 'on_leave' };
  }
  return null;
}

async function getHistory(userId, { page = 1, limit = 20, from, to } = {}) {
  const employee = await getEmployeeForUser(userId);

  const query = { employee: employee._id };
  if (from || to) {
    query.date = {};
    if (from) query.date.$gte = from;
    if (to) query.date.$lte = to;
  }

  const pageNum = Math.max(parseInt(page, 10) || 1, 1);
  const limitNum = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100);

  const [items, total] = await Promise.all([
    Attendance.find(query)
      .sort({ date: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum),
    Attendance.countDocuments(query),
  ]);

  return {
    records: items.map(toPublicAttendance),
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      pages: Math.max(Math.ceil(total / limitNum), 1),
    },
  };
}

// ---------- Selfie access (owner or admin only — enforced by caller) ----------

// Returns the Cloudinary URL for a given attendance record's selfie,
// plus the owning employee id so the caller can do its own
// owner/admin permission check.
async function getSelfieUrl(attendanceId, kind) {
  if (!mongoose.Types.ObjectId.isValid(attendanceId)) {
    throw new AppError('Invalid attendance id.', 400);
  }
  const attendance = await Attendance.findById(attendanceId);
  if (!attendance) {
    throw new AppError('Attendance record not found.', 404);
  }
  const url = kind === 'checkout' ? attendance.checkOutSelfie : attendance.checkInSelfie;
  if (!url) {
    throw new AppError('Selfie not found for this record.', 404);
  }
  return { url, employeeId: attendance.employee };
}

// ---------- Admin ----------

async function adminListAttendance({ date, from, to, employeeId, department, page = 1, limit = 20 }) {
  const query = {};

  if (date) {
    query.date = date;
  } else if (from || to) {
    query.date = {};
    if (from) query.date.$gte = from;
    if (to) query.date.$lte = to;
  }

  if (employeeId) {
    if (!mongoose.Types.ObjectId.isValid(employeeId)) {
      throw new AppError('Invalid employee id.', 400);
    }
    query.employee = employeeId;
  } else if (department) {
    const employeeIds = await Employee.find({ department }).select('_id');
    query.employee = { $in: employeeIds.map((e) => e._id) };
  }

  const pageNum = Math.max(parseInt(page, 10) || 1, 1);
  const limitNum = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100);

  const [items, total] = await Promise.all([
    Attendance.find(query)
      .populate('employee', 'fullName employeeCode department designation')
      .sort({ date: -1, createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum),
    Attendance.countDocuments(query),
  ]);

  return {
    records: items.map((doc) => {
      const obj = doc.toObject();
      return {
        ...toPublicAttendance(doc),
        checkInLatitude: obj.checkInLatitude,
        checkInLongitude: obj.checkInLongitude,
        checkInDistanceMeters: obj.checkInDistanceMeters,
        checkOutLatitude: obj.checkOutLatitude,
        checkOutLongitude: obj.checkOutLongitude,
        checkOutDistanceMeters: obj.checkOutDistanceMeters,
        employee: obj.employee
          ? {
              id: obj.employee._id,
              fullName: obj.employee.fullName,
              employeeCode: obj.employee.employeeCode,
              department: obj.employee.department,
              designation: obj.employee.designation,
            }
          : null,
      };
    }),
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      pages: Math.max(Math.ceil(total / limitNum), 1),
    },
  };
}

module.exports = {
  dateKeyFor,
  checkIn,
  checkOut,
  startBreak,
  endBreak,
  getToday,
  getHistory,
  getSelfieUrl,
  adminListAttendance,
  getEmployeeForUser,
};