const User = require('../models/User');
const AppError = require('../utils/AppError');
const catchAsync = require('../utils/catchAsync');
const sessionService = require('../services/sessionService');
const { SESSION_COOKIE_NAME } = require('../utils/cookies');

/**
 * Requires a valid session cookie. Attaches `req.user` (Mongoose doc,
 * password hash excluded) and `req.sessionToken` (raw token, in case a
 * downstream handler needs it, e.g. logout) on success.
 */
const requireAuth = catchAsync(async (req, res, next) => {
  const rawToken = req.cookies ? req.cookies[SESSION_COOKIE_NAME] : null;

  if (!rawToken) {
    throw new AppError('Authentication required.', 401);
  }

  const session = await sessionService.findValidSessionByRawToken(rawToken);
  if (!session) {
    throw new AppError('Session is invalid or has expired. Please log in again.', 401);
  }

  const user = await User.findById(session.user);
  if (!user || user.status !== 'active') {
    throw new AppError('Session is invalid or has expired. Please log in again.', 401);
  }

  // A password reset / admin revoke bumps sessionVersion, instantly
  // invalidating sessions issued before that point even if the
  // Session document itself hasn't been individually revoked yet.
  if (session.sessionVersion !== user.sessionVersion) {
    throw new AppError('Session is invalid or has expired. Please log in again.', 401);
  }

  req.user = user;
  req.sessionToken = rawToken;
  next();
});

module.exports = { requireAuth };
