const mongoose = require('mongoose');

/**
 * One document per (employee, leaveType, year). `remaining` is not
 * stored — it is always derived as allocated - used - pending, computed
 * where read, so it can never drift out of sync (see leaveBalanceService).
 */
const leaveBalanceSchema = new mongoose.Schema(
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

    year: {
      type: Number,
      required: true,
    },

    allocated: { type: Number, default: 0, min: 0 },
    used: { type: Number, default: 0, min: 0 },
    pending: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);

leaveBalanceSchema.index({ employee: 1, leaveType: 1, year: 1 }, { unique: true });
leaveBalanceSchema.index({ employee: 1, year: 1 });

module.exports = mongoose.model('LeaveBalance', leaveBalanceSchema);
