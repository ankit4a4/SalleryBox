const { body } = require('express-validator');

const mobileField = body('mobile')
  .trim()
  .matches(/^\+?[0-9]{10,15}$/)
  .withMessage('A valid mobile number is required.');

const purposeField = body('purpose')
  .isIn(['signup', 'forgot_password'])
  .withMessage('purpose must be either "signup" or "forgot_password".');

// First-time setup / forgot-password now skip OTP entirely: the
// account password is a 4-digit numeric PIN, set only after the
// mobile number is matched against an admin-added account.
const pinField = (field = 'password') =>
  body(field)
    .isString()
    .matches(/^[0-9]{4}$/)
    .withMessage('Password must be exactly 4 digits.');

const portalField = body('portal')
  .optional()
  .isIn(['employee', 'admin'])
  .withMessage('portal must be either "employee" or "admin".');

const checkMobileValidators = [mobileField, purposeField];

const setPasswordValidators = [mobileField, pinField('password')];

const loginValidators = [
  mobileField,
  body('password').isString().notEmpty().withMessage('Password is required.'),
  portalField,
];

const resetPasswordValidators = [mobileField, pinField('password')];

module.exports = {
  checkMobileValidators,
  setPasswordValidators,
  loginValidators,
  resetPasswordValidators,
};
