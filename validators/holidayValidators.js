const { body, query } = require('express-validator');

const createHolidayValidators = [
  body('name').trim().isLength({ min: 2, max: 120 }).withMessage('name must be between 2 and 120 characters.'),
  body('date').matches(/^\d{4}-\d{2}-\d{2}$/).withMessage('date must be a valid date (YYYY-MM-DD).'),
  body('description').optional({ nullable: true, checkFalsy: true }).trim().isLength({ max: 300 }),
];

const updateHolidayValidators = [
  body('name').optional().trim().isLength({ min: 2, max: 120 }),
  body('date').optional().matches(/^\d{4}-\d{2}-\d{2}$/).withMessage('date must be a valid date (YYYY-MM-DD).'),
  body('description').optional({ nullable: true, checkFalsy: true }).trim().isLength({ max: 300 }),
  body('active').optional().isBoolean(),
];

const adminListHolidaysValidators = [
  query('from').optional().matches(/^\d{4}-\d{2}-\d{2}$/),
  query('to').optional().matches(/^\d{4}-\d{2}-\d{2}$/),
];

module.exports = { createHolidayValidators, updateHolidayValidators, adminListHolidaysValidators };
