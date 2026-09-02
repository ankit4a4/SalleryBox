const { body, query, param } = require('express-validator');

// multipart/form-data fields arrive as strings, so numeric GPS fields
// are validated with toFloat() to coerce before the service layer sees them.
const checkInOutValidators = [
  body('latitude')
    .exists({ checkFalsy: false })
    .withMessage('latitude is required.')
    .bail()
    .isFloat({ min: -90, max: 90 })
    .withMessage('latitude must be a valid number between -90 and 90.')
    .toFloat(),
  body('longitude')
    .exists({ checkFalsy: false })
    .withMessage('longitude is required.')
    .bail()
    .isFloat({ min: -180, max: 180 })
    .withMessage('longitude must be a valid number between -180 and 180.')
    .toFloat(),
  body('accuracy').optional().isFloat({ min: 0 }).withMessage('accuracy must be a non-negative number.').toFloat(),
];

const historyValidators = [
  query('page').optional().isInt({ min: 1 }).withMessage('page must be a positive integer.'),
  query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('limit must be between 1 and 100.'),
  query('from').optional().isISO8601().withMessage('from must be a valid date (YYYY-MM-DD).'),
  query('to').optional().isISO8601().withMessage('to must be a valid date (YYYY-MM-DD).'),
];

const adminListValidators = [
  query('date').optional().isISO8601().withMessage('date must be a valid date (YYYY-MM-DD).'),
  query('from').optional().isISO8601().withMessage('from must be a valid date (YYYY-MM-DD).'),
  query('to').optional().isISO8601().withMessage('to must be a valid date (YYYY-MM-DD).'),
  query('employeeId').optional().isMongoId().withMessage('Invalid employeeId.'),
  query('department').optional().trim().isLength({ max: 80 }),
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
];

const selfieIdParamValidators = [
  param('id').isMongoId().withMessage('Invalid attendance id.'),
  param('kind').isIn(['checkin', 'checkout']).withMessage('Invalid selfie kind.'),
];

const requestCorrectionValidators = [
  body('date').isISO8601().withMessage('date must be a valid date (YYYY-MM-DD).'),
  body('reason').trim().isLength({ min: 3, max: 500 }).withMessage('reason must be between 3 and 500 characters.'),
  body('requestedChange').isObject().withMessage('requestedChange must be an object.'),
  body('requestedChange.checkInTime').optional({ nullable: true }).isISO8601(),
  body('requestedChange.checkOutTime').optional({ nullable: true }).isISO8601(),
  body('requestedChange.remarks').optional({ nullable: true }).trim().isLength({ max: 500 }),
];

const reviewCorrectionValidators = [
  body('decision').isIn(['approved', 'rejected']).withMessage('decision must be "approved" or "rejected".'),
  body('adminRemark').optional({ nullable: true }).trim().isLength({ max: 500 }),
];

module.exports = {
  checkInOutValidators,
  historyValidators,
  adminListValidators,
  selfieIdParamValidators,
  requestCorrectionValidators,
  reviewCorrectionValidators,
};
