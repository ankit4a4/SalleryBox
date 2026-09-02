const mongoose = require('mongoose');
const Employee = require('../models/Employee');
const SalaryStructure = require('../models/SalaryStructure');
const AppError = require('../utils/AppError');
const { sumMoney, roundMoney } = require('../utils/money');

function toPublicStructure(doc) {
  if (!doc) return null;
  const obj = doc.toObject ? doc.toObject() : doc;
  const allowancesTotal = sumMoney(obj.allowances, (a) => a.amount);
  const recurringDeductionsTotal = sumMoney(obj.recurringDeductions, (d) => d.amount);
  return {
    id: obj._id,
    employee: obj.employee,
    effectiveFrom: obj.effectiveFrom,
    basicSalary: obj.basicSalary,
    allowances: obj.allowances || [],
    recurringDeductions: obj.recurringDeductions || [],
    allowancesTotal,
    recurringDeductionsTotal,
    grossFixed: roundMoney(obj.basicSalary + allowancesTotal),
    reason: obj.reason,
    createdBy: obj.createdBy,
    createdAt: obj.createdAt,
  };
}

async function getEmployeeOrThrow(employeeId) {
  if (!mongoose.Types.ObjectId.isValid(employeeId)) {
    throw new AppError('Invalid employee id.', 400);
  }
  const employee = await Employee.findById(employeeId);
  if (!employee) throw new AppError('Employee not found.', 404);
  return employee;
}

/** Admin: create a new salary revision. Never edits/deletes prior ones. */
async function setSalary(employeeId, payload, adminUserId) {
  await getEmployeeOrThrow(employeeId);

  const effectiveFrom = payload.effectiveFrom ? new Date(payload.effectiveFrom) : new Date();
  if (Number.isNaN(effectiveFrom.getTime())) {
    throw new AppError('effectiveFrom must be a valid date.', 400);
  }

  const allowances = Array.isArray(payload.allowances) ? payload.allowances : [];
  const recurringDeductions = Array.isArray(payload.recurringDeductions) ? payload.recurringDeductions : [];

  for (const item of [...allowances, ...recurringDeductions]) {
    if (typeof item.amount !== 'number' || item.amount < 0) {
      throw new AppError('All allowance/deduction amounts must be non-negative numbers.', 400);
    }
  }

  const structure = await SalaryStructure.create({
    employee: employeeId,
    effectiveFrom,
    basicSalary: payload.basicSalary,
    allowances,
    recurringDeductions,
    reason: payload.reason || null,
    createdBy: adminUserId,
  });

  return toPublicStructure(structure);
}

/** Latest structure with effectiveFrom <= atDate (defaults to now). */
async function getCurrentStructure(employeeId, atDate = new Date()) {
  const structure = await SalaryStructure.findOne({
    employee: employeeId,
    effectiveFrom: { $lte: atDate },
  }).sort({ effectiveFrom: -1, createdAt: -1 });
  return structure;
}

async function getCurrentStructurePublic(employeeId) {
  await getEmployeeOrThrow(employeeId);
  const structure = await getCurrentStructure(employeeId);
  return toPublicStructure(structure);
}

async function getHistory(employeeId) {
  await getEmployeeOrThrow(employeeId);
  const list = await SalaryStructure.find({ employee: employeeId }).sort({ effectiveFrom: -1 });
  return list.map(toPublicStructure);
}

module.exports = {
  toPublicStructure,
  setSalary,
  getCurrentStructure,
  getCurrentStructurePublic,
  getHistory,
};
