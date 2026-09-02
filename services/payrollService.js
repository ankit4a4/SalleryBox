const mongoose = require('mongoose');
const Employee = require('../models/Employee');
const Payroll = require('../models/Payroll');
const PayrollAdjustment = require('../models/PayrollAdjustment');
const Holiday = require('../models/Holiday');
const Attendance = require('../models/Attendance');
const LeaveRequest = require('../models/LeaveRequest');
const CompanySettings = require('../models/CompanySettings');
const AppError = require('../utils/AppError');
const { dayCountInclusive } = require('../utils/dateKey');
const { sumMoney, roundMoney } = require('../utils/money');
const salaryService = require('./salaryService');
const notificationService = require('./notificationService');

const ASSUMPTIONS_NOTE =
  'Working days = calendar days in month minus active company holidays (no weekly-off configured in Company Settings). ' +
  'Approved paid leave does not reduce pay. Approved unpaid leave and unmarked absent days are prorated off basic+allowances at (fixed gross / working days) per day.';

function pad2(n) {
  return String(n).padStart(2, '0');
}

function monthBounds(year, month) {
  const daysInMonth = new Date(year, month, 0).getDate();
  const startKey = `${year}-${pad2(month)}-01`;
  const endKey = `${year}-${pad2(month)}-${pad2(daysInMonth)}`;
  const monthEndDate = new Date(year, month - 1, daysInMonth, 23, 59, 59, 999);
  return { daysInMonth, startKey, endKey, monthEndDate };
}

/** Clips a 'YYYY-MM-DD' range to [startKey, endKey] and returns inclusive day count, or 0 if no overlap. */
function clippedDayCount(reqStart, reqEnd, startKey, endKey) {
  const clipStart = reqStart < startKey ? startKey : reqStart;
  const clipEnd = reqEnd > endKey ? endKey : reqEnd;
  if (clipStart > clipEnd) return 0;
  return dayCountInclusive(clipStart, clipEnd);
}

async function computeAttendanceForMonth(employeeId, year, month) {
  const { daysInMonth, startKey, endKey } = monthBounds(year, month);

  const holidayCount = await Holiday.countDocuments({
    active: true,
    date: { $gte: startKey, $lte: endKey },
  });
  const workingDays = Math.max(0, daysInMonth - holidayCount);

  const presentDays = await Attendance.countDocuments({
    employee: employeeId,
    date: { $gte: startKey, $lte: endKey },
    checkInTime: { $ne: null },
  });

  const leaveRequests = await LeaveRequest.find({
    employee: employeeId,
    status: 'approved',
    startDate: { $lte: endKey },
    endDate: { $gte: startKey },
  }).populate('leaveType', 'paid');

  let paidLeaveDays = 0;
  let unpaidLeaveDays = 0;
  for (const lr of leaveRequests) {
    const days = clippedDayCount(lr.startDate, lr.endDate, startKey, endKey);
    if (lr.leaveType && lr.leaveType.paid === false) {
      unpaidLeaveDays += days;
    } else {
      paidLeaveDays += days;
    }
  }

  const absentDays = Math.max(0, workingDays - presentDays - paidLeaveDays - unpaidLeaveDays);

  return { workingDays, presentDays, paidLeaveDays, unpaidLeaveDays, absentDays };
}

function toPublicAdjustment(doc) {
  if (!doc) return null;
  const obj = doc.toObject ? doc.toObject() : doc;
  return {
    id: obj._id,
    payroll: obj.payroll,
    employee: obj.employee,
    category: obj.category,
    type: obj.type,
    amount: obj.amount,
    reason: obj.reason,
    createdBy: obj.createdBy,
    createdAt: obj.createdAt,
  };
}

function toPublicPayroll(doc) {
  if (!doc) return null;
  const obj = doc.toObject ? doc.toObject() : doc;
  const employee =
    obj.employee && obj.employee.fullName
      ? {
          id: obj.employee._id,
          fullName: obj.employee.fullName,
          employeeCode: obj.employee.employeeCode,
          department: obj.employee.department,
          designation: obj.employee.designation,
        }
      : obj.employee;

  return {
    id: obj._id,
    employee,
    year: obj.year,
    month: obj.month,
    basicSalary: obj.basicSalary,
    allowances: obj.allowances || [],
    recurringDeductions: obj.recurringDeductions || [],
    attendance: obj.attendance,
    unpaidLeaveDeduction: obj.unpaidLeaveDeduction,
    adjustmentEarnings: obj.adjustmentEarnings,
    adjustmentDeductions: obj.adjustmentDeductions,
    grossSalary: obj.grossSalary,
    totalDeductions: obj.totalDeductions,
    netSalary: obj.netSalary,
    status: obj.status,
    assumptions: obj.assumptions,
    generatedAt: obj.generatedAt,
    finalizedAt: obj.finalizedAt,
    paidAt: obj.paidAt,
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
  };
}

