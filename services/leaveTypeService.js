const mongoose = require('mongoose');
const LeaveType = require('../models/LeaveType');
const AppError = require('../utils/AppError');

function toPublicLeaveType(doc) {
  if (!doc) return null;
  const obj = doc.toObject ? doc.toObject() : doc;
  return {
    id: obj._id,
    name: obj.name,
    description: obj.description,
    annualAllocation: obj.annualAllocation,
    paid: obj.paid,
    requiresApproval: obj.requiresApproval,
    active: obj.active,
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
  };
}

async function createLeaveType(data) {
  const existing = await LeaveType.findOne({ name: data.name });
  if (existing) {
    throw new AppError('A leave type with this name already exists.', 409);
  }
  const leaveType = await LeaveType.create({
    name: data.name,
    description: data.description || null,
    annualAllocation: data.annualAllocation != null ? data.annualAllocation : 0,
    paid: data.paid != null ? data.paid : true,
    requiresApproval: data.requiresApproval != null ? data.requiresApproval : true,
  });
  return toPublicLeaveType(leaveType);
}

async function updateLeaveType(id, data) {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError('Invalid leave type id.', 400);
  }
  const leaveType = await LeaveType.findById(id);
  if (!leaveType) {
    throw new AppError('Leave type not found.', 404);
  }

  if (data.name && data.name !== leaveType.name) {
    const clash = await LeaveType.findOne({ name: data.name, _id: { $ne: id } });
    if (clash) {
      throw new AppError('A leave type with this name already exists.', 409);
    }
    leaveType.name = data.name;
  }
  if (data.description !== undefined) leaveType.description = data.description;
  if (data.annualAllocation !== undefined) leaveType.annualAllocation = data.annualAllocation;
  if (data.paid !== undefined) leaveType.paid = data.paid;
  if (data.requiresApproval !== undefined) leaveType.requiresApproval = data.requiresApproval;

  await leaveType.save();
  return toPublicLeaveType(leaveType);
}

async function setLeaveTypeStatus(id, active) {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError('Invalid leave type id.', 400);
  }
  const leaveType = await LeaveType.findByIdAndUpdate(id, { active }, { new: true });
  if (!leaveType) {
    throw new AppError('Leave type not found.', 404);
  }
  return toPublicLeaveType(leaveType);
}

async function listLeaveTypes({ activeOnly = false } = {}) {
  const query = activeOnly ? { active: true } : {};
  const leaveTypes = await LeaveType.find(query).sort({ name: 1 });
  return leaveTypes.map(toPublicLeaveType);
}

async function getLeaveTypeById(id) {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError('Invalid leave type id.', 400);
  }
  const leaveType = await LeaveType.findById(id);
  if (!leaveType) {
    throw new AppError('Leave type not found.', 404);
  }
  return leaveType; // raw doc — callers (leaveService) need paid/active/annualAllocation
}

module.exports = {
  createLeaveType,
  updateLeaveType,
  setLeaveTypeStatus,
  listLeaveTypes,
  getLeaveTypeById,
  toPublicLeaveType,
};
