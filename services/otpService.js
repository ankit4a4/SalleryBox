const Otp = require('../models/Otp');
const AppError = require('../utils/AppError');
const password = require('../utils/password');
const { generateNumericOtp, generateOpaqueToken, sha256 } = require('../utils/crypto');

const OTP_LENGTH = 6;
const OTP_EXPIRY_MINUTES = parseInt(process.env.OTP_EXPIRY_MINUTES, 10) || 5;
const OTP_MAX_ATTEMPTS = parseInt(process.env.OTP_MAX_ATTEMPTS, 10) || 5;
const OTP_RESEND_COOLDOWN_SECONDS = parseInt(process.env.OTP_RESEND_COOLDOWN_SECONDS, 10) || 60;
const VERIFIED_TOKEN_TTL_MINUTES = parseInt(process.env.OTP_VERIFIED_TOKEN_TTL_MINUTES, 10) || 10;

/**
 * Issues a new OTP for (mobile, purpose). Enforces a resend cooldown
 * against the most recent OTP for the same mobile+purpose, independent
 * of the per-IP rate limiting applied at the route layer.
 *
 * Returns the plaintext OTP so the caller (controller) can dispatch it
 * (SMS provider in production; console log in development — see
 * known issues in the Phase 2 handover, no SMS provider is wired up yet).
 */
async function issueOtp({ mobile, purpose }) {
  const recent = await Otp.findOne({ mobile, purpose }).sort({ createdAt: -1 });

  if (recent && !recent.consumed) {
    const secondsSinceLast = (Date.now() - recent.createdAt.getTime()) / 1000;
    if (secondsSinceLast < OTP_RESEND_COOLDOWN_SECONDS) {
      const waitSeconds = Math.ceil(OTP_RESEND_COOLDOWN_SECONDS - secondsSinceLast);
      throw new AppError(`Please wait ${waitSeconds}s before requesting another OTP.`, 429);
    }
  }

  const otp = generateNumericOtp(OTP_LENGTH);
  const otpHash = await password.hash(otp);
  const expiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);

  await Otp.create({
    mobile,
    purpose,
    otpHash,
    expiresAt,
    maxAttempts: OTP_MAX_ATTEMPTS,
  });

  return otp;
}

/**
 * Verifies an OTP. On success, issues a short-lived opaque
 * "verifiedToken" (raw value returned to caller, hash stored) that
 * proves this OTP was verified, for the follow-up set-password /
 * reset-password step. The OTP itself is single-use for verification.
 */
async function verifyOtp({ mobile, purpose, code }) {
  const otpDoc = await Otp.findOne({ mobile, purpose, consumed: false }).sort({ createdAt: -1 });

  if (!otpDoc) {
    throw new AppError('No pending OTP found. Please request a new one.', 400);
  }

  if (otpDoc.expiresAt.getTime() < Date.now()) {
    throw new AppError('OTP has expired. Please request a new one.', 400);
  }

  if (otpDoc.attempts >= otpDoc.maxAttempts) {
    throw new AppError('Too many incorrect attempts. Please request a new OTP.', 429);
  }

  const isMatch = await password.compare(code, otpDoc.otpHash);

  if (!isMatch) {
    otpDoc.attempts += 1;
    await otpDoc.save();
    const remaining = otpDoc.maxAttempts - otpDoc.attempts;
    if (remaining <= 0) {
      throw new AppError('Too many incorrect attempts. Please request a new OTP.', 429);
    }
    throw new AppError(`Incorrect OTP. ${remaining} attempt(s) remaining.`, 400);
  }

  const verifiedToken = generateOpaqueToken(24);
  otpDoc.verified = true;
  otpDoc.verifiedTokenHash = sha256(verifiedToken);
  otpDoc.verifiedTokenExpiresAt = new Date(Date.now() + VERIFIED_TOKEN_TTL_MINUTES * 60 * 1000);
  await otpDoc.save();

  return { verifiedToken };
}

/**
 * Confirms a verifiedToken is valid for (mobile, purpose) and consumes
 * it (single use), so set-password/reset-password can only run once
 * per successful OTP verification.
 */
async function consumeVerifiedToken({ mobile, purpose, verifiedToken }) {
  if (!verifiedToken) {
    throw new AppError('OTP verification is required before this step.', 400);
  }

  const tokenHash = sha256(verifiedToken);
  const otpDoc = await Otp.findOne({
    mobile,
    purpose,
    verified: true,
    consumed: false,
    verifiedTokenHash: tokenHash,
  }).sort({ createdAt: -1 });

  if (!otpDoc) {
    throw new AppError('OTP verification is invalid or already used. Please verify again.', 400);
  }

  if (!otpDoc.verifiedTokenExpiresAt || otpDoc.verifiedTokenExpiresAt.getTime() < Date.now()) {
    throw new AppError('OTP verification has expired. Please verify again.', 400);
  }

  otpDoc.consumed = true;
  await otpDoc.save();
}

module.exports = { issueOtp, verifyOtp, consumeVerifiedToken };
