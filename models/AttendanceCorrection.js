const mongoose = require('mongoose');

/**
 * A correction request never overwrites Attendance directly. On
 * approval, the requested change is applied and the pre-change values
 * are snapshotted here (originalSnapshot) as an audit record — see
 * services/attendanceCorrectionService.js.
 */
const attendanceCorrectionSchema = new mongoose.Schema(
  {
    employee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      required: true,
      index: true,
    },

    attendance: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Attendance',
      default: null, // null when requesting a correction for a day with no record (e.g. missed check-in)
    },

    date: {
      type: String, // 'YYYY-MM-DD'
      required: true,
    },

    reason: {
      type: String,
      trim: true,
      required: true,
    },

    // Free-form requested change payload, e.g. { checkInTime, checkOutTime }.
    // Interpreted/applied by the service layer on approval — never
    // trusted to directly overwrite fields without validation.
    requestedChange: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },

    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'pending',
    },

    adminRemark: { type: String, trim: true, default: null },

    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },

    reviewedAt: { type: Date, default: null },

    // Snapshot of the Attendance fields that existed immediately before
    // an approval was applied, so corrections are auditable rather than
    // silently overwriting history.
    originalSnapshot: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
  },
  { timestamps: true }
);

attendanceCorrectionSchema.index({ employee: 1, date: 1 });

module.exports = mongoose.model('AttendanceCorrection', attendanceCorrectionSchema);