/** Recomputes gross/deductions/net from snapshot + current adjustment totals. */
function recalcTotals(payroll) {
  const allowancesTotal = sumMoney(payroll.allowances, (a) => a.amount);
  const recurringDeductionsTotal = sumMoney(payroll.recurringDeductions, (d) => d.amount);
  const fixedGross = roundMoney(payroll.basicSalary + allowancesTotal);

  payroll.grossSalary = roundMoney(fixedGross + payroll.adjustmentEarnings);
  payroll.totalDeductions = roundMoney(
    recurringDeductionsTotal + payroll.unpaidLeaveDeduction + payroll.adjustmentDeductions
  );
  payroll.netSalary = roundMoney(payroll.grossSalary - payroll.totalDeductions);
}

/** Admin: generate payroll for one employee for year/month. Skips (throws) if it already exists. */
async function generateForEmployee(employee, year, month, adminUserId) {
  const { monthEndDate } = monthBounds(year, month);

  const existing = await Payroll.findOne({ employee: employee._id, year, month });
  if (existing) {
    return { skipped: true, reason: 'Payroll already generated for this month.', employeeId: employee._id };
  }

  const structure = await salaryService.getCurrentStructure(employee._id, monthEndDate);
  if (!structure) {
    return { skipped: true, reason: 'No salary structure set for this employee.', employeeId: employee._id };
  }

  const attendance = await computeAttendanceForMonth(employee._id, year, month);

  const allowancesTotal = sumMoney(structure.allowances, (a) => a.amount);
  const recurringDeductionsTotal = sumMoney(structure.recurringDeductions, (d) => d.amount);
  const fixedGross = roundMoney(structure.basicSalary + allowancesTotal);
  const perDayRate = attendance.workingDays > 0 ? fixedGross / attendance.workingDays : 0;
  const unpaidLeaveDeduction = roundMoney(perDayRate * (attendance.unpaidLeaveDays + attendance.absentDays));

  const grossSalary = fixedGross;
  const totalDeductions = roundMoney(recurringDeductionsTotal + unpaidLeaveDeduction);
  const netSalary = roundMoney(grossSalary - totalDeductions);

  try {
    const payroll = await Payroll.create({
      employee: employee._id,
      year,
      month,
      salaryStructure: structure._id,
      basicSalary: structure.basicSalary,
      allowances: structure.allowances,
      recurringDeductions: structure.recurringDeductions,
      attendance,
      unpaidLeaveDeduction,
      adjustmentEarnings: 0,
      adjustmentDeductions: 0,
      grossSalary,
      totalDeductions,
      netSalary,
      status: 'generated',
      assumptions: ASSUMPTIONS_NOTE,
      generatedBy: adminUserId,
      generatedAt: new Date(),
    });
    return { skipped: false, payroll: toPublicPayroll(payroll) };
  } catch (err) {
    // Unique index race (duplicate generation) — treat as a clean skip.
    if (err && err.code === 11000) {
      return { skipped: true, reason: 'Payroll already generated for this month.', employeeId: employee._id };
    }
    throw err;
  }
}

/** Admin: bulk-generate payroll for the given year/month across active employees (or a given subset). */
async function generatePayroll({ year, month, employeeIds }, adminUserId) {
  if (!year || !month || month < 1 || month > 12) {
    throw new AppError('A valid year and month (1-12) are required.', 400);
  }

  const query = { status: 'active' };
  if (Array.isArray(employeeIds) && employeeIds.length > 0) {
    query._id = { $in: employeeIds };
  }
  const employees = await Employee.find(query);

  const generated = [];
  const skipped = [];
  for (const employee of employees) {
    const result = await generateForEmployee(employee, Number(year), Number(month), adminUserId);
    if (result.skipped) {
      skipped.push({ employeeId: employee._id, fullName: employee.fullName, reason: result.reason });
    } else {
      generated.push(result.payroll);
    }
  }

  return { generatedCount: generated.length, skippedCount: skipped.length, generated, skipped };
}

async function getPayrollByIdOrThrow(payrollId) {
  if (!mongoose.Types.ObjectId.isValid(payrollId)) {
    throw new AppError('Invalid payroll id.', 400);
  }
  const payroll = await Payroll.findById(payrollId).populate('employee', 'fullName employeeCode department designation');
  if (!payroll) throw new AppError('Payroll record not found.', 404);
  return payroll;
}

