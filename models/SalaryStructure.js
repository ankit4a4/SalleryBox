const mongoose = require('mongoose');

/**
 * Phase 6 — Salary Management.
 *
 * One document per salary revision for an employee. This single
 * collection intentionally serves as BOTH "current salary" and
 * "salary history": the current structure for an employee at a given
 * date is simply the document with the latest effectiveFrom <= that
 * date (see services/salaryService.js). Revising salary never edits
 * or deletes an old document — it inserts a new one — so historical
 * payroll (which snapshots the applicable structure at generation
 * time, see models/Payroll.js) is never retroactively affected.
 */
const lineItemSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    amount: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const salaryStructureSchema = new mongoose.Schema(
  {
    employee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      required: true,
      index: true,
    },

    // Calendar date (server-local) this revision takes effect from.
    effectiveFrom: { type: Date, required: true },

    basicSalary: { type: Number, required: true, min: 0 },

    // Flexible earnings line items, e.g. HRA, other allowances, fixed
    // allowances. No hardcoded country-specific structure.
    allowances: { type: [lineItemSchema], default: [] },

    // Recurring/standard deductions applied every payroll cycle for
    // this structure, e.g. PF, tax, other statutory deduction. Kept
    // generic — not tied to a specific country's tax law.
    recurringDeductions: { type: [lineItemSchema], default: [] },

    reason: { type: String, trim: true, default: null },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  { timestamps: true }
);

salaryStructureSchema.index({ employee: 1, effectiveFrom: -1 });

module.exports = mongoose.model('SalaryStructure', salaryStructureSchema);
