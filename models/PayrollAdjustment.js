const mongoose = require('mongoose');

// Fixed vocabulary so the frontend can render consistent labels/filters.
const ADJUSTMENT_TYPES = {
  earning: ['bonus', 'incentive', 'overtime', 'other_earning'],
  deduction: ['advance', 'loan', 'penalty', 'other_deduction'],
};

const payrollAdjustmentSchema = new mongoose.Schema(
  {
    employee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      required: true,
      index: true,
    },

    payroll: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Payroll',
      required: true,
      index: true,
    },

    year: { type: Number, required: true },
    month: { type: Number, required: true },

    category: { type: String, enum: ['earning', 'deduction'], required: true },

    type: {
      type: String,
      required: true,
      enum: [...ADJUSTMENT_TYPES.earning, ...ADJUSTMENT_TYPES.deduction],
    },

    // Always a positive amount — category determines the direction it's
    // applied in. Arbitrary negative values are rejected at the schema
    // and validator layer.
    amount: { type: Number, required: true, min: 0.01 },

    reason: { type: String, trim: true, required: true, maxlength: 300 },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  { timestamps: true }
);

payrollAdjustmentSchema.index({ payroll: 1, createdAt: -1 });

const PayrollAdjustment = mongoose.model('PayrollAdjustment', payrollAdjustmentSchema);
PayrollAdjustment.ADJUSTMENT_TYPES = ADJUSTMENT_TYPES;

module.exports = PayrollAdjustment;
