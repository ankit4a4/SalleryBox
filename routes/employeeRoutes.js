const express = require('express');
const employeeController = require('../controllers/employeeController');
const { requireAuth } = require('../middleware/authMiddleware');
const { requireRole } = require('../middleware/roleMiddleware');
const validate = require('../validators/validate');
const { ADMIN_ROLES } = require('../services/authService');
const {
  createEmployeeValidators,
  updateEmployeeValidators,
  setStatusValidators,
  listEmployeesValidators,
  updateMyProfileValidators,
} = require('../validators/employeeValidators');

const router = express.Router();

// Employee self-service — own profile only, identity from the session.
// Registered before '/:id' so 'me' is never treated as an id param.
router.get('/me', requireAuth, employeeController.getMyProfile);
router.patch('/me', requireAuth, updateMyProfileValidators, validate, employeeController.updateMyProfile);

// Everything below is admin-only (super_admin, admin, hr, manager).
router.use(requireAuth, requireRole(...ADMIN_ROLES));

router.get('/', listEmployeesValidators, validate, employeeController.listEmployees);
router.post('/', createEmployeeValidators, validate, employeeController.createEmployee);
router.get('/:id', employeeController.getEmployee);
router.put('/:id', updateEmployeeValidators, validate, employeeController.updateEmployee);
router.patch('/:id/status', setStatusValidators, validate, employeeController.setEmployeeStatus);

// Hard delete is more destructive than status toggling, so it's further
// restricted to super_admin/admin (not hr/manager, even though they can
// reach everything else in this router).
router.delete('/:id', requireRole('super_admin', 'admin'), employeeController.deleteEmployee);

module.exports = router;
