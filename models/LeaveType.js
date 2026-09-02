const mongoose = require('mongoose');

/**
 * Admin-configurable leave category (Casual, Sick, Earned, Unpaid, or
 * any custom type). Single company / single office — no per-branch
 * leave policies.
 */
const leaveTypeSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      unique: true,
    },

    description: {
      type: String,
      trim: true,
      default: null,
    },

    // Default annual day allocation used when an employee's LeaveBalance
    // is first created for a given year.
    annualAllocation: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },

    // Unpaid leave types skip balance-sufficiency checks (see
    // leaveBalanceService).
    paid: {
      type: Boolean,
      default: true,
    },

    requiresApproval: {
      type: Boolean,
      default: true,
    },

    active: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('LeaveType', leaveTypeSchema);
