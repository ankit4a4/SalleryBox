const mongoose = require('mongoose');
const LeaveBalance = require('../models/LeaveBalance');
const AppError = require('../utils/AppError');

function toPublicBalance(doc) {
  if (!doc) return null;
  const obj = doc.toObject ? doc.toObject() : doc;
  const remaining = Math.max(0, obj.allocated - obj.used - obj.pending);
  return {
    id: obj._id,
    employee: obj.employee,
    leaveType: obj.leaveType,
    year: obj.year,
    allocated: obj.allocated,
    used: obj.used,
    pending: obj.pending,
    remaining,
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
  };
}

/**
 * Finds or creates the balance row for (employee, leaveType, year),
 * seeding `allocated` from the leave type's current annualAllocation
 * the first time it's created. Uses upsert to avoid duplicate-key
 * races when two requests create the row at once.
 */
async function ensureBalance(employeeId, leaveType, year) {
  const balance = await LeaveBalance.findOneAndUpdate(
    { employee: employeeId, leaveType: leaveType._id, year },
    { $setOnInsert: { allocated: leaveType.annualAllocation, used: 0, pending: 0 } },
    { new: true, upsert: true }
  );
  return balance;
}

async function getBalancesForEmployee(employeeId, year) {
  const balances = await LeaveBalance.find({ employee: employeeId, year }).populate(
    'leaveType',
    'name paid requiresApproval'
  );
  return balances.map(toPublicBalance);
}

async function adminListBalances({ employeeId, leaveTypeId, year }) {
  const query = {};
  if (employeeId) {
    if (!mongoose.Types.ObjectId.isValid(employeeId)) throw new AppError('Invalid employeeId.', 400);
    query.employee = employeeId;
  }
  if (leaveTypeId) {
    if (!mongoose.Types.ObjectId.isValid(leaveTypeId)) throw new AppError('Invalid leaveTypeId.', 400);
    query.leaveType = leaveTypeId;
  }
  if (year) query.year = Number(year);

  const balances = await LeaveBalance.find(query)
    .populate('employee', 'fullName employeeCode department')
    .populate('leaveType', 'name paid')
    .sort({ year: -1 });

  return balances.map((doc) => {
    const obj = doc.toObject();
    return {
      ...toPublicBalance(doc),
      employee: obj.employee
        ? { id: obj.employee._id, fullName: obj.employee.fullName, employeeCode: obj.employee.employeeCode, department: obj.employee.department }
        : null,
      leaveType: obj.leaveType ? { id: obj.leaveType._id, name: obj.leaveType.name, paid: obj.leaveType.paid } : null,
    };
  });
}

/** Admin override — sets allocated directly for a given year. */
async function setAllocation(employeeId, leaveTypeDoc, year, allocated) {
  const balance = await ensureBalance(employeeId, leaveTypeDoc, year);
  balance.allocated = allocated;
  await balance.save();
  return toPublicBalance(balance);
}

/** Reserve `days` as pending. Throws if insufficient balance for paid types. */
async function reservePending(employeeId, leaveTypeDoc, year, days) {
  const balance = await ensureBalance(employeeId, leaveTypeDoc, year);

  if (leaveTypeDoc.paid) {
    const remaining = balance.allocated - balance.used - balance.pending;
    if (days > remaining) {
      throw new AppError(
        `Insufficient leave balance. Remaining: ${Math.max(0, remaining)}, requested: ${days}.`,
        400
      );
    }
  }

  balance.pending += days;
  await balance.save();
  return balance;
}

/** Releases `days` from pending without moving them to used (reject/cancel-pending). */
async function releasePending(employeeId, leaveTypeId, year, days) {
  const balance = await LeaveBalance.findOne({ employee: employeeId, leaveType: leaveTypeId, year });
  if (!balance) return null;
  balance.pending = Math.max(0, balance.pending - days);
  await balance.save();
  return balance;
}

/** Moves `days` from pending to used (approval). Re-checks balance for paid types. */
async function confirmUsed(employeeId, leaveTypeDoc, year, days) {
  const balance = await ensureBalance(employeeId, leaveTypeDoc, year);

  if (leaveTypeDoc.paid) {
    const wouldBeUsed = balance.used + days;
    if (wouldBeUsed > balance.allocated) {
      throw new AppError('Insufficient leave balance to approve this request.', 400);
    }
  }

  balance.pending = Math.max(0, balance.pending - days);
  balance.used += days;
  await balance.save();
  return balance;
}

/** Restores `days` from used back to available (cancelling approved leave). */
async function restoreUsed(employeeId, leaveTypeId, year, days) {
  const balance = await LeaveBalance.findOne({ employee: employeeId, leaveType: leaveTypeId, year });
  if (!balance) return null;
  balance.used = Math.max(0, balance.used - days);
  await balance.save();
  return balance;
}

module.exports = {
  toPublicBalance,
  ensureBalance,
  getBalancesForEmployee,
  adminListBalances,
  setAllocation,
  reservePending,
  releasePending,
  confirmUsed,
  restoreUsed,
};
