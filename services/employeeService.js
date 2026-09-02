const mongoose = require('mongoose');
const Employee = require('../models/Employee');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const sessionService = require('./sessionService');
const Attendance = require('../models/Attendance');
const AttendanceCorrection = require('../models/AttendanceCorrection');
const LeaveRequest = require('../models/LeaveRequest');
const LeaveBalance = require('../models/LeaveBalance');
const Payroll = require('../models/Payroll');
const PayrollAdjustment = require('../models/PayrollAdjustment');
const SalaryStructure = require('../models/SalaryStructure');

/**
 * Shapes an Employee doc (with `user` and `manager` populated) into the
 * API response format. Never exposes passwordHash/session data — those
 * live on User and are excluded by the population `select`.
 */
function toPublicEmployee(employeeDoc) {
  if (!employeeDoc) return null;
  const obj = employeeDoc.toObject ? employeeDoc.toObject() : employeeDoc;

  return {
    id: obj._id,
    // These fields may be entirely absent on the doc (see model comment
    // on the sparse unique index) rather than stored as null — normalize
    // to null so the API shape stays consistent either way.
    employeeCode: obj.employeeCode ?? null,
    fullName: obj.fullName,
    email: obj.email ?? null,
    mobile: obj.user && obj.user.mobile ? obj.user.mobile : null,
    accountStatus: obj.user && obj.user.status ? obj.user.status : null,
    profilePhoto: obj.profilePhoto,
    dateOfBirth: obj.dateOfBirth,
    dateOfJoining: obj.dateOfJoining,
    department: obj.department,
    designation: obj.designation,
    manager:
      obj.manager && obj.manager.fullName
        ? { id: obj.manager._id, fullName: obj.manager.fullName, employeeCode: obj.manager.employeeCode }
        : null,
    salary: obj.salary,
    emergencyContact: obj.emergencyContact || null,
    address: obj.address || null,
    status: obj.status,
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
  };
}

function populateEmployee(query) {
  return query.populate('user', 'mobile status role').populate('manager', 'fullName employeeCode');
}

async function assertMobileAvailable(mobile) {
  const existing = await User.findOne({ mobile });
  if (existing) {
    throw new AppError('An account with this mobile number already exists.', 409);
  }
}

async function assertEmailAvailable(email, excludeEmployeeId = null) {
  if (!email) return;
  const query = { email: email.toLowerCase() };
  if (excludeEmployeeId) query._id = { $ne: excludeEmployeeId };
  const existing = await Employee.findOne(query);
  if (existing) {
    throw new AppError('An employee with this email already exists.', 409);
  }
}

async function assertEmployeeCodeAvailable(employeeCode, excludeEmployeeId = null) {
  if (!employeeCode) return;
  const query = { employeeCode };
  if (excludeEmployeeId) query._id = { $ne: excludeEmployeeId };
  const existing = await Employee.findOne(query);
  if (existing) {
    throw new AppError('An employee with this Employee ID already exists.', 409);
  }
}

async function assertManagerValid(managerId, selfId = null) {
  if (!managerId) return;
  if (!mongoose.Types.ObjectId.isValid(managerId)) {
    throw new AppError('Invalid manager reference.', 400);
  }
  if (selfId && String(managerId) === String(selfId)) {
    throw new AppError('An employee cannot be their own manager.', 400);
  }
  const manager = await Employee.findById(managerId);
  if (!manager) {
    throw new AppError('Selected manager does not exist.', 400);
  }
}

/**
 * Creates the auth User (pending_setup, role 'employee') plus the linked
 * Employee profile — mirrors the pattern already used by
 * scripts/seedTestAccounts.js. The employee completes account setup via
 * the existing send-otp / verify-otp / set-password flow (Phase 2),
 * unchanged here.
 */
async function createEmployee(payload, createdByUserId) {
  const {
    mobile, fullName, email, employeeCode, department, designation, manager,
    dateOfBirth, dateOfJoining, salary, emergencyContact, address, profilePhoto,
  } = payload;

  await assertMobileAvailable(mobile);
  await assertEmailAvailable(email);
  await assertEmployeeCodeAvailable(employeeCode);
  await assertManagerValid(manager);

  const user = await User.create({ mobile, role: 'employee', status: 'pending_setup' });

  let employee;
  try {
    employee = await Employee.create({
      user: user._id,
      fullName,
      // Deliberately omitted (not set to null) when blank: email/employeeCode
      // have a sparse unique index, which only skips documents where the
      // field is *missing*. Explicitly storing null for every employee
      // without an email/code would make them all collide on that null
      // value — which is exactly what was causing the false-positive
      // "employee already exists" error.
      ...(email ? { email: email.toLowerCase() } : {}),
      ...(employeeCode ? { employeeCode } : {}),
      department: department || null,
      designation: designation || null,
      manager: manager || null,
      dateOfBirth: dateOfBirth || null,
      dateOfJoining: dateOfJoining || null,
      salary: salary === undefined || salary === null || salary === '' ? null : salary,
      emergencyContact: emergencyContact || null,
      address: address || null,
      profilePhoto: profilePhoto || null,
      createdBy: createdByUserId || null,
    });
  } catch (err) {
    // Roll back the orphan User if Employee creation failed, so a
    // partial failure doesn't block re-using this mobile number.
    await User.deleteOne({ _id: user._id });
    if (err && err.code === 11000) {
      throw new AppError('An employee with these details already exists.', 409);
    }
    throw err;
  }

  user.employee = employee._id;
  await user.save();

  const populated = await populateEmployee(Employee.findById(employee._id));
  return toPublicEmployee(populated);
}

