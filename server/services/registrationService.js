const crypto = require('crypto');

const normalizeEmail = (value) => String(value || '').trim().toLowerCase();

const validateRegistration = ({ name, email, password }) => {
  const normalizedName = typeof name === 'string' ? name.trim() : '';
  const normalizedEmail = normalizeEmail(email);
  const passwordValue = typeof password === 'string' ? password : '';

  if (!normalizedName || normalizedName.length > 100) {
    return { error: 'Name must be between 1 and 100 characters.' };
  }
  if (/[\u0000-\u001f\u007f]/.test(normalizedName)) {
    return { error: 'Name contains an invalid character.' };
  }
  if (
    normalizedEmail.length > 255
    || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)
  ) {
    return { error: 'Enter a valid email address.' };
  }
  if (Array.from(passwordValue).length < 8 || Buffer.byteLength(passwordValue, 'utf8') > 72) {
    return { error: 'Password must be at least 8 characters and no more than 72 bytes.' };
  }

  return {
    value: { name: normalizedName, email: normalizedEmail, password: passwordValue }
  };
};

const createOtp = () => crypto.randomInt(0, 1000000).toString().padStart(6, '0');

const hashOtp = (email, otp) => {
  const secret = process.env.OTP_HASH_SECRET || process.env.JWT_SECRET;
  if (!secret) throw new Error('OTP hashing secret is not configured.');
  return crypto.createHmac('sha256', secret).update(`${email}:${otp}`).digest('hex');
};

const verifyOtp = (email, otp, storedHash) => {
  if (!/^\d{6}$/.test(String(otp || '')) || !/^[a-f0-9]{64}$/i.test(String(storedHash || ''))) {
    return false;
  }

  const actual = Buffer.from(hashOtp(email, otp), 'hex');
  const expected = Buffer.from(storedHash, 'hex');
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
};

module.exports = {
  createOtp,
  hashOtp,
  normalizeEmail,
  validateRegistration,
  verifyOtp
};