async function adminListPayroll({ year, month, status, employeeId, department, page = 1, limit = 20 }) {
  const query = {};
  if (year) query.year = Number(year);
  if (month) query.month = Number(month);
  if (status) query.status = status;
  if (employeeId) {
    if (!mongoose.Types.ObjectId.isValid(employeeId)) throw new AppError('Invalid employeeId.', 400);
    query.employee = employeeId;
  }

  if (department) {
    const employeeIds = await Employee.find({ department }).distinct('_id');
    query.employee = query.employee ? query.employee : { $in: employeeIds };
  }

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(100, Math.max(1, Number(limit) || 20));

  const [records, total] = await Promise.all([
    Payroll.find(query)
      .populate('employee', 'fullName employeeCode department designation')
      .sort({ year: -1, month: -1, createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum),
    Payroll.countDocuments(query),
  ]);

  return {
    payroll: records.map(toPublicPayroll),
    pagination: { page: pageNum, limit: limitNum, total, pages: Math.ceil(total / limitNum) || 1 },
  };
}

async function adminGetPayroll(payrollId) {
  const payroll = await getPayrollByIdOrThrow(payrollId);
  const adjustments = await PayrollAdjustment.find({ payroll: payroll._id }).sort({ createdAt: -1 });
  return { payroll: toPublicPayroll(payroll), adjustments: adjustments.map(toPublicAdjustment) };
}

async function adminSummary({ year, month }) {
  if (!year || !month) throw new AppError('year and month are required.', 400);
  const records = await Payroll.find({ year: Number(year), month: Number(month) });

  const summary = {
    totalEmployees: records.length,
    totalGrossPayroll: roundMoney(sumMoney(records, (r) => r.grossSalary)),
    totalDeductions: roundMoney(sumMoney(records, (r) => r.totalDeductions)),
    totalNetPayroll: roundMoney(sumMoney(records, (r) => r.netSalary)),
    draftCount: records.filter((r) => r.status === 'draft').length,
    generatedCount: records.filter((r) => r.status === 'generated').length,
    finalizedCount: records.filter((r) => r.status === 'finalized').length,
    paidCount: records.filter((r) => r.status === 'paid').length,
  };
  return summary;
}

const EDITABLE_STATUSES = new Set(['draft', 'generated']);

/** Admin: add a bonus/incentive/etc (earning) or advance/loan/etc (deduction) to a not-yet-locked payroll. */
async function addAdjustment(payrollId, { category, type, amount, reason }, adminUserId) {
  const payroll = await getPayrollByIdOrThrow(payrollId);

  if (!EDITABLE_STATUSES.has(payroll.status)) {
    throw new AppError(`Payroll is ${payroll.status} and cannot be modified.`, 409);
  }
  if (!['earning', 'deduction'].includes(category)) {
    throw new AppError('category must be "earning" or "deduction".', 400);
  }
  const allowedTypes = PayrollAdjustment.ADJUSTMENT_TYPES[category];
  if (!allowedTypes.includes(type)) {
    throw new AppError(`type must be one of: ${allowedTypes.join(', ')}`, 400);
  }
  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
    throw new AppError('amount must be a positive number.', 400);
  }
  if (!reason || !reason.trim()) {
    throw new AppError('reason is required.', 400);
  }

  const adjustment = await PayrollAdjustment.create({
    employee: payroll.employee._id || payroll.employee,
    payroll: payroll._id,
    year: payroll.year,
    month: payroll.month,
    category,
    type,
    amount: roundMoney(numericAmount),
    reason: reason.trim(),
    createdBy: adminUserId,
  });

  if (category === 'earning') {
    payroll.adjustmentEarnings = roundMoney(payroll.adjustmentEarnings + adjustment.amount);
  } else {
    payroll.adjustmentDeductions = roundMoney(payroll.adjustmentDeductions + adjustment.amount);
  }
  recalcTotals(payroll);
  await payroll.save();

  return { payroll: toPublicPayroll(payroll), adjustment: toPublicAdjustment(adjustment) };
}

/** Admin: remove an earlier adjustment (only while payroll is still editable). */
async function removeAdjustment(payrollId, adjustmentId) {
  const payroll = await getPayrollByIdOrThrow(payrollId);
  if (!EDITABLE_STATUSES.has(payroll.status)) {
    throw new AppError(`Payroll is ${payroll.status} and cannot be modified.`, 409);
  }
  if (!mongoose.Types.ObjectId.isValid(adjustmentId)) throw new AppError('Invalid adjustment id.', 400);

  const adjustment = await PayrollAdjustment.findOne({ _id: adjustmentId, payroll: payroll._id });
  if (!adjustment) throw new AppError('Adjustment not found.', 404);

  if (adjustment.category === 'earning') {
    payroll.adjustmentEarnings = roundMoney(Math.max(0, payroll.adjustmentEarnings - adjustment.amount));
  } else {
    payroll.adjustmentDeductions = roundMoney(Math.max(0, payroll.adjustmentDeductions - adjustment.amount));
  }
  recalcTotals(payroll);

  await Promise.all([adjustment.deleteOne(), payroll.save()]);
  return toPublicPayroll(payroll);
}

