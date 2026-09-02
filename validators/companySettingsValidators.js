const { body } = require('express-validator');

// Mirrors the field constraints on models/CompanySettings.js. All fields
// are optional here since PUT /api/company-settings is a partial update
// (services/companySettingsService.js only touches fields that are
// present in the body).
const updateCompanySettingsValidators = [
  body('companyName').optional().trim().isLength({ min: 1, max: 120 }).withMessage('companyName must be between 1 and 120 characters.'),
  body('logo').optional({ nullable: true, checkFalsy: true }).trim().isLength({ max: 500 }),
  body('officeAddress').optional({ nullable: true, checkFalsy: true }).trim().isLength({ max: 300 }),
  body('officeLatitude').optional({ nullable: true, checkFalsy: true }).isFloat({ min: -90, max: 90 }).withMessage('officeLatitude must be between -90 and 90.'),
  body('officeLongitude').optional({ nullable: true, checkFalsy: true }).isFloat({ min: -180, max: 180 }).withMessage('officeLongitude must be between -180 and 180.'),
  body('allowedRadiusMeters').optional().isInt({ min: 0 }).withMessage('allowedRadiusMeters must be a non-negative integer.'),
  body('lateAfterHour').optional().isInt({ min: 0, max: 23 }).withMessage('lateAfterHour must be between 0 and 23.'),
  body('lateAfterMinute').optional().isInt({ min: 0, max: 59 }).withMessage('lateAfterMinute must be between 0 and 59.'),
  body('checkOutFromHour').optional().isInt({ min: 0, max: 23 }).withMessage('checkOutFromHour must be between 0 and 23.'),
  body('checkOutFromMinute').optional().isInt({ min: 0, max: 59 }).withMessage('checkOutFromMinute must be between 0 and 59.'),
  body('checkOutToHour').optional().isInt({ min: 0, max: 23 }).withMessage('checkOutToHour must be between 0 and 23.'),
  body('checkOutToMinute').optional().isInt({ min: 0, max: 59 }).withMessage('checkOutToMinute must be between 0 and 59.'),
];

module.exports = { updateCompanySettingsValidators };
