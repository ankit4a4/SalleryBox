const rateLimit = require('express-rate-limit');

// Shared JSON-shaped handler so rate-limit responses match the rest of the API
function jsonRateLimitHandler(req, res) {
  res.status(429).json({
    success: false,
    message: 'Too many requests. Please try again later.',
  });
}

// Check-mobile (first-time setup / forgot-password, step 1): tight
// limit since it reveals (via error vs success) whether a mobile
// number has a matching account.
const checkMobileLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  handler: jsonRateLimitHandler,
});

// Login: no OTP step in front of it and the password is only a
// 4-digit PIN (10,000 combinations), so this is the main brute-force
// choke point — kept tighter than a normal login limiter would be.
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  standardHeaders: true,
  legacyHeaders: false,
  handler: jsonRateLimitHandler,
});

// Set-password (first-time setup) / reset-password: there's no
// OTP-verified token gating these anymore (mobile match only), so
// this is the second brute-force choke point alongside login.
const passwordSetupLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  standardHeaders: true,
  legacyHeaders: false,
  handler: jsonRateLimitHandler,
});

module.exports = { checkMobileLimiter, loginLimiter, passwordSetupLimiter };
