const mongoose = require('mongoose');

/**
 * Phase 6 — one document per employee per (year, month). Earnings/
 * deductions from the salary structure are SNAPSHOTTED here at
 * generation time (not referenced live), so a later salary change
 * never alters an already-generated/finalized/paid payroll record —
 * only future payroll generation picks up the new structure.
 */
const lineItemSchema = new mongoose.Schema(
  { name: { type: String, required: true }, amount: { type: Number, required: true, min: 0 } },
  { _id: false }
);

const payrollSchema = new mongoose.Schema(
  {
    employee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      required: true,
      index: true,
    },

    year: { type: Number, required: true },
    month: { type: Number, required: true, min: 1, max: 12 }, // 1-12

    // The salary structure revision this payroll was calculated from.
    salaryStructure: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SalaryStructure',
      required: true,
    },

    // Snapshot of the structure at generation time.
    basicSalary: { type: Number, required: true, min: 0 },
    allowances: { type: [lineItemSchema], default: [] },
    recurringDeductions: { type: [lineItemSchema], default: [] },

    // Attendance/leave figures used for this month's calculation.
    attendance: {
      workingDays: { type: Number, default: 0 },
      presentDays: { type: Number, default: 0 },
      paidLeaveDays: { type: Number, default: 0 },
      unpaidLeaveDays: { type: Number, default: 0 },
      absentDays: { type: Number, default: 0 },
    },

    // Unpaid-leave/absence proration deducted from fixed gross.
    unpaidLeaveDeduction: { type: Number, default: 0, min: 0 },

    // Running totals from PayrollAdjustment docs linked to this payroll.
    adjustmentEarnings: { type: Number, default: 0, min: 0 },
    adjustmentDeductions: { type: Number, default: 0, min: 0 },

    grossSalary: { type: Number, required: true, min: 0 },
    totalDeductions: { type: Number, required: true, min: 0 },
    netSalary: { type: Number, required: true, min: 0 },

    status: {
      type: String,
      enum: ['draft', 'generated', 'finalized', 'paid'],
      default: 'generated',
      index: true,
    },

    // Plain-language note on any business rule that wasn't explicitly
    // defined by spec (e.g. how working days / unpaid proration were
    // derived), shown in the admin/employee UI.
    assumptions: { type: String, default: null },

    generatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    generatedAt: { type: Date, default: null },
    finalizedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    finalizedAt: { type: Date, default: null },
    paidBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    paidAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// One payroll record per employee per month — prevents duplicate generation.
payrollSchema.index({ employee: 1, year: 1, month: 1 }, { unique: true });
payrollSchema.index({ year: 1, month: 1, status: 1 });

module.exports = mongoose.model('Payroll', payrollSchema);