async function finalizePayroll(payrollId, adminUserId) {
  const payroll = await getPayrollByIdOrThrow(payrollId);
  if (payroll.status === 'finalized' || payroll.status === 'paid') {
    throw new AppError(`Payroll is already ${payroll.status}.`, 409);
  }
  payroll.status = 'finalized';
  payroll.finalizedBy = adminUserId;
  payroll.finalizedAt = new Date();
  await payroll.save();

  const employee = await Employee.findById(payroll.employee._id || payroll.employee).select('user');
  if (employee) {
    notificationService
      .notifyUser(employee.user, {
        title: 'Payslip available',
        message: `Your payslip for ${payroll.month}/${payroll.year} is now available.`,
        type: 'payslip_available',
        data: { url: '/dashboard' },
      })
      .catch(() => {});
  }

  return toPublicPayroll(payroll);
}

async function markPaid(payrollId, adminUserId) {
  const payroll = await getPayrollByIdOrThrow(payrollId);
  if (payroll.status !== 'finalized') {
    throw new AppError('Only finalized payroll can be marked as paid.', 409);
  }
  payroll.status = 'paid';
  payroll.paidBy = adminUserId;
  payroll.paidAt = new Date();
  await payroll.save();
  return toPublicPayroll(payroll);
}

// ---------- Employee self-service ----------

async function getEmployeeForUser(userId) {
  const employee = await Employee.findOne({ user: userId });
  if (!employee) throw new AppError('Employee profile not found for this account.', 404);
  return employee;
}

async function getMyPayrollHistory(userId, { page = 1, limit = 12 } = {}) {
  const employee = await getEmployeeForUser(userId);
  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(50, Math.max(1, Number(limit) || 12));

  const query = { employee: employee._id, status: { $in: ['finalized', 'paid'] } };
  const [records, total] = await Promise.all([
    Payroll.find(query)
      .sort({ year: -1, month: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum),
    Payroll.countDocuments(query),
  ]);

  return {
    payroll: records.map(toPublicPayroll),
    pagination: { page: pageNum, limit: limitNum, total, pages: Math.ceil(total / limitNum) || 1 },
  };
}

/** Employee: only their own, and only once finalized/paid — a draft/generated payroll is still admin work-in-progress. */
async function getMyPayslip(userId, year, month) {
  const employee = await getEmployeeForUser(userId);
  const payroll = await Payroll.findOne({ employee: employee._id, year: Number(year), month: Number(month) });
  if (!payroll || !['finalized', 'paid'].includes(payroll.status)) {
    throw new AppError('Payslip not available for this period.', 404);
  }
  return buildPayslip(payroll, employee);
}

/** Admin: payslip for any payroll record regardless of status. */
async function adminGetPayslip(payrollId) {
  const payroll = await getPayrollByIdOrThrow(payrollId);
  const employee = await Employee.findById(payroll.employee._id || payroll.employee);
  return buildPayslip(payroll, employee);
}

async function buildPayslip(payroll, employee) {
  const settings = await CompanySettings.findOne();
  const obj = payroll.toObject ? payroll.toObject() : payroll;
  return {
    company: {
      name: (settings && settings.companyName) || 'My Company',
      logo: (settings && settings.logo) || null,
      address: (settings && settings.officeAddress) || null,
    },
    employee: {
      fullName: employee.fullName,
      employeeCode: employee.employeeCode,
      department: employee.department,
      designation: employee.designation,
    },
    year: obj.year,
    month: obj.month,
    basicSalary: obj.basicSalary,
    allowances: obj.allowances,
    recurringDeductions: obj.recurringDeductions,
    adjustmentEarnings: obj.adjustmentEarnings,
    adjustmentDeductions: obj.adjustmentDeductions,
    unpaidLeaveDeduction: obj.unpaidLeaveDeduction,
    attendance: obj.attendance,
    grossSalary: obj.grossSalary,
    totalDeductions: obj.totalDeductions,
    netSalary: obj.netSalary,
    status: obj.status,
    paidAt: obj.paidAt,
  };
}

module.exports = {
  generatePayroll,
  adminListPayroll,
  adminGetPayroll,
  adminSummary,
  addAdjustment,
  removeAdjustment,
  finalizePayroll,
  markPaid,
  getMyPayrollHistory,
  getMyPayslip,
  adminGetPayslip,
  toPublicPayroll,
};
