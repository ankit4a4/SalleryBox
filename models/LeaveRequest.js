const mongoose = require('mongoose');

/**
 * A single leave application, spanning startDate..endDate inclusive
 * (calendar-day calculation — see leaveService.calculateTotalDays).
 */
const leaveRequestSchema = new mongoose.Schema(
  {
    employee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      required: true,
      index: true,
    },

    leaveType: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'LeaveType',
      required: true,
    },

    // Server-local calendar date keys, 'YYYY-MM-DD' (same format used
    // by Attendance), so leave and attendance dates line up exactly.
    startDate: { type: String, required: true },
    endDate: { type: String, required: true },

    totalDays: { type: Number, required: true, min: 1 },

    reason: { type: String, required: true, trim: true, maxlength: 500 },

    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected', 'cancelled'],
      default: 'pending',
      index: true,
    },

    adminRemark: { type: String, trim: true, default: null },

    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },

    reviewedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

leaveRequestSchema.index({ employee: 1, startDate: 1 });
leaveRequestSchema.index({ employee: 1, status: 1 });

module.exports = mongoose.model('LeaveRequest', leaveRequestSchema);
