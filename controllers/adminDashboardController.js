const catchAsync = require('../utils/catchAsync');
const adminDashboardService = require('../services/adminDashboardService');

// GET /api/admin/dashboard-stats (admin)
const getDashboardStats = catchAsync(async (req, res) => {
  const stats = await adminDashboardService.getDashboardStats();
  res.status(200).json({ success: true, stats });
});

module.exports = { getDashboardStats };
