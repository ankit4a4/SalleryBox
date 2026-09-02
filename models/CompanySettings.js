const mongoose = require('mongoose');

/**
 * Single-company / single-office settings record. Product rules
 * (Phase 3): exactly ONE of these documents should ever exist — no
 * branches, no multiple offices. Enforced at the service layer
 * (services/companySettingsService.js), which always reads/creates
 * the first document rather than allowing arbitrary inserts.
 */
const companySettingsSchema = new mongoose.Schema(
  {
    companyName: {
      type: String,
      trim: true,
      default: 'My Company',
    },

    logo: {
      type: String, // URL/path to the stored logo image
      default: null,
    },

    officeAddress: {
      type: String,
      trim: true,
      default: null,
    },

    officeLatitude: {
      type: Number,
      default: null,
      min: -90,
      max: 90,
    },

    officeLongitude: {
      type: Number,
      default: null,
      min: -180,
      max: 180,
    },

    // Allowed distance (meters) from the office location for
    // attendance check-in, used by a future attendance phase.
    allowedRadiusMeters: {
      type: Number,
      default: 200,
      min: 0,
    },

    // Check-in is accepted any time, but a check-in logged after this
    // hour:minute (server local time) is flagged 'late' on the
    // attendance record (see services/attendanceService.js).
    lateAfterHour: {
      type: Number,
      default: 10,
      min: 0,
      max: 23,
    },
    lateAfterMinute: {
      type: Number,
      default: 0,
      min: 0,
      max: 59,
    },

    // Informational check-out window shown to admins/employees
    // (e.g. "6:00 PM - 6:30 PM"). Not currently enforced server-side.
    checkOutFromHour: {
      type: Number,
      default: 18,
      min: 0,
      max: 23,
    },
    checkOutFromMinute: {
      type: Number,
      default: 0,
      min: 0,
      max: 59,
    },
    checkOutToHour: {
      type: Number,
      default: 18,
      min: 0,
      max: 23,
    },
    checkOutToMinute: {
      type: Number,
      default: 30,
      min: 0,
      max: 59,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('CompanySettings', companySettingsSchema);