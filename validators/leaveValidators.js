const { body, query, param } = require('express-validator');

const dateKeyField = (field) =>
  body(field)
    .matches(/^\d{4}-\d{2}-\d{2}$/)
    .withMessage(`${field} must be a valid date (YYYY-MM-DD).`);

const applyLeaveValidators = [
  body('leaveTypeId').isMongoId().withMessage('A valid leaveTypeId is required.'),
  dateKeyField('startDate'),
  dateKeyField('endDate'),
  body('reason').trim().isLength({ min: 3, max: 500 }).withMessage('reason must be between 3 and 500 characters.'),
];

const listMyLeaveValidators = [
  query('status').optional().isIn(['pending', 'approved', 'rejected', 'cancelled']),
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
];

const balanceQueryValidators = [query('year').optional().isInt({ min: 2000, max: 2100 })];

const leaveIdParamValidators = [param('id').isMongoId().withMessage('Invalid leave request id.')];

// ---------- Admin ----------

const createLeaveTypeValidators = [
  body('name').trim().isLength({ min: 2, max: 80 }).withMessage('name must be between 2 and 80 characters.'),
  body('description').optional({ nullable: true, checkFalsy: true }).trim().isLength({ max: 300 }),
  body('annualAllocation').optional().isFloat({ min: 0 }).withMessage('annualAllocation must be a non-negative number.'),
  body('paid').optional().isBoolean(),
  body('requiresApproval').optional().isBoolean(),
];

const updateLeaveTypeValidators = [
  body('name').optional().trim().isLength({ min: 2, max: 80 }),
  body('description').optional({ nullable: true, checkFalsy: true }).trim().isLength({ max: 300 }),
  body('annualAllocation').optional().isFloat({ min: 0 }),
  body('paid').optional().isBoolean(),
  body('requiresApproval').optional().isBoolean(),
];

const leaveTypeStatusValidators = [
  body('active').isBoolean().withMessage('active must be a boolean.'),
];

const adminListRequestsValidators = [
  query('employeeId').optional().isMongoId(),
  query('leaveTypeId').optional().isMongoId(),
  query('status').optional().isIn(['pending', 'approved', 'rejected', 'cancelled']),
  query('from').optional().matches(/^\d{4}-\d{2}-\d{2}$/),
  query('to').optional().matches(/^\d{4}-\d{2}-\d{2}$/),
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
];

const reviewLeaveValidators = [
  body('adminRemark').optional({ nullable: true, checkFalsy: true }).trim().isLength({ max: 500 }),
];

const adminBalanceQueryValidators = [
  query('employeeId').optional().isMongoId(),
  query('leaveTypeId').optional().isMongoId(),
  query('year').optional().isInt({ min: 2000, max: 2100 }),
];

const setAllocationValidators = [
  body('employeeId').isMongoId().withMessage('A valid employeeId is required.'),
  body('leaveTypeId').isMongoId().withMessage('A valid leaveTypeId is required.'),
  body('year').isInt({ min: 2000, max: 2100 }).withMessage('A valid year is required.'),
  body('allocated').isFloat({ min: 0 }).withMessage('allocated must be a non-negative number.'),
];

module.exports = {
  applyLeaveValidators,
  listMyLeaveValidators,
  balanceQueryValidators,
  leaveIdParamValidators,
  createLeaveTypeValidators,
  updateLeaveTypeValidators,
  leaveTypeStatusValidators,
  adminListRequestsValidators,
  reviewLeaveValidators,
  adminBalanceQueryValidators,
  setAllocationValidators,
};
