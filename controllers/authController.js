const authService = require('../services/authService');
const catchAsync = require('../utils/catchAsync');
const { setSessionCookie, clearSessionCookie, SESSION_COOKIE_NAME } = require('../utils/cookies');

// POST /api/auth/check-mobile
// Step 1 of first-time setup / forgot-password, no OTP: just confirms
// the mobile number matches an account in the right state so the
// frontend can move to the password step.
const checkMobile = catchAsync(async (req, res) => {
  const { mobile, purpose } = req.body;
  await authService.checkMobile({ mobile, purpose });

  res.status(200).json({
    success: true,
    message: 'Mobile number verified.',
  });
});

// POST /api/auth/set-password (first-time setup completion)
const setPassword = catchAsync(async (req, res) => {
  const { mobile, password: newPassword } = req.body;

  const { user, expiresAt, rawToken } = await authService.completeSetup({
    mobile,
    newPassword,
    userAgent: req.get('user-agent'),
    ip: req.ip,
  });

  setSessionCookie(res, rawToken);

  res.status(200).json({
    success: true,
    message: 'Account activated successfully.',
    user,
    session: { expiresAt },
  });
});

// POST /api/auth/login
const login = catchAsync(async (req, res) => {
  const { mobile, password: plainPassword, portal } = req.body;

  const { user, rawToken, expiresAt } = await authService.login({
    mobile,
    plainPassword,
    portal,
    userAgent: req.get('user-agent'),
    ip: req.ip,
  });

  setSessionCookie(res, rawToken);

  res.status(200).json({
    success: true,
    message: 'Login successful.',
    user,
    session: { expiresAt },
  });
});

// POST /api/auth/logout
const logout = catchAsync(async (req, res) => {
  const rawToken = req.cookies ? req.cookies[SESSION_COOKIE_NAME] : null;
  await authService.logout({ rawToken });
  clearSessionCookie(res);

  res.status(200).json({
    success: true,
    message: 'Logged out successfully.',
  });
});

// POST /api/auth/reset-password
const resetPassword = catchAsync(async (req, res) => {
  const { mobile, password: newPassword } = req.body;
  await authService.resetPassword({ mobile, newPassword });

  res.status(200).json({
    success: true,
    message: 'Password reset successfully. Please log in with your new password.',
  });
});

// GET /api/auth/me
const me = catchAsync(async (req, res) => {
  res.status(200).json({
    success: true,
    user: req.user,
  });
});

module.exports = {
  checkMobile,
  setPassword,
  login,
  logout,
  resetPassword,
  me,
};
