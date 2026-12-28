const test = require('node:test');
const assert = require('node:assert/strict');
const {
  createOtp,
  hashOtp,
  normalizeEmail,
  validateRegistration,
  verifyOtp
} = require('../services/registrationService');

test('signup validation normalizes email and bounds password input', () => {
  const validation = validateRegistration({
    name: '  Interview Candidate  ',
    email: ' Candidate@Example.com ',
    password: 'valid-password'
  });

  assert.deepEqual(validation.value, {
    name: 'Interview Candidate',
    email: 'candidate@example.com',
    password: 'valid-password'
  });
  assert.match(validateRegistration({ name: 'A', email: 'a@example.com', password: 'short' }).error, /8 characters/);
  assert.match(validateRegistration({ name: 'A', email: 'bad-email', password: 'valid-password' }).error, /valid email/);
  assert.equal(validateRegistration({ name: 'A'.repeat(101), email: 'a@example.com', password: 'valid-password' }).error !== undefined, true);
});

test('OTP generation always returns six numeric digits including leading zeroes', () => {
  for (let index = 0; index < 100; index += 1) {
    assert.match(createOtp(), /^\d{6}$/);
  }
});

test('OTP storage uses a secret HMAC and verifies only the matching email and code', () => {
  const previousSecret = process.env.OTP_HASH_SECRET;
  process.env.OTP_HASH_SECRET = 'test-secret-for-registration';
  try {
    const email = normalizeEmail(' Candidate@Example.com ');
    const otp = '004291';
    const otpHash = hashOtp(email, otp);

    assert.match(otpHash, /^[a-f0-9]{64}$/);
    assert.notEqual(otpHash, otp);
    assert.equal(verifyOtp(email, otp, otpHash), true);
    assert.equal(verifyOtp(email, '004292', otpHash), false);
    assert.equal(verifyOtp('other@example.com', otp, otpHash), false);
    assert.equal(verifyOtp(email, '4291', otpHash), false);
  } finally {
    if (previousSecret === undefined) delete process.env.OTP_HASH_SECRET;
    else process.env.OTP_HASH_SECRET = previousSecret;
  }
});

test('OTP hashing fails closed without a configured secret', () => {
  const previousHashSecret = process.env.OTP_HASH_SECRET;
  const previousJwtSecret = process.env.JWT_SECRET;
  delete process.env.OTP_HASH_SECRET;
  delete process.env.JWT_SECRET;
  try {
    assert.throws(() => hashOtp('a@example.com', '123456'), /not configured/);
  } finally {
    if (previousHashSecret === undefined) delete process.env.OTP_HASH_SECRET;
    else process.env.OTP_HASH_SECRET = previousHashSecret;
    if (previousJwtSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousJwtSecret;
  }
});
