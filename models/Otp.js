const mongoose = require('mongoose');

/**
 * OTP records for both first-time employee setup ('signup') and
 * 'forgot_password'. The OTP code itself is never stored in plaintext.
 *
 * After successful verification, a short-lived, single-use
 * `verifiedTokenHash` is issued so the client can prove "I already
 * verified this OTP" to the follow-up set-password/reset-password step
 * without re-transmitting the OTP or requiring it again.
 */
const otpSchema = new mongoose.Schema(
  {
    mobile: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },

    purpose: {
      type: String,
      enum: ['signup', 'forgot_password'],
      required: true,
    },

    otpHash: {
      type: String,
      required: true,
    },

    attempts: {
      type: Number,
      default: 0,
    },

    maxAttempts: {
      type: Number,
      default: 5,
    },

    verified: {
      type: Boolean,
      default: false,
    },

    // Opaque token issued after successful verify-otp; hashed at rest.
    verifiedTokenHash: {
      type: String,
      default: null,
    },

    verifiedTokenExpiresAt: {
      type: Date,
      default: null,
    },

    // Consumed once used by set-password / reset-password, so it can't be reused.
    consumed: {
      type: Boolean,
      default: false,
    },

    expiresAt: {
      type: Date,
      required: true,
      index: { expires: 0 }, // TTL index: MongoDB auto-deletes expired OTPs
    },
  },
  { timestamps: true }
);

// Fast lookup of the most recent OTP for a mobile+purpose pair
otpSchema.index({ mobile: 1, purpose: 1, createdAt: -1 });

module.exports = mongoose.model('Otp', otpSchema);
