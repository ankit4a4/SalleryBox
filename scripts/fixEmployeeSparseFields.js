/**
 * ONE-TIME MIGRATION — run this once after deploying the employeeCode/email
 * sparse-index fix.
 *
 * Bug: Employee.employeeCode and Employee.email used to have `default: null`
 * alongside a `sparse: true` unique index. Mongo's sparse index only skips
 * documents where the field is *missing* — not ones storing an explicit
 * null. So every employee created without a code/email got the field
 * explicitly set to null, and the second such employee collided on the
 * unique index with a false "employee already exists" error.
 *
 * The model/service code no longer stores explicit nulls for these fields
 * going forward, but any employees created *before* this fix still have
 * employeeCode: null / email: null sitting in the database, which would
 * keep blocking new no-code/no-email employees. This script removes those
 * stale null values (using $unset) so existing data matches the new
 * "missing means missing" convention. It does NOT touch employees that
 * have a real employeeCode/email.
 *
 * Usage:
 *   node scripts/fixEmployeeSparseFields.js
 *
 * Safe to re-run — it's a no-op once there's nothing left to unset.
 */
require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('../config/database');
const Employee = require('../models/Employee');

async function run() {
  await connectDB();

  const codeResult = await Employee.updateMany(
    { employeeCode: null },
    { $unset: { employeeCode: '' } }
  );
  const emailResult = await Employee.updateMany(
    { email: null },
    { $unset: { email: '' } }
  );

  console.log(`[Fix] Unset employeeCode on ${codeResult.modifiedCount} employee(s).`);
  console.log(`[Fix] Unset email on ${emailResult.modifiedCount} employee(s).`);

  await mongoose.connection.close();
  process.exit(0);
}

run().catch((err) => {
  console.error('[Fix] Failed:', err);
  process.exit(1);
});
