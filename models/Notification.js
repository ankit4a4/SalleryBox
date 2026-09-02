const mongoose = require('mongoose');

/**
 * Phase 7: in-app + push notification record. Always scoped to a single
 * User — employees only ever see their own (enforced at the service/
 * controller layer, never trust a client-supplied userId).
 */
const notificationSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },

    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },

    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },

    type: {
      type: String,
      enum: [
        'attendance_checkin',
        'attendance_checkout',
        'attendance_correction',
        'leave_submitted',
        'leave_approved',
        'leave_rejected',
        'leave_cancelled',
        'payroll_finalized',
        'payslip_available',
        'admin_broadcast',
      ],
      required: true,
    },

    // Optional structured payload (e.g. { url: '/dashboard' }) used by the
    // client to route on notification click. Never store sensitive data
    // here (no salary figures, no selfie paths, no OTPs).
    data: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },

    read: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  { timestamps: true }
);

notificationSchema.index({ user: 1, createdAt: -1 });
notificationSchema.index({ user: 1, read: 1 });

module.exports = mongoose.model('Notification', notificationSchema);
