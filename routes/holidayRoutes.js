const express = require('express');
const holidayController = require('../controllers/holidayController');
const { requireAuth } = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/', requireAuth, holidayController.listHolidays);

module.exports = router;
