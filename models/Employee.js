const mongoose = require('mongoose');

/**
 * Employee holds profile data for a User with role 'employee'.
 * Auth/credential data stays on User; this model is intentionally
 * limited to Phase 2 scope (no attendance/leave/payroll fields yet).
 */
const employeeSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },

    fullName: {
      type: String,
      required: true,
      trim: true,
    },

    // Optional human-friendly identifier, e.g. "EMP-0001". Not auto-generated
    // in Phase 2 — left unset unless an admin-management phase adds one.
    // No `default: null` here on purpose: the sparse unique index below only
    // excludes documents where the field is genuinely *missing*, not ones
    // where it's explicitly null. A schema default of null would give every
    // employeeCode-less employee the same stored value (null) and the
    // second one created would collide on the unique index.
    employeeCode: {
      type: String,
      trim: true,
    },

    department: {
      type: String,
      trim: true,
      default: null,
    },

    designation: {
      type: String,
      trim: true,
      default: null,
    },

    dateOfJoining: {
      type: Date,
      default: null,
    },

    // --- Phase 3: Employee Management ---

    email: {
      type: String,
      trim: true,
      lowercase: true,
      // No `default: null` — see employeeCode comment above; same sparse
      // unique index gotcha applies here.
      // Sparse so multiple employees can have no email without colliding.
      unique: true,
      sparse: true,
    },

    profilePhoto: {
      type: String, // URL/path to the stored image
      default: null,
    },

    dateOfBirth: {
      type: Date,
      default: null,
    },

    // Reports-to relationship. References another Employee (single office,
    // no branches — this is just an org-chart link, not a location).
    manager: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      default: null,
    },

    salary: {
      type: Number,
      default: null,
      min: 0,
    },

    emergencyContact: {
      name: { type: String, trim: true, default: null },
      phone: { type: String, trim: true, default: null },
      relation: { type: String, trim: true, default: null },
    },

    address: {
      line1: { type: String, trim: true, default: null },
      line2: { type: String, trim: true, default: null },
      city: { type: String, trim: true, default: null },
      state: { type: String, trim: true, default: null },
      postalCode: { type: String, trim: true, default: null },
      country: { type: String, trim: true, default: null },
    },

    // Which admin/HR user created this employee record
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },

    status: {
      type: String,
      enum: ['active', 'inactive'],
      default: 'active',
    },
  },
  { timestamps: true }
);

// employeeCode is optional but must be unique when set (Employee ID).
employeeSchema.index({ employeeCode: 1 }, { unique: true, sparse: true });

module.exports = mongoose.model('Employee', employeeSchema);
