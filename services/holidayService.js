const mongoose = require('mongoose');
const Holiday = require('../models/Holiday');
const AppError = require('../utils/AppError');
const { dateKeyFor } = require('../utils/dateKey');

function toPublicHoliday(doc) {
  if (!doc) return null;
  const obj = doc.toObject ? doc.toObject() : doc;
  return {
    id: obj._id,
    name: obj.name,
    date: obj.date,
    description: obj.description,
    active: obj.active,
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
  };
}

// ---------- Admin ----------

async function createHoliday({ name, date, description }) {
  const existing = await Holiday.findOne({ date });
  if (existing) {
    throw new AppError('A holiday already exists on this date.', 409);
  }
  const holiday = await Holiday.create({ name, date, description: description || null });
  return toPublicHoliday(holiday);
}

async function updateHoliday(id, { name, date, description, active }) {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError('Invalid holiday id.', 400);
  }
  const holiday = await Holiday.findById(id);
  if (!holiday) {
    throw new AppError('Holiday not found.', 404);
  }

  if (date && date !== holiday.date) {
    const clash = await Holiday.findOne({ date, _id: { $ne: id } });
    if (clash) {
      throw new AppError('A holiday already exists on this date.', 409);
    }
    holiday.date = date;
  }
  if (name !== undefined) holiday.name = name;
  if (description !== undefined) holiday.description = description;
  if (active !== undefined) holiday.active = active;

  await holiday.save();
  return toPublicHoliday(holiday);
}

async function deleteHoliday(id) {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError('Invalid holiday id.', 400);
  }
  const holiday = await Holiday.findByIdAndDelete(id);
  if (!holiday) {
    throw new AppError('Holiday not found.', 404);
  }
  return { id };
}

async function adminListHolidays({ from, to } = {}) {
  const query = {};
  if (from || to) {
    query.date = {};
    if (from) query.date.$gte = from;
    if (to) query.date.$lte = to;
  }
  const holidays = await Holiday.find(query).sort({ date: 1 });
  return holidays.map(toPublicHoliday);
}

// ---------- Employee ----------

async function listHolidays() {
  const today = dateKeyFor();
  const [upcoming, past] = await Promise.all([
    Holiday.find({ active: true, date: { $gte: today } }).sort({ date: 1 }),
    Holiday.find({ active: true, date: { $lt: today } }).sort({ date: -1 }),
  ]);
  return {
    upcoming: upcoming.map(toPublicHoliday),
    past: past.map(toPublicHoliday),
  };
}

// ---------- Integration helper (used by attendanceService) ----------

async function isHoliday(dateKey) {
  const holiday = await Holiday.findOne({ date: dateKey, active: true });
  return holiday ? toPublicHoliday(holiday) : null;
}

module.exports = {
  createHoliday,
  updateHoliday,
  deleteHoliday,
  adminListHolidays,
  listHolidays,
  isHoliday,
};
