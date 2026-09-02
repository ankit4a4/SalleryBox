const mongoose = require('mongoose');

/**
 * Company holiday calendar. Single company / single office — one
 * shared holiday list, no per-branch calendars. `date` uses the same
 * 'YYYY-MM-DD' server-local key as Attendance/LeaveRequest.
 */
const holidaySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    date: { type: String, required: true },
    description: { type: String, trim: true, default: null },
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

// One holiday per date (matches "single company, single calendar").
holidaySchema.index({ date: 1 }, { unique: true });

module.exports = mongoose.model('Holiday', holidaySchema);
