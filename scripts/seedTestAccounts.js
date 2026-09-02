/**
 * DEV-ONLY UTILITY — not an API route, not part of Phase 2's API surface.
 *
 * Phase 2 implements authentication only; there is no "create employee"
 * API yet (that's Employee Management, likely Phase 3). But the auth
 * flows themselves require an admin-created User to exist before OTP
 * setup can run. This script seeds two accounts directly in MongoDB so
 * the Phase 2 flows can be exercised end-to-end:
 *
 *   1. A super_admin with a password already set (can log in immediately).
 *   2. An employee in 'pending_setup' status with NO password (must go
 *      through send-otp -> verify-otp -> set-password, exactly like a
 *      real admin-created employee would).
 *
 * Usage:
 *   node scripts/seedTestAccounts.js
 *
 * Safe to re-run: it skips accounts that already exist by mobile number.
 */
require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('../config/database');
const User = require('../models/User');
const Employee = require('../models/Employee');
const password = require('../utils/password');

const SUPER_ADMIN_MOBILE = '+911234500001';
const SUPER_ADMIN_PASSWORD = 'AdminPass123';

const EMPLOYEE_MOBILE = '+911234500002';
const EMPLOYEE_NAME = 'Test Employee';

async function seed() {
  await connectDB();

  let superAdmin = await User.findOne({ mobile: SUPER_ADMIN_MOBILE });
  if (!superAdmin) {
    superAdmin = await User.create({
      mobile: SUPER_ADMIN_MOBILE,
      passwordHash: await password.hash(SUPER_ADMIN_PASSWORD),
      role: 'super_admin',
      status: 'active',
    });
    console.log(`[Seed] Created super_admin ${SUPER_ADMIN_MOBILE} / password: ${SUPER_ADMIN_PASSWORD}`);
  } else {
    console.log(`[Seed] super_admin ${SUPER_ADMIN_MOBILE} already exists, skipping.`);
  }

  let employeeUser = await User.findOne({ mobile: EMPLOYEE_MOBILE });
  if (!employeeUser) {
    employeeUser = await User.create({
      mobile: EMPLOYEE_MOBILE,
      role: 'employee',
      status: 'pending_setup',
    });
    const employeeProfile = await Employee.create({
      user: employeeUser._id,
      fullName: EMPLOYEE_NAME,
      createdBy: superAdmin._id,
    });
    employeeUser.employee = employeeProfile._id;
    await employeeUser.save();
    console.log(`[Seed] Created pending employee ${EMPLOYEE_MOBILE} (use send-otp/verify-otp/set-password to activate).`);
  } else {
    console.log(`[Seed] employee ${EMPLOYEE_MOBILE} already exists, skipping.`);
  }

  await mongoose.connection.close();
  process.exit(0);
}

seed().catch((err) => {
  console.error('[Seed] Failed:', err);
  process.exit(1);
});
