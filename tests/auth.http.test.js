require('dotenv').config();
process.env.NODE_ENV = 'test';
const assert = require('assert');
const { createFakeModel } = require('../test-support/fakeModel');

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
  require.cache[resolved] = { id: resolved, filename: resolved, loaded: true, exports: fakeExports };
}

stub('../models/User.js', fakeUser);
stub('../models/Session.js', fakeSession);
stub('../models/Otp.js', fakeOtp);
stub('../config/database.js', async function connectDBStub() {
  console.log('[Test] connectDB stubbed — skipping real MongoDB connection.');
});

const request = require('supertest');
const app = require('../server.js');
const password = require('../utils/password');

const MOBILE = '+919991112222';
const ADMIN_MOBILE = '+919993334444';

function extractCookie(res) {
  const raw = res.headers['set-cookie'];
  if (!raw) return null;
  const cookieLine = raw.find((c) => c.startsWith('wf_session='));
  return cookieLine ? cookieLine.split(';')[0] : null;
}

async function run() {
  // 0. Existing health check must still work (Phase 1 regression check)
  const health = await request(app).get('/api/health');
  assert.strictEqual(health.status, 200);
  assert.strictEqual(health.body.success, true);
  console.log('PASS: GET /api/health unaffected by Phase 2 changes (200, unchanged payload)');

  // 0b. Frontend page routes still resolve exactly (no 301 redirect regression)
  for (const route of ['/login', '/dashboard', '/admin/login', '/admin/dashboard']) {
    const res = await request(app).get(route).redirects(0);
    assert.strictEqual(res.status, 200, `${route} should return 200, not redirect`);
  }
  console.log('PASS: all 4 frontend page routes still return 200 directly (no static-redirect regression)');

  const notFound = await request(app).get('/api/does-not-exist');
  assert.strictEqual(notFound.status, 404);
  assert.strictEqual(notFound.body.success, false);
  console.log('PASS: unmatched routes still 404 with structured JSON');

  await fakeUser.create({ mobile: MOBILE, role: 'employee', status: 'pending_setup' });

  // 1. send-otp validation: bad mobile format rejected (400)
  const badMobile = await request(app).post('/api/auth/send-otp').send({ mobile: '123', purpose: 'signup' });
  assert.strictEqual(badMobile.status, 400);
  console.log('PASS: send-otp rejects invalid mobile format (400 via express-validator)');

  // 2. send-otp success -> devOtp present (NODE_ENV=test, not production)
  const sendOtp = await request(app).post('/api/auth/send-otp').send({ mobile: MOBILE, purpose: 'signup' });
  assert.strictEqual(sendOtp.status, 200);
  assert.ok(sendOtp.body.devOtp, 'devOtp should be present outside production');
  const otpCode = sendOtp.body.devOtp;
  console.log('PASS: send-otp returns 200 + devOtp (non-production dispatch)');

  // 3. verify-otp wrong code -> 400
  const wrongVerify = await request(app)
    .post('/api/auth/verify-otp')
    .send({ mobile: MOBILE, purpose: 'signup', otp: '000000' });
  assert.strictEqual(wrongVerify.status, 400);
  console.log('PASS: verify-otp rejects wrong code (400)');

  // 4. verify-otp correct code -> verifiedToken
  const verify = await request(app)
    .post('/api/auth/verify-otp')
    .send({ mobile: MOBILE, purpose: 'signup', otp: otpCode });
  assert.strictEqual(verify.status, 200);
  assert.ok(verify.body.verifiedToken);
  console.log('PASS: verify-otp succeeds with correct code, returns verifiedToken');

  // 5. set-password -> 200 + Set-Cookie httpOnly session
  const setPass = await request(app).post('/api/auth/set-password').send({
    mobile: MOBILE,
    verifiedToken: verify.body.verifiedToken,
    password: 'MyPass1234',
  });
  assert.strictEqual(setPass.status, 200);
  const cookie = extractCookie(setPass);
  assert.ok(cookie, 'Session cookie should be set after successful setup');
  const rawSetCookieHeader = setPass.headers['set-cookie'].find((c) => c.startsWith('wf_session='));
  assert.ok(rawSetCookieHeader.includes('HttpOnly'), 'Cookie must be HttpOnly');
  assert.ok(rawSetCookieHeader.includes('SameSite'), 'Cookie must set SameSite');
  assert.ok(!setPass.body.user.passwordHash, 'Response must never include passwordHash');
  console.log('PASS: set-password activates account, issues HttpOnly/SameSite session cookie, never leaks passwordHash');

  // 6. GET /api/auth/me with cookie -> 200 with user info
  const me = await request(app).get('/api/auth/me').set('Cookie', cookie);
  assert.strictEqual(me.status, 200);
  assert.strictEqual(me.body.user.mobile, MOBILE);
  console.log('PASS: GET /api/auth/me returns authenticated user when valid session cookie is sent');

  // 6b. GET /api/auth/me without cookie -> 401
  const meNoAuth = await request(app).get('/api/auth/me');
  assert.strictEqual(meNoAuth.status, 401);
  console.log('PASS: GET /api/auth/me returns 401 without a session cookie');

  // 7. logout -> 200, cookie cleared, session subsequently invalid
  const logout = await request(app).post('/api/auth/logout').set('Cookie', cookie);
  assert.strictEqual(logout.status, 200);
  const meAfterLogout = await request(app).get('/api/auth/me').set('Cookie', cookie);
  assert.strictEqual(meAfterLogout.status, 401);
  console.log('PASS: logout revokes session; /me with the same cookie now returns 401');

  // 8. normal login (mobile+password, no OTP) -> 200 + cookie
  const login = await request(app)
    .post('/api/auth/login')
    .send({ mobile: MOBILE, password: 'MyPass1234', portal: 'employee' });
  assert.strictEqual(login.status, 200);
  const loginCookie = extractCookie(login);
  assert.ok(loginCookie, 'Login should issue a fresh session cookie');
  console.log('PASS: normal login (mobile+password) succeeds without requiring OTP, sets cookie');

  // 9. wrong password -> 401 generic message
  const wrongLogin = await request(app)
    .post('/api/auth/login')
    .send({ mobile: MOBILE, password: 'WrongPass', portal: 'employee' });
  assert.strictEqual(wrongLogin.status, 401);
  console.log('PASS: login with wrong password returns 401');

  // 10. role/portal separation via HTTP: seed an admin, try logging into employee portal
  await fakeUser.create({
    mobile: ADMIN_MOBILE,
    role: 'admin',
    status: 'active',
    passwordHash: await password.hash('AdminPass123'),
  });
  const adminOnEmployeePortal = await request(app)
    .post('/api/auth/login')
    .send({ mobile: ADMIN_MOBILE, password: 'AdminPass123', portal: 'employee' });
  assert.strictEqual(adminOnEmployeePortal.status, 403);
  console.log('PASS: admin account blocked (403) from logging in via employee portal over HTTP');

  const adminOnAdminPortal = await request(app)
    .post('/api/auth/login')
    .send({ mobile: ADMIN_MOBILE, password: 'AdminPass123', portal: 'admin' });
  assert.strictEqual(adminOnAdminPortal.status, 200);
  console.log('PASS: admin account logs in successfully (200) via admin portal over HTTP');

  // 11. rate limiting on send-otp: hammer it past the limit (5 per 15 min)
  let sawRateLimit = false;
  for (let i = 0; i < 7; i++) {
    const res = await request(app)
      .post('/api/auth/send-otp')
      .send({ mobile: `+9199912345${i}0`, purpose: 'signup' });
    if (res.status === 429) sawRateLimit = true;
  }
  assert.ok(sawRateLimit, 'send-otp should eventually rate-limit repeated requests from the same client');
  console.log('PASS: send-otp rate limiting triggers (429) under repeated requests');

  console.log('\nALL HTTP-LEVEL TESTS PASSED (real Express app, in-memory models, no live DB)');
}

run()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('HTTP TEST FAILED:', err);
    process.exit(1);
  });
