const { body, query, param } = require('express-validator');

const lineItemsValidator = (field) =>
  body(field)
    .optional()
    .isArray()
    .withMessage(`${field} must be an array.`)
    .bail()
    .custom((arr) => {
      for (const item of arr) {
        if (!item || typeof item.name !== 'string' || !item.name.trim()) {
          throw new Error(`Each ${field} item needs a name.`);
        }
        if (typeof item.amount !== 'number' || item.amount < 0) {
          throw new Error(`Each ${field} item needs a non-negative amount.`);
        }
      }
      return true;
    });

const employeeIdParamValidators = [param('employeeId').isMongoId().withMessage('Invalid employee id.')];

const setSalaryValidators = [
  param('employeeId').isMongoId().withMessage('Invalid employee id.'),
  body('basicSalary').isFloat({ min: 0 }).withMessage('basicSalary must be a non-negative number.'),
  body('effectiveFrom').optional().isISO8601().withMessage('effectiveFrom must be a valid date.'),
  lineItemsValidator('allowances'),
  lineItemsValidator('recurringDeductions'),
  body('reason').optional({ nullable: true, checkFalsy: true }).trim().isLength({ max: 300 }),
];

const generatePayrollValidators = [
  body('year').isInt({ min: 2000, max: 2100 }).withMessage('A valid year is required.'),
  body('month').isInt({ min: 1, max: 12 }).withMessage('A valid month (1-12) is required.'),
  body('employeeIds').optional().isArray(),
  body('employeeIds.*').optional().isMongoId(),
];

const adminListPayrollValidators = [
  query('year').optional().isInt({ min: 2000, max: 2100 }),
  query('month').optional().isInt({ min: 1, max: 12 }),
  query('status').optional().isIn(['draft', 'generated', 'finalized', 'paid']),
  query('employeeId').optional().isMongoId(),
  query('department').optional().trim(),
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
];

const summaryQueryValidators = [
  query('year').isInt({ min: 2000, max: 2100 }).withMessage('year is required.'),
  query('month').isInt({ min: 1, max: 12 }).withMessage('month is required.'),
];

const payrollIdParamValidators = [param('id').isMongoId().withMessage('Invalid payroll id.')];

const adjustmentValidators = [
  param('id').isMongoId().withMessage('Invalid payroll id.'),
  body('category').isIn(['earning', 'deduction']).withMessage('category must be earning or deduction.'),
  body('type').isString().notEmpty().withMessage('type is required.'),
  body('amount').isFloat({ gt: 0 }).withMessage('amount must be a positive number.'),
  body('reason').trim().isLength({ min: 2, max: 300 }).withMessage('reason must be between 2 and 300 characters.'),
];

const removeAdjustmentValidators = [
  param('id').isMongoId().withMessage('Invalid payroll id.'),
  param('adjustmentId').isMongoId().withMessage('Invalid adjustment id.'),
];

const myPayslipQueryValidators = [
  query('year').isInt({ min: 2000, max: 2100 }).withMessage('year is required.'),
  query('month').isInt({ min: 1, max: 12 }).withMessage('month is required.'),
];

module.exports = {
  employeeIdParamValidators,
  setSalaryValidators,
  generatePayrollValidators,
  adminListPayrollValidators,
  summaryQueryValidators,
  payrollIdParamValidators,
  adjustmentValidators,
  removeAdjustmentValidators,
  myPayslipQueryValidators,
};
