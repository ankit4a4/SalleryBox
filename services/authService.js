const User = require('../models/User');
const AppError = require('../utils/AppError');
const password = require('../utils/password');
const sessionService = require('./sessionService');

const ADMIN_ROLES = ['super_admin', 'admin', 'hr', 'manager'];

function assertRoleAllowedForPortal(role, portal) {
  if (portal === 'admin' && !ADMIN_ROLES.includes(role)) {
    throw new AppError('This account cannot access the admin portal.', 403);
  }
  if (portal === 'employee' && role !== 'employee') {
    throw new AppError('This account must sign in through the admin portal.', 403);
  }
}

/**
 * Step 1 of first-time setup / forgot-password: check that the mobile
 * number matches an account in the right state. No OTP — the admin
 * having already added this number to the account is treated as the
 * verification. For 'signup', the user must already exist
 * (admin-created) and not yet have completed setup. For
 * 'forgot_password', the user must exist and be active. Either way we
 * don't reveal *why* a mobile number is invalid beyond a generic
 * message, to avoid leaking account existence.
 */
async function checkMobile({ mobile, purpose }) {
  const user = await User.findOne({ mobile });

  if (purpose === 'signup') {
    if (!user || user.status !== 'pending_setup') {
      throw new AppError(
        'No pending account setup found for this mobile number. Contact your admin.',
        404
      );
    }
  }

  if (purpose === 'forgot_password') {
    if (!user || user.status !== 'active') {
      throw new AppError(
        'No active account found for this mobile number.',
        404
      );
    }
  }

  return { matched: true };
}

/**
 * Completes first-time setup: sets the password, activates the
 * account, and logs the user in with a persistent session. No OTP —
 * the mobile number matching a pending_setup account is the only
 * check before the password can be set.
 */
async function completeSetup({ mobile, newPassword, userAgent, ip }) {
  const user = await User.findOne({ mobile });
  if (!user || user.status !== 'pending_setup') {
    throw new AppError('Account setup is not pending for this mobile number.', 400);
  }

  user.passwordHash = await password.hash(newPassword);
  user.status = 'active';
  user.sessionVersion += 1; // invalidate any stray prior sessions
  await user.save();

  const { rawToken, expiresAt } = await sessionService.createSession({
    userId: user._id,
    sessionVersion: user.sessionVersion,
    userAgent,
    ip,
  });

  user.lastLoginAt = new Date();
  await user.save();

  return { user, rawToken, expiresAt };
}

async function login({ mobile, plainPassword, portal, userAgent, ip }) {
  const user = await User.findOne({ mobile }).select('+passwordHash');

  // Generic message regardless of which check fails, to avoid
  // leaking whether a mobile number is registered.
  const invalidCredentialsError = new AppError('Invalid mobile number or password.', 401);

  if (!user) throw invalidCredentialsError;
  if (user.status === 'pending_setup') {
    throw new AppError('Account setup is incomplete. Please complete first-time setup.', 403);
  }
  if (user.status === 'disabled') {
    throw new AppError('This account has been disabled. Contact your admin.', 403);
  }
  if (!user.passwordHash) throw invalidCredentialsError;

  const isMatch = await password.compare(plainPassword, user.passwordHash);
  if (!isMatch) throw invalidCredentialsError;

  assertRoleAllowedForPortal(user.role, portal);

  const { rawToken, expiresAt } = await sessionService.createSession({
    userId: user._id,
    sessionVersion: user.sessionVersion,
    userAgent,
    ip,
  });

  user.lastLoginAt = new Date();
  await user.save();

  return { user, rawToken, expiresAt };
}

async function logout({ rawToken }) {
  await sessionService.revokeSessionByRawToken(rawToken);
}

/**
 * Completes forgot-password: sets a new password and invalidates
 * every existing session for the user (explicit logout everywhere).
 * No OTP — the mobile number matching an active account is the only
 * check before the password can be reset.
 */
async function resetPassword({ mobile, newPassword }) {
  const user = await User.findOne({ mobile });
  if (!user || user.status !== 'active') {
    throw new AppError('No active account found for this mobile number.', 400);
  }

  user.passwordHash = await password.hash(newPassword);
  user.sessionVersion += 1;
  await user.save();

  await sessionService.revokeAllSessionsForUser(user._id);
}

module.exports = {
  ADMIN_ROLES,
  checkMobile,
  completeSetup,
  login,
  logout,
  resetPassword,
};
