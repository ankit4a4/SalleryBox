const crypto = require('crypto');

/**
 * Generates a numeric OTP of the given length (default 6 digits).
 * Uses crypto.randomInt for cryptographically secure randomness.
 */
function generateNumericOtp(length = 6) {
  const min = 10 ** (length - 1);
  const max = 10 ** length - 1;
  return String(crypto.randomInt(min, max + 1));
}

/**
 * Generates a high-entropy opaque token (hex string) suitable for
 * session tokens or one-time "verified" proof tokens.
 */
function generateOpaqueToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('hex');
}

/**
 * SHA-256 hash, used for looking up high-entropy tokens (session
 * tokens, OTP-verified proof tokens) where the stored value only needs
 * to resist reversal, not brute-force guessing of a short secret
 * (that's what bcrypt is for — see utils/password.js).
 */
function sha256(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

module.exports = { generateNumericOtp, generateOpaqueToken, sha256 };
