const express = require('express');
const payrollController = require('../controllers/payrollController');
const { requireAuth } = require('../middleware/authMiddleware');
const { requireRole } = require('../middleware/roleMiddleware');
const validate = require('../validators/validate');
const { myPayslipQueryValidators } = require('../validators/payrollValidators');

const router = express.Router();

// All routes here are the employee's own payroll data — identity comes
// from the session (req.user), never a client-supplied employeeId.
router.use(requireAuth, requireRole('employee'));

router.get('/me', payrollController.getMyPayrollHistory);
router.get('/me/payslip', myPayslipQueryValidators, validate, payrollController.getMyPayslip);

module.exports = router;
