require('dotenv').config();
const assert = require('assert');
const bcryptUtil = require('../utils/password');
const { generateNumericOtp, generateOpaqueToken, sha256 } = require('../utils/crypto');
const AppError = require('../utils/AppError');

(async () => {
  // 1. OTP generation: correct length, numeric, sufficiently random
  const codes = new Set();
  for (let i = 0; i < 200; i++) {
    const code = generateNumericOtp(6);
    assert.strictEqual(code.length, 6, 'OTP must be 6 digits');
    assert.ok(/^\d{6}$/.test(code), 'OTP must be numeric');
    codes.add(code);
  }
  assert.ok(codes.size > 150, `Expected high uniqueness in 200 samples, got ${codes.size}`);
  console.log('PASS: generateNumericOtp produces valid, sufficiently unique 6-digit codes');

  // 2. Opaque token generation: hex, correct length, unique
  const t1 = generateOpaqueToken(32);
  const t2 = generateOpaqueToken(32);
  assert.strictEqual(t1.length, 64, 'Expected 64 hex chars for 32 bytes');
  assert.notStrictEqual(t1, t2, 'Tokens must be unique');
  console.log('PASS: generateOpaqueToken produces unique high-entropy tokens');

  // 3. sha256 determinism
  assert.strictEqual(sha256('abc'), sha256('abc'), 'sha256 must be deterministic');
  assert.notStrictEqual(sha256('abc'), sha256('abd'), 'sha256 must differ for different input');
  console.log('PASS: sha256 hashing deterministic + collision-resistant on distinct inputs');

  // 4. bcrypt hash/compare round trip
  const plain = 'MySecurePass123';
  const hash = await bcryptUtil.hash(plain);
  assert.ok(hash.startsWith('$2'), 'bcrypt hash format expected');
  assert.notStrictEqual(hash, plain, 'hash must not equal plaintext');
  const matchOk = await bcryptUtil.compare(plain, hash);
  const matchBad = await bcryptUtil.compare('WrongPass', hash);
  assert.strictEqual(matchOk, true, 'correct password must match');
  assert.strictEqual(matchBad, false, 'incorrect password must not match');
  console.log('PASS: bcrypt hash/compare round-trips correctly for passwords');

  // 5. bcrypt against OTP-length secrets (6 digit) - simulate OTP hashing
  const otp = generateNumericOtp(6);
  const otpHash = await bcryptUtil.hash(otp);
  assert.strictEqual(await bcryptUtil.compare(otp, otpHash), true);
  assert.strictEqual(await bcryptUtil.compare('000000', otpHash), otp === '000000');
  console.log('PASS: bcrypt hash/compare round-trips correctly for OTP codes');

  // 6. AppError carries statusCode correctly
  const err = new AppError('Test message', 404);
  assert.strictEqual(err.statusCode, 404);
  assert.strictEqual(err.message, 'Test message');
  assert.ok(err instanceof Error);
  console.log('PASS: AppError carries statusCode and message correctly');

  // 7. Salt rounds pulled from env correctly (BCRYPT_SALT_ROUNDS=12 in .env)
  assert.ok(hash.startsWith('$2b$12$') || hash.startsWith('$2a$12$'), `Expected 12 salt rounds in hash, got: ${hash.slice(0,7)}`);
  console.log('PASS: BCRYPT_SALT_ROUNDS env var correctly applied (12 rounds)');

  console.log('\nALL UNIT TESTS PASSED');
})().catch((e) => {
  console.error('TEST FAILED:', e.message);
  process.exit(1);
});
