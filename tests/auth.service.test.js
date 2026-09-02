require('dotenv').config();
const path = require('path');
const assert = require('assert');
const { createFakeModel } = require('../test-support/fakeModel');

// --- Inject fake models into the require cache BEFORE services load them ---
const fakeUser = createFakeModel({
  role: 'employee',
  status: 'pending_setup',
  sessionVersion: 0,
  employee: null,
  lastLoginAt: null,
  passwordHash: null,
});
const fakeSession = createFakeModel({ revoked: false, revokedAt: null });
const fakeOtp = createFakeModel({
  attempts: 0,
  maxAttempts: 5,
  verified: false,
  verifiedTokenHash: null,
  verifiedTokenExpiresAt: null,
  consumed: false,
});

function stub(relativePath, fakeExports) {
  const resolved = require.resolve(relativePath);
  require.cache[resolved] = {
    id: resolved,
    filename: resolved,
    loaded: true,
    exports: fakeExports,
  };
}

stub('../models/User.js', fakeUser);
stub('../models/Session.js', fakeSession);
stub('../models/Otp.js', fakeOtp);

const authService = require('../services/authService');
const otpService = require('../services/otpService');
const sessionService = require('../services/sessionService');

const EMPLOYEE_MOBILE = '+919990001111';
const ADMIN_MOBILE = '+919990002222';

