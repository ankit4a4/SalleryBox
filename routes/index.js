const express = require('express');
const healthRoutes = require('./healthRoutes');
const authRoutes = require('./authRoutes');
const employeeRoutes = require('./employeeRoutes');
const companySettingsRoutes = require('./companySettingsRoutes');
const adminRoutes = require('./adminRoutes');
const attendanceRoutes = require('./attendanceRoutes');
const leaveRoutes = require('./leaveRoutes');
const holidayRoutes = require('./holidayRoutes');
const payrollRoutes = require('./payrollRoutes');
const salaryRoutes = require('./salaryRoutes');
const notificationRoutes = require('./notificationRoutes');

const router = express.Router();

// Mount feature routes here as they are built in later phases
router.use('/', healthRoutes);
router.use('/auth', authRoutes);
router.use('/employees', employeeRoutes);
router.use('/company-settings', companySettingsRoutes);
router.use('/admin', adminRoutes);
router.use('/attendance', attendanceRoutes);
router.use('/leaves', leaveRoutes);
router.use('/holidays', holidayRoutes);
router.use('/payroll', payrollRoutes);
router.use('/salary', salaryRoutes);
router.use('/notifications', notificationRoutes);

module.exports = router;
