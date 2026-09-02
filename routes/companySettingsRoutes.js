const express = require('express');
const companySettingsController = require('../controllers/companySettingsController');
const { requireAuth } = require('../middleware/authMiddleware');
const { requireRole } = require('../middleware/roleMiddleware');
const validate = require('../validators/validate');
const { ADMIN_ROLES } = require('../services/authService');
const { updateCompanySettingsValidators } = require('../validators/companySettingsValidators');

const router = express.Router();

router.use(requireAuth, requireRole(...ADMIN_ROLES));

router.get('/', companySettingsController.getCompanySettings);
router.put('/', updateCompanySettingsValidators, validate, companySettingsController.updateCompanySettings);

module.exports = router;
