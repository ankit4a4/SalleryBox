const mongoose = require('mongoose');

/**
 * One document per employee per calendar day (server-date, see
 * services/attendanceService.js for the date-key helper). Selfies are
 * uploaded to Cloudinary (see utils/cloudinaryUpload.js); we store the
 * secure_url (for display) and the public_id (so it can be deleted if
 * a save fails after upload). Access is still gated behind the
 * authenticated GET /api/attendance/selfie/:id/:kind route.
 */
const breakEntrySchema = new mongoose.Schema(
  {
    startedAt: { type: Date, required: true },
    endedAt: { type: Date, default: null },
  },
  { _id: false }
);

const attendanceSchema = new mongoose.Schema(
  {
    employee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      required: true,
      index: true,
    },

    // Server-side calendar date key, 'YYYY-MM-DD', in server local time.
    // One attendance document per employee per date (enforced by the
    // compound unique index below).
    date: {
      type: String,
      required: true,
    },

    checkInTime: { type: Date, default: null },
    checkOutTime: { type: Date, default: null },

    checkInSelfie: { type: String, default: null }, // Cloudinary secure_url
    checkInSelfiePublicId: { type: String, default: null },
    checkOutSelfie: { type: String, default: null }, // Cloudinary secure_url
    checkOutSelfiePublicId: { type: String, default: null },

    checkInLatitude: { type: Number, default: null },
    checkInLongitude: { type: Number, default: null },
    checkInAccuracy: { type: Number, default: null },
    checkInDistanceMeters: { type: Number, default: null },

    checkOutLatitude: { type: Number, default: null },
    checkOutLongitude: { type: Number, default: null },
    checkOutAccuracy: { type: Number, default: null },
    checkOutDistanceMeters: { type: Number, default: null },

    breaks: {
      type: [breakEntrySchema],
      default: [],
    },

    totalWorkingMinutes: { type: Number, default: null },
    breakMinutes: { type: Number, default: 0 },

    status: {
      type: String,
      enum: ['present', 'absent', 'late', 'working', 'checked_out', 'on_leave'],
      default: 'working',
    },

    remarks: { type: String, trim: true, default: null },
  },
  { timestamps: true }
);

attendanceSchema.index({ employee: 1, date: 1 }, { unique: true });

module.exports = mongoose.model('Attendance', attendanceSchema);
