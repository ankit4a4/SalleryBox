const catchAsync = require('../utils/catchAsync');
const companySettingsService = require('../services/companySettingsService');

// GET /api/company-settings (admin)
const getCompanySettings = catchAsync(async (req, res) => {
  const settings = await companySettingsService.getSettings();
  res.status(200).json({ success: true, settings });
});

// PUT /api/company-settings (admin)
const updateCompanySettings = catchAsync(async (req, res) => {
  const settings = await companySettingsService.updateSettings(req.body);
  res.status(200).json({ success: true, message: 'Company settings updated successfully.', settings });
});

module.exports = { getCompanySettings, updateCompanySettings };