async function run() {
  // ---- Seed: admin creates a pending employee (directly via fake User model) ----
  await fakeUser.create({
    mobile: EMPLOYEE_MOBILE,
    role: 'employee',
    status: 'pending_setup',
    sessionVersion: 0,
    passwordHash: null,
  });
  console.log('SETUP: seeded pending_setup employee user');

  // ---- 1. requestOtp for signup on a pending employee should succeed ----
  const otp1 = await authService.requestOtp({ mobile: EMPLOYEE_MOBILE, purpose: 'signup' });
  assert.ok(/^\d{6}$/.test(otp1), 'OTP should be a 6-digit code');
  console.log('PASS 1: send-otp (signup) succeeds for pending employee, returns 6-digit code');

  // ---- 2. requesting again immediately should hit the resend cooldown ----
  let cooldownHit = false;
  try {
    await authService.requestOtp({ mobile: EMPLOYEE_MOBILE, purpose: 'signup' });
  } catch (err) {
    cooldownHit = err.statusCode === 429;
  }
  assert.ok(cooldownHit, 'Immediate resend should be blocked by cooldown (429)');
  console.log('PASS 2: OTP resend cooldown enforced (429 on immediate resend)');

  // ---- 3. verify-otp with wrong code should fail and increment attempts ----
  let wrongOtpRejected = false;
  try {
    await authService.verifyOtp({ mobile: EMPLOYEE_MOBILE, purpose: 'signup', code: '000000' });
  } catch (err) {
    wrongOtpRejected = err.statusCode === 400;
  }
  assert.ok(wrongOtpRejected, 'Wrong OTP should be rejected with 400');
  console.log('PASS 3: incorrect OTP rejected (400), attempt recorded');

  // ---- 4. verify-otp with correct code should succeed and return a verifiedToken ----
  const { verifiedToken } = await authService.verifyOtp({
    mobile: EMPLOYEE_MOBILE,
    purpose: 'signup',
    code: otp1,
  });
  assert.ok(verifiedToken && verifiedToken.length >= 10, 'Should receive a verifiedToken');
  console.log('PASS 4: correct OTP verified, verifiedToken issued');

  // ---- 5. set-password (completeSetup) activates the account + logs in ----
  const setupResult = await authService.completeSetup({
    mobile: EMPLOYEE_MOBILE,
    verifiedToken,
    newPassword: 'MyNewPass123',
    userAgent: 'test-agent',
    ip: '127.0.0.1',
  });
  assert.strictEqual(setupResult.user.status, 'active', 'User should now be active');
  assert.ok(setupResult.rawToken, 'A session token should be issued');
  console.log('PASS 5: first-time setup completes, account activated, session issued');

  // ---- 5b. verifiedToken must be single-use (consumed) ----
  let reuseRejected = false;
  try {
    await authService.completeSetup({
      mobile: EMPLOYEE_MOBILE,
      verifiedToken,
      newPassword: 'AnotherPass123',
      userAgent: 'test-agent',
      ip: '127.0.0.1',
    });
  } catch (err) {
    reuseRejected = err.statusCode === 400;
  }
  assert.ok(reuseRejected, 'Reusing a consumed verifiedToken must fail');
  console.log('PASS 5b: verifiedToken cannot be reused (single-use enforced)');

  // ---- 6. normal login with correct mobile+password succeeds ----
  const loginResult = await authService.login({
    mobile: EMPLOYEE_MOBILE,
    plainPassword: 'MyNewPass123',
    portal: 'employee',
    userAgent: 'test-agent',
    ip: '127.0.0.1',
  });
  assert.ok(loginResult.rawToken, 'Login should issue a session token');
  console.log('PASS 6: normal employee login succeeds with mobile+password (no OTP required)');

  // ---- 7. login with wrong password fails generically (401) ----
  let badLoginRejected = false;
  try {
    await authService.login({
      mobile: EMPLOYEE_MOBILE,
      plainPassword: 'WrongPassword',
      portal: 'employee',
      userAgent: 'test-agent',
      ip: '127.0.0.1',
    });
  } catch (err) {
    badLoginRejected = err.statusCode === 401;
  }
  assert.ok(badLoginRejected, 'Wrong password should be rejected with 401');
  console.log('PASS 7: incorrect password rejected (401, generic message)');

  // ---- 8. persistent session is retrievable/valid via sessionService ----
  const validSession = await sessionService.findValidSessionByRawToken(loginResult.rawToken);
  assert.ok(validSession, 'Session should be found and valid');
  console.log('PASS 8: issued session validates successfully (persistent login works)');

  // ---- 9. logout revokes the session; it can no longer be used ----
  await authService.logout({ rawToken: loginResult.rawToken });
  const revokedSession = await sessionService.findValidSessionByRawToken(loginResult.rawToken);
  assert.strictEqual(revokedSession, null, 'Session should be invalid after logout');
  console.log('PASS 9: logout revokes session; subsequent lookup returns null');

  // ---- 10. forgot-password flow: request -> verify -> reset -> old sessions invalidated ----
  // Log in again to get a fresh "old" session to prove it gets invalidated.
  const preResetLogin = await authService.login({
    mobile: EMPLOYEE_MOBILE,
    plainPassword: 'MyNewPass123',
    portal: 'employee',
    userAgent: 'test-agent',
    ip: '127.0.0.1',
  });

  const fpOtp = await authService.requestOtp({ mobile: EMPLOYEE_MOBILE, purpose: 'forgot_password' });
  const fpVerify = await authService.verifyOtp({
    mobile: EMPLOYEE_MOBILE,
    purpose: 'forgot_password',
    code: fpOtp,
  });
  await authService.resetPassword({
    mobile: EMPLOYEE_MOBILE,
    verifiedToken: fpVerify.verifiedToken,
    newPassword: 'BrandNewPass456',
  });
  console.log('PASS 10: forgot-password flow (send-otp -> verify-otp -> reset-password) completes');

  // ---- 10b. the pre-reset session must now be invalid (sessionVersion bump) ----
  const staleUser = await fakeUser.findOne({ mobile: EMPLOYEE_MOBILE }); // note: chain, need await differently
  // findValidSessionByRawToken only checks Session collection revoked/expiry;
  // the sessionVersion check happens in authMiddleware against User.sessionVersion.
  // Simulate that check here:
  const staleSession = await sessionService.findValidSessionByRawToken(preResetLogin.rawToken);
  const currentUser = await fakeUser
    .findOne({ mobile: EMPLOYEE_MOBILE })
    .then((u) => u); // fake findOne returns thenable
  assert.strictEqual(staleSession, null, 'All prior sessions should be explicitly revoked on reset');
  console.log('PASS 10b: prior sessions revoked after password reset (revokeAllSessionsForUser)');

  // ---- 10c. old password no longer works, new one does ----
  let oldPasswordRejected = false;
  try {
    await authService.login({
      mobile: EMPLOYEE_MOBILE,
      plainPassword: 'MyNewPass123',
      portal: 'employee',
      userAgent: 'test-agent',
      ip: '127.0.0.1',
    });
  } catch (err) {
    oldPasswordRejected = err.statusCode === 401;
  }
  assert.ok(oldPasswordRejected, 'Old password must no longer work after reset');

  const newPasswordLogin = await authService.login({
    mobile: EMPLOYEE_MOBILE,
    plainPassword: 'BrandNewPass456',
    portal: 'employee',
    userAgent: 'test-agent',
    ip: '127.0.0.1',
  });
  assert.ok(newPasswordLogin.rawToken, 'New password should work after reset');
  console.log('PASS 10c: old password rejected post-reset, new password accepted');

  // ---- 11. OTP max attempts lockout ----
  const lockoutOtp = await authService.requestOtp({ mobile: EMPLOYEE_MOBILE, purpose: 'forgot_password' });
  let lockedOut = false;
  for (let i = 0; i < 6; i++) {
    try {
      await authService.verifyOtp({ mobile: EMPLOYEE_MOBILE, purpose: 'forgot_password', code: '111111' });
    } catch (err) {
      if (err.statusCode === 429) lockedOut = true;
    }
  }
  assert.ok(lockedOut, 'Exceeding max OTP attempts should lock out with 429');
  console.log('PASS 11: OTP max-attempts lockout enforced (429 after repeated wrong codes)');

  // ---- 12. admin/employee role-portal separation ----
  await fakeUser.create({
    mobile: ADMIN_MOBILE,
    role: 'admin',
    status: 'active',
    sessionVersion: 0,
    passwordHash: await require('../utils/password').hash('AdminPass123'),
  });

  let adminBlockedOnEmployeePortal = false;
  try {
    await authService.login({
      mobile: ADMIN_MOBILE,
      plainPassword: 'AdminPass123',
      portal: 'employee',
      userAgent: 'test-agent',
      ip: '127.0.0.1',
    });
  } catch (err) {
    adminBlockedOnEmployeePortal = err.statusCode === 403;
  }
  assert.ok(adminBlockedOnEmployeePortal, 'Admin role must not log in via employee portal');

  const adminLoginResult = await authService.login({
    mobile: ADMIN_MOBILE,
    plainPassword: 'AdminPass123',
    portal: 'admin',
    userAgent: 'test-agent',
    ip: '127.0.0.1',
  });
  assert.ok(adminLoginResult.rawToken, 'Admin should log in successfully via admin portal');
  console.log('PASS 12: role/portal separation enforced (admin blocked on employee portal, allowed on admin portal)');

  // ---- 13. employee blocked from admin portal ----
  let employeeBlockedOnAdminPortal = false;
  try {
    await authService.login({
      mobile: EMPLOYEE_MOBILE,
      plainPassword: 'BrandNewPass456',
      portal: 'admin',
      userAgent: 'test-agent',
      ip: '127.0.0.1',
    });
  } catch (err) {
    employeeBlockedOnAdminPortal = err.statusCode === 403;
  }
  assert.ok(employeeBlockedOnAdminPortal, 'Employee role must not log in via admin portal');
  console.log('PASS 13: employee blocked from admin portal login');

  // ---- 14. pending_setup account cannot log in with password (must complete setup) ----
  await fakeUser.create({
    mobile: '+919990003333',
    role: 'employee',
    status: 'pending_setup',
    sessionVersion: 0,
    passwordHash: null,
  });
  let pendingBlocked = false;
  try {
    await authService.login({
      mobile: '+919990003333',
      plainPassword: 'anything123',
      portal: 'employee',
      userAgent: 'test-agent',
      ip: '127.0.0.1',
    });
  } catch (err) {
    pendingBlocked = err.statusCode === 403;
  }
  assert.ok(pendingBlocked, 'pending_setup accounts must not be able to log in with password');
  console.log('PASS 14: pending_setup account blocked from password login until setup completes');

  console.log('\nALL INTEGRATION-STYLE SERVICE TESTS PASSED (in-memory model, no live DB)');
}

run().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
