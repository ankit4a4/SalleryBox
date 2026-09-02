const mongoose = require('mongoose');

/**
 * User is the single auth identity used for BOTH employees and
 * admin-side staff (super_admin, admin, hr, manager, employee).
 *
 * Role-specific profile data (name, department, etc.) lives in the
 * Employee model, linked via `employee`. Admin-side roles are not
 * required to have an Employee profile.
 *
 * Single-company / single-office project: no companyId/branchId here
 * by design (see Phase 1 handover, Section 10).
 */
const userSchema = new mongoose.Schema(
  {
    mobile: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      // Basic international-friendly phone validation (digits, optional leading +)
      match: [/^\+?[0-9]{10,15}$/, 'Invalid mobile number format'],
      index: true,
    },

    // Never returned by default queries; must opt in with .select('+passwordHash')
    passwordHash: {
      type: String,
      select: false,
      default: null,
    },

    role: {
      type: String,
      enum: ['super_admin', 'admin', 'hr', 'manager', 'employee'],
      required: true,
      default: 'employee',
    },

    // pending_setup: created by admin, has not completed OTP + password setup yet
    // active: normal usable account
    // disabled: access revoked, cannot log in
    status: {
      type: String,
      enum: ['pending_setup', 'active', 'disabled'],
      required: true,
      default: 'pending_setup',
    },

    employee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      default: null,
    },

    lastLoginAt: {
      type: Date,
      default: null,
    },

    // Bumped whenever all sessions should be invalidated at once
    // (e.g. password reset, admin-forced revoke). Sessions store the
    // value that was current when they were issued; auth middleware
    // rejects sessions whose value doesn't match the user's current one.
    sessionVersion: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

// Never leak sensitive/internal fields in API responses
userSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.passwordHash;
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model('User', userSchema);
