const catchAsync = require('../utils/catchAsync');
const holidayService = require('../services/holidayService');

// GET /api/holidays (employee)
const listHolidays = catchAsync(async (req, res) => {
  const result = await holidayService.listHolidays();
  res.status(200).json({ success: true, ...result });
});

// GET /api/admin/holidays
const adminListHolidays = catchAsync(async (req, res) => {
  const { from, to } = req.query;
  const holidays = await holidayService.adminListHolidays({ from, to });
  res.status(200).json({ success: true, holidays });
});

// POST /api/admin/holidays
const adminCreateHoliday = catchAsync(async (req, res) => {
  const holiday = await holidayService.createHoliday(req.body);
  res.status(201).json({ success: true, message: 'Holiday created.', holiday });
});

// PUT /api/admin/holidays/:id
const adminUpdateHoliday = catchAsync(async (req, res) => {
  const holiday = await holidayService.updateHoliday(req.params.id, req.body);
  res.status(200).json({ success: true, message: 'Holiday updated.', holiday });
});

// DELETE /api/admin/holidays/:id
const adminDeleteHoliday = catchAsync(async (req, res) => {
  await holidayService.deleteHoliday(req.params.id);
  res.status(200).json({ success: true, message: 'Holiday deleted.' });
});

module.exports = {
  listHolidays,
  adminListHolidays,
  adminCreateHoliday,
  adminUpdateHoliday,
  adminDeleteHoliday,
};
