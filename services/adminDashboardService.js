const Employee = require('../models/Employee');
const Attendance = require('../models/Attendance');
const LeaveRequest = require('../models/LeaveRequest');
const { dateKeyFor } = require('./attendanceService');
const companySettingsService = require('./companySettingsService');

function toPublicEmployeeStub(emp) {
  if (!emp) return null;
  return {
    id: emp._id,
    fullName: emp.fullName,
    employeeCode: emp.employeeCode || null,
    department: emp.department || null,
    designation: emp.designation || null,
    profilePhoto: emp.profilePhoto || null,
  };
}

/**
 * Today's headline numbers for the admin dashboard, plus the actual
 * employee lists behind each number (present / late / on-leave / absent)
 * so the UI can show who, not just how many.
 */
async function getDashboardStats() {
  const today = dateKeyFor();
  const settings = await companySettingsService.getSettings();

  const [activeEmployees, totalEmployees, inactiveEmployees, todayRecords, todayLeaves] = await Promise.all([
    Employee.find({ status: 'active' }).select('fullName employeeCode department designation profilePhoto'),
    Employee.countDocuments({}),
    Employee.countDocuments({ status: 'inactive' }),
    Attendance.find({ date: today, checkInTime: { $ne: null } }).populate(
      'employee',
      'fullName employeeCode department designation profilePhoto'
    ),
    LeaveRequest.find({
      status: 'approved',
      startDate: { $lte: today },
      endDate: { $gte: today },
    }).populate('employee', 'fullName employeeCode department designation profilePhoto'),
  ]);

  const presentIds = new Set();
  const presentList = [];
  const lateList = [];
  todayRecords.forEach((r) => {
    if (!r.employee) return;
    presentIds.add(String(r.employee._id));
    const entry = {
      ...toPublicEmployeeStub(r.employee),
      checkInTime: r.checkInTime,
      checkOutTime: r.checkOutTime,
      status: r.status,
    };
    presentList.push(entry);
    if (r.status === 'late') lateList.push(entry);
  });

  const leaveIds = new Set();
  const onLeaveList = [];
  todayLeaves.forEach((lr) => {
    if (!lr.employee) return;
    leaveIds.add(String(lr.employee._id));
    onLeaveList.push(toPublicEmployeeStub(lr.employee));
  });

  const absentList = activeEmployees
    .filter((e) => !presentIds.has(String(e._id)) && !leaveIds.has(String(e._id)))
    .map(toPublicEmployeeStub);

  const activeCount = activeEmployees.length;
  const presentToday = presentList.length;
  const lateToday = lateList.length;
  const onLeave = onLeaveList.length;
  const absentToday = absentList.length;
  const attendanceRate = activeCount > 0 ? Math.round((presentToday / activeCount) * 100) : 0;

  return {
    totalEmployees,
    activeEmployees: activeCount,
    inactiveEmployees,
    presentToday,
    absentToday,
    onLeave,
    lateToday,
    attendanceRate,
    attendanceModuleEnabled: true,
    loginWindow: {
      lateAfterHour: settings.lateAfterHour,
      lateAfterMinute: settings.lateAfterMinute,
    },
    checkOutWindow: {
      fromHour: settings.checkOutFromHour,
      fromMinute: settings.checkOutFromMinute,
      toHour: settings.checkOutToHour,
      toMinute: settings.checkOutToMinute,
    },
    today: {
      present: presentList,
      late: lateList,
      onLeave: onLeaveList,
      absent: absentList,
    },
  };
}

module.exports = { getDashboardStats };