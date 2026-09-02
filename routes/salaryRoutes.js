const express = require('express');
const salaryController = require('../controllers/salaryController');
const { requireAuth } = require('../middleware/authMiddleware');
const { requireRole } = require('../middleware/roleMiddleware');

const router = express.Router();

// Employee's own salary data only — identity comes from the session.
router.use(requireAuth, requireRole('employee'));

router.get('/me', salaryController.getMySalary);
router.get('/me/history', salaryController.getMySalaryHistory);

module.exports = router;