async function getEmployeeById(employeeId) {
  if (!mongoose.Types.ObjectId.isValid(employeeId)) {
    throw new AppError('Invalid employee id.', 400);
  }
  const employee = await populateEmployee(Employee.findById(employeeId));
  if (!employee) {
    throw new AppError('Employee not found.', 404);
  }
  return toPublicEmployee(employee);
}

/**
 * Looks up an employee profile by the authenticated User's id — never
 * by a client-supplied employee id — so an employee can only ever
 * reach their own profile via GET /api/employees/me.
 */
async function getEmployeeByUserId(userId) {
  const employee = await populateEmployee(Employee.findOne({ user: userId }));
  if (!employee) {
    throw new AppError('Employee profile not found for this account.', 404);
  }
  return toPublicEmployee(employee);
}

async function listEmployees({ search, department, designation, status, page = 1, limit = 20 }) {
  const query = {};
  if (department) query.department = department;
  if (designation) query.designation = designation;
  if (status) query.status = status;

  if (search && search.trim()) {
    const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'i');
    const matchingUsers = await User.find({ mobile: regex }).select('_id');

    query.$or = [
      { fullName: regex },
      { email: regex },
      { employeeCode: regex },
      { user: { $in: matchingUsers.map((u) => u._id) } },
    ];
  }

  const pageNum = Math.max(parseInt(page, 10) || 1, 1);
  const limitNum = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100);

  const [items, total] = await Promise.all([
    populateEmployee(Employee.find(query))
      .sort({ createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum),
    Employee.countDocuments(query),
  ]);

  return {
    employees: items.map(toPublicEmployee),
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      pages: Math.max(Math.ceil(total / limitNum), 1),
    },
  };
}

async function updateEmployee(employeeId, updates) {
  if (!mongoose.Types.ObjectId.isValid(employeeId)) {
    throw new AppError('Invalid employee id.', 400);
  }
  const employee = await Employee.findById(employeeId);
  if (!employee) {
    throw new AppError('Employee not found.', 404);
  }

  const {
    fullName, email, employeeCode, department, designation, manager,
    dateOfBirth, dateOfJoining, salary, emergencyContact, address, profilePhoto, mobile,
  } = updates;

  if (email !== undefined) {
    const normalized = email ? email.toLowerCase() : null;
    if (normalized !== (employee.email ?? null)) {
      await assertEmailAvailable(normalized, employee._id);
    }
    // Assigning `undefined` (not `null`) makes Mongoose unset the field on
    // save, so it's genuinely missing — required for the sparse unique
    // index to correctly ignore employees with no email. See model comment.
    employee.email = normalized === null ? undefined : normalized;
  }

  if (employeeCode !== undefined) {
    const normalized = employeeCode || null;
    if (normalized !== (employee.employeeCode ?? null)) {
      await assertEmployeeCodeAvailable(normalized, employee._id);
    }
    employee.employeeCode = normalized === null ? undefined : normalized;
  }

  if (manager !== undefined) {
    await assertManagerValid(manager, employee._id);
    employee.manager = manager || null;
  }

  if (fullName !== undefined) employee.fullName = fullName;
  if (department !== undefined) employee.department = department || null;
  if (designation !== undefined) employee.designation = designation || null;
  if (dateOfBirth !== undefined) employee.dateOfBirth = dateOfBirth || null;
  if (dateOfJoining !== undefined) employee.dateOfJoining = dateOfJoining || null;
  if (salary !== undefined) employee.salary = salary === '' ? null : salary;
  if (emergencyContact !== undefined) employee.emergencyContact = emergencyContact;
  if (address !== undefined) employee.address = address;
  if (profilePhoto !== undefined) employee.profilePhoto = profilePhoto;

  try {
    await employee.save();
  } catch (err) {
    if (err && err.code === 11000) {
      throw new AppError('An employee with these details already exists.', 409);
    }
    throw err;
  }

  if (mobile !== undefined) {
    const user = await User.findById(employee.user);
    if (user && mobile !== user.mobile) {
      const existing = await User.findOne({ mobile, _id: { $ne: user._id } });
      if (existing) {
        throw new AppError('An account with this mobile number already exists.', 409);
      }
      user.mobile = mobile;
      await user.save();
    }
  }

  const populated = await populateEmployee(Employee.findById(employee._id));
  return toPublicEmployee(populated);
}

