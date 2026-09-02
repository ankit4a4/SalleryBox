const express = require('express');
const authController = require('../controllers/authController');
const { requireAuth } = require('../middleware/authMiddleware');
const {
  checkMobileLimiter,
  loginLimiter,
  passwordSetupLimiter,
} = require('../middleware/rateLimiters');
const validate = require('../validators/validate');
const {
  checkMobileValidators,
  setPasswordValidators,
  loginValidators,
  resetPasswordValidators,
} = require('../validators/authValidators');

const router = express.Router();

router.post(
  '/check-mobile',
  checkMobileLimiter,
  checkMobileValidators,
  validate,
  authController.checkMobile
);
router.post(
  '/set-password',
  passwordSetupLimiter,
  setPasswordValidators,
  validate,
  authController.setPassword
);
router.post('/login', loginLimiter, loginValidators, validate, authController.login);
router.post('/logout', requireAuth, authController.logout);
router.post(
  '/reset-password',
  passwordSetupLimiter,
  resetPasswordValidators,
  validate,
  authController.resetPassword
);
router.get('/me', requireAuth, authController.me);

module.exports = router;
