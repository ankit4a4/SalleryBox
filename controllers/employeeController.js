const catchAsync = require('../utils/catchAsync');
const employeeService = require('../services/employeeService');

// POST /api/employees (admin)
const createEmployee = catchAsync(async (req, res) => {
  const employee = await employeeService.createEmployee(req.body, req.user._id);
  res.status(201).json({ success: true, message: 'Employee created successfully.', employee });
});

// GET /api/employees (admin) — supports ?search=&department=&designation=&status=&page=&limit=
const listEmployees = catchAsync(async (req, res) => {
  const { search, department, designation, status, page, limit } = req.query;
  const result = await employeeService.listEmployees({ search, department, designation, status, page, limit });
  res.status(200).json({ success: true, ...result });
});

// GET /api/employees/:id (admin)
const getEmployee = catchAsync(async (req, res) => {
  const employee = await employeeService.getEmployeeById(req.params.id);
  res.status(200).json({ success: true, employee });
});

// PUT /api/employees/:id (admin)
const updateEmployee = catchAsync(async (req, res) => {
  const employee = await employeeService.updateEmployee(req.params.id, req.body);
  res.status(200).json({ success: true, message: 'Employee updated successfully.', employee });
});

// PATCH /api/employees/:id/status (admin)
const setEmployeeStatus = catchAsync(async (req, res) => {
  const employee = await employeeService.setEmployeeStatus(req.params.id, req.body.status);
  res.status(200).json({ success: true, message: 'Employee status updated successfully.', employee });
});

// DELETE /api/employees/:id (super_admin, admin only — see routes)
const deleteEmployee = catchAsync(async (req, res) => {
  await employeeService.deleteEmployee(req.params.id);
  res.status(200).json({ success: true, message: 'Employee deleted successfully.' });
});

// GET /api/employees/me — identity always comes from the authenticated
// session (req.user), never trusted from the frontend/params.
const getMyProfile = catchAsync(async (req, res) => {
  const employee = await employeeService.getEmployeeByUserId(req.user._id);
  res.status(200).json({ success: true, employee });
});

// PATCH /api/employees/me — employee self-service. Only personal-detail
// fields (email, dateOfBirth, emergencyContact, address) are writable;
// identity always comes from the authenticated session.
const updateMyProfile = catchAsync(async (req, res) => {
  const employee = await employeeService.updateOwnProfile(req.user._id, req.body);
  res.status(200).json({ success: true, message: 'Profile updated successfully.', employee });
});

module.exports = {
  createEmployee,
  listEmployees,
  getEmployee,
  updateEmployee,
  setEmployeeStatus,
  deleteEmployee,
  getMyProfile,
  updateMyProfile,
};
