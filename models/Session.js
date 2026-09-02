const mongoose = require('mongoose');

/**
 * Server-side session record backing the HTTP-only session cookie.
 *
 * The raw session token is only ever sent to the client (in the cookie);
 * only a SHA-256 hash of it is stored here, so a database read alone
 * can never yield a usable token. Tokens are high-entropy random values
 * (32 bytes / 256 bits), so a fast hash (SHA-256) is appropriate here —
 * unlike passwords/OTPs, which are low-entropy and use bcrypt.
 */
const sessionSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },

    tokenHash: {
      type: String,
      required: true,
      unique: true,
    },

    // Snapshot of User.sessionVersion at issue time. If the user's
    // current sessionVersion no longer matches, this session is treated
    // as invalid even before its natural expiry (used for "invalidate
    // old sessions" on password reset / admin revoke).
    sessionVersion: {
      type: Number,
      required: true,
    },

    userAgent: {
      type: String,
      default: null,
    },

    ip: {
      type: String,
      default: null,
    },

    expiresAt: {
      type: Date,
      required: true,
      index: { expires: 0 }, // TTL index: MongoDB auto-deletes at expiresAt
    },

    revoked: {
      type: Boolean,
      default: false,
    },

    revokedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Session', sessionSchema);
