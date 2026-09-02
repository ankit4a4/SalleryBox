const express = require('express');
const leaveController = require('../controllers/leaveController');
const { requireAuth } = require('../middleware/authMiddleware');
const { requireRole } = require('../middleware/roleMiddleware');
const validate = require('../validators/validate');
const {
  applyLeaveValidators,
  listMyLeaveValidators,
  balanceQueryValidators,
  leaveIdParamValidators,
} = require('../validators/leaveValidators');

const router = express.Router();

// All routes here are the employee's own leave data — identity comes
// from the session (req.user), never a client-supplied employeeId.
router.use(requireAuth, requireRole('employee'));

router.get('/types', leaveController.listLeaveTypes);
router.get('/balance', balanceQueryValidators, validate, leaveController.getMyBalance);

router.post('/', applyLeaveValidators, validate, leaveController.applyLeave);
router.get('/', listMyLeaveValidators, validate, leaveController.listMyRequests);
router.patch('/:id/cancel', leaveIdParamValidators, validate, leaveController.cancelMyRequest);

module.exports = router;
