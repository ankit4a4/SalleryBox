const { body, query } = require('express-validator');

const mobileField = body('mobile')
  .trim()
  .matches(/^\+?[0-9]{10,15}$/)
  .withMessage('A valid mobile number is required.');

const optionalMobileField = body('mobile')
  .optional()
  .trim()
  .matches(/^\+?[0-9]{10,15}$/)
  .withMessage('A valid mobile number is required.');

const emailField = body('email')
  .optional({ nullable: true, checkFalsy: true })
  .isEmail()
  .withMessage('A valid email is required.')
  .normalizeEmail();

const fullNameField = (optional) => {
  const chain = optional ? body('fullName').optional() : body('fullName');
  return chain
    .trim()
    .isLength({ min: 2, max: 120 })
    .withMessage('Full name must be between 2 and 120 characters.');
};

const employeeCodeField = body('employeeCode')
  .optional({ nullable: true, checkFalsy: true })
  .trim()
  .isLength({ max: 40 })
  .withMessage('Employee ID must be at most 40 characters.');

const departmentField = body('department')
  .optional({ nullable: true, checkFalsy: true })
  .trim()
  .isLength({ max: 80 })
  .withMessage('Department must be at most 80 characters.');

const designationField = body('designation')
  .optional({ nullable: true, checkFalsy: true })
  .trim()
  .isLength({ max: 80 })
  .withMessage('Designation must be at most 80 characters.');

const managerField = body('manager')
  .optional({ nullable: true, checkFalsy: true })
  .isMongoId()
  .withMessage('Invalid manager reference.');

const salaryField = body('salary')
  .optional({ nullable: true, checkFalsy: true })
  .isFloat({ min: 0 })
  .withMessage('Salary must be a non-negative number.');

const dateField = (field) =>
  body(field)
    .optional({ nullable: true, checkFalsy: true })
    .isISO8601()
    .withMessage(`${field} must be a valid date.`);

const emergencyContactFields = [
  body('emergencyContact.name').optional({ nullable: true, checkFalsy: true }).trim().isLength({ max: 120 }),
  body('emergencyContact.phone')
    .optional({ nullable: true, checkFalsy: true })
    .trim()
    .matches(/^\+?[0-9]{10,15}$/)
    .withMessage('Emergency contact phone must be a valid number.'),
  body('emergencyContact.relation').optional({ nullable: true, checkFalsy: true }).trim().isLength({ max: 60 }),
];

const addressFields = [
  body('address.line1').optional({ nullable: true, checkFalsy: true }).trim().isLength({ max: 200 }),
  body('address.line2').optional({ nullable: true, checkFalsy: true }).trim().isLength({ max: 200 }),
  body('address.city').optional({ nullable: true, checkFalsy: true }).trim().isLength({ max: 80 }),
  body('address.state').optional({ nullable: true, checkFalsy: true }).trim().isLength({ max: 80 }),
  body('address.postalCode').optional({ nullable: true, checkFalsy: true }).trim().isLength({ max: 20 }),
  body('address.country').optional({ nullable: true, checkFalsy: true }).trim().isLength({ max: 80 }),
];

const createEmployeeValidators = [
  mobileField,
  fullNameField(false),
  emailField,
  employeeCodeField,
  departmentField,
  designationField,
  managerField,
  salaryField,
  dateField('dateOfBirth'),
  dateField('dateOfJoining'),
  ...emergencyContactFields,
  ...addressFields,
];

const updateEmployeeValidators = [
  optionalMobileField,
  fullNameField(true),
  emailField,
  employeeCodeField,
  departmentField,
  designationField,
  managerField,
  salaryField,
  dateField('dateOfBirth'),
  dateField('dateOfJoining'),
  ...emergencyContactFields,
  ...addressFields,
];

const setStatusValidators = [
  body('status').isIn(['active', 'inactive']).withMessage('status must be either "active" or "inactive".'),
];

// Employee self-service (PATCH /employees/me). Intentionally limited to
// personal-detail fields only — fullName, mobile, department, designation,
// employeeCode, manager, salary, dateOfJoining stay admin-managed and are
// NOT accepted here.
const updateMyProfileValidators = [
  emailField,
  dateField('dateOfBirth'),
  ...emergencyContactFields,
  ...addressFields,
];

const listEmployeesValidators = [
  query('page').optional().isInt({ min: 1 }).withMessage('page must be a positive integer.'),
  query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('limit must be between 1 and 100.'),
  query('status').optional().isIn(['active', 'inactive']).withMessage('status must be either "active" or "inactive".'),
];

module.exports = {
  createEmployeeValidators,
  updateEmployeeValidators,
  setStatusValidators,
  listEmployeesValidators,
  updateMyProfileValidators,
};
