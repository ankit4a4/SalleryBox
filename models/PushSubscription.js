const mongoose = require('mongoose');

/**
 * Phase 7: stores a browser's Web Push subscription so the server can
 * send push messages later. A user can have many subscriptions (one
 * per device/browser) — do NOT assume a 1:1 relationship.
 *
 * Never store anything here beyond what the Push API itself returns;
 * this is not a place for employee/attendance/payroll data.
 */
const pushSubscriptionSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },

    endpoint: {
      type: String,
      required: true,
      unique: true,
    },

    keys: {
      p256dh: { type: String, required: true },
      auth: { type: String, required: true },
    },

    userAgent: {
      type: String,
      trim: true,
      default: null,
    },

    lastSeenAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

pushSubscriptionSchema.index({ user: 1 });

module.exports = mongoose.model('PushSubscription', pushSubscriptionSchema);