/**
 * Employee self-service profile update (PATCH /employees/me). Identity
 * comes from the authenticated session, never a client-supplied id.
 * Only personal-detail fields are writable here — fullName, mobile,
 * department, designation, employeeCode, manager, salary, and
 * dateOfJoining remain admin-managed (see updateEmployee above) and are
 * silently ignored if present in the payload.
 */
async function updateOwnProfile(userId, updates) {
  const employee = await Employee.findOne({ user: userId });
  if (!employee) {
    throw new AppError('Employee profile not found for this account.', 404);
  }

  const { email, dateOfBirth, emergencyContact, address } = updates;

  if (email !== undefined) {
    const normalized = email ? email.toLowerCase() : null;
    if (normalized !== (employee.email ?? null)) {
      await assertEmailAvailable(normalized, employee._id);
    }
    employee.email = normalized === null ? undefined : normalized;
  }

  if (dateOfBirth !== undefined) employee.dateOfBirth = dateOfBirth || null;
  if (emergencyContact !== undefined) employee.emergencyContact = emergencyContact;
  if (address !== undefined) employee.address = address;

  try {
    await employee.save();
  } catch (err) {
    if (err && err.code === 11000) {
      throw new AppError('An employee with these details already exists.', 409);
    }
    throw err;
  }

  const populated = await populateEmployee(Employee.findById(employee._id));
  return toPublicEmployee(populated);
}

/**
 * Activate/deactivate. Employees are never hard-deleted (soft status
 * only). Deactivating also locks the linked User out of login and
 * invalidates any of their live sessions immediately.
 */
async function setEmployeeStatus(employeeId, status) {
  if (!['active', 'inactive'].includes(status)) {
    throw new AppError('Status must be either "active" or "inactive".', 400);
  }
  if (!mongoose.Types.ObjectId.isValid(employeeId)) {
    throw new AppError('Invalid employee id.', 400);
  }

  const employee = await Employee.findById(employeeId);
  if (!employee) {
    throw new AppError('Employee not found.', 404);
  }

  employee.status = status;
  await employee.save();

  const user = await User.findById(employee.user);
  if (user) {
    if (status === 'inactive' && user.status === 'active') {
      user.status = 'disabled';
      user.sessionVersion += 1;
      await user.save();
      await sessionService.revokeAllSessionsForUser(user._id);
    } else if (status === 'active' && user.status === 'disabled') {
      user.status = 'active';
      await user.save();
    }
  }

  const populated = await populateEmployee(Employee.findById(employee._id));
  return toPublicEmployee(populated);
}

/**
 * Permanently removes an Employee and their linked User account.
 *
 * This is a *hard* delete (unlike setEmployeeStatus, which only toggles
 * active/inactive). To avoid leaving dangling references and silently
 * corrupting historical records, deletion is blocked if the employee has
 * any attendance/leave/payroll/salary history, or if they're set as
 * another employee's manager. In those cases, deactivating the employee
 * (setEmployeeStatus) is the correct action instead — this function tells
 * the caller as much via the error message.
 */
async function deleteEmployee(employeeId) {
  if (!mongoose.Types.ObjectId.isValid(employeeId)) {
    throw new AppError('Invalid employee id.', 400);
  }

  const employee = await Employee.findById(employeeId);
  if (!employee) {
    throw new AppError('Employee not found.', 404);
  }

  const [
    attendanceCount,
    correctionCount,
    leaveRequestCount,
    leaveBalanceCount,
    payrollCount,
    payrollAdjustmentCount,
    salaryStructureCount,
    managesOthersCount,
  ] = await Promise.all([
    Attendance.countDocuments({ employee: employeeId }),
    AttendanceCorrection.countDocuments({ employee: employeeId }),
    LeaveRequest.countDocuments({ employee: employeeId }),
    LeaveBalance.countDocuments({ employee: employeeId }),
    Payroll.countDocuments({ employee: employeeId }),
    PayrollAdjustment.countDocuments({ employee: employeeId }),
    SalaryStructure.countDocuments({ employee: employeeId }),
    Employee.countDocuments({ manager: employeeId }),
  ]);

  const hasHistory =
    attendanceCount || correctionCount || leaveRequestCount || leaveBalanceCount ||
    payrollCount || payrollAdjustmentCount || salaryStructureCount;

  if (hasHistory) {
    throw new AppError(
      'This employee has attendance, leave, or payroll history and cannot be deleted. Deactivate them instead.',
      409
    );
  }

  if (managesOthersCount) {
    throw new AppError(
      'This employee is set as the manager for other employees. Reassign those employees to a different manager before deleting.',
      409
    );
  }

  const userId = employee.user;

  await Employee.deleteOne({ _id: employeeId });
  await User.deleteOne({ _id: userId });
  await sessionService.revokeAllSessionsForUser(userId);

  return { id: employeeId };
}

module.exports = {
  createEmployee,
  getEmployeeById,
  getEmployeeByUserId,
  listEmployees,
  updateEmployee,
  setEmployeeStatus,
  updateOwnProfile,
  deleteEmployee,
};
