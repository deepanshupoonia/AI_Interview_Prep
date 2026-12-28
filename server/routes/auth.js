const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { rateLimit } = require('express-rate-limit');
const pool = require('../db');
const authMiddleware = require('../middleware/authMiddleware');
const { isEmailDeliveryConfigured, sendRegistrationOtp } = require('../services/emailService');
const {
  createOtp,
  hashOtp,
  normalizeEmail,
  validateRegistration,
  verifyOtp
} = require('../services/registrationService');

const router = express.Router();
const isEmailValid = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());

const signupLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many signup attempts. Try again in 15 minutes.' }
});
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many login attempts. Try again in 15 minutes.' }
});
const verifyOtpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many verification requests. Try again in 15 minutes.' }
});
const resendOtpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many resend requests. Try again later.' }
});

const toIsoString = (value) => new Date(value).toISOString();

// @route   POST /api/auth/register
router.post('/register', signupLimiter, async (req, res) => {
  const validation = validateRegistration(req.body || {});
  if (validation.error) return res.status(400).json({ message: validation.error });
  const { name, email, password } = validation.value;

  let otp;
  let otpHash;
  let resendAvailableAt;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      "DELETE FROM pending_registrations WHERE otp_expires_at < NOW() - INTERVAL '1 day'"
    );
    const userCheck = await client.query('SELECT id FROM users WHERE LOWER(email) = $1 LIMIT 1', [email]);
    if (userCheck.rows.length > 0) {
      await client.query('ROLLBACK');
      return res.status(409).json({ message: 'Email is already registered.' });
    }
    if (!isEmailDeliveryConfigured()) {
      await client.query('ROLLBACK');
      return res.status(503).json({ message: 'Email verification is not configured. Please try again later.' });
    }

    const pendingResult = await client.query(
      `SELECT otp_expires_at, resend_available_at, otp_expires_at > NOW() AS is_active
       FROM pending_registrations
       WHERE email = $1
       FOR UPDATE`,
      [email]
    );
    const pending = pendingResult.rows[0];
    if (pending?.is_active) {
      await client.query('COMMIT');
      return res.status(409).json({
        message: 'Email verification is already in progress. Enter the code or request a new one.',
        pending: true,
        resendAvailableAt: toIsoString(pending.resend_available_at)
      });
    }

    if (pending) {
      await client.query('DELETE FROM pending_registrations WHERE email = $1', [email]);
    }

    const passwordHash = await bcrypt.hash(password, 10);
    otp = createOtp();
    otpHash = hashOtp(email, otp);
    const otpExpiresAt = new Date(Date.now() + 5 * 60 * 1000);
    resendAvailableAt = new Date(Date.now() + 45 * 1000);

    const inserted = await client.query(
      `INSERT INTO pending_registrations
        (name, email, password_hash, otp_hash, otp_expires_at, resend_available_at, attempts)
       VALUES ($1, $2, $3, $4, $5, $6, 0)
       ON CONFLICT (email) DO NOTHING
       RETURNING email`,
      [name, email, passwordHash, otpHash, otpExpiresAt, resendAvailableAt]
    );
    if (!inserted.rows[0]) {
      const current = await client.query(
        'SELECT resend_available_at FROM pending_registrations WHERE email = $1',
        [email]
      );
      await client.query('COMMIT');
      return res.status(409).json({
        message: 'Email verification is already in progress. Enter the code or request a new one.',
        pending: true,
        resendAvailableAt: current.rows[0] ? toIsoString(current.rows[0].resend_available_at) : null
      });
    }
    await client.query('COMMIT');
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      console.error(`Unable to roll back signup transaction: ${rollbackError.message}`);
    }
    console.error(`Unable to start email verification: ${err.message}`);
    return res.status(500).json({ message: 'Unable to start email verification. Please try again.' });
  } finally {
    client.release();
  }

  try {
    await sendRegistrationOtp({ email, name, otp });
  } catch (err) {
    try {
      await pool.query(
        'DELETE FROM pending_registrations WHERE email = $1 AND otp_hash = $2',
        [email, otpHash]
      );
    } catch (cleanupError) {
      console.error(`Unable to clean up unsent registration code: ${cleanupError.message}`);
    }
    console.error(`Unable to send registration verification email: ${err.message}`);
    return res.status(502).json({ message: 'Unable to send the verification email. Check the address and try again.' });
  }

  return res.status(200).json({
    message: 'Verification code sent. It expires in 5 minutes.',
    email,
    resendAvailableAt: resendAvailableAt.toISOString()
  });
});

router.post('/register/resend', resendOtpLimiter, async (req, res) => {
  const email = normalizeEmail(req.body?.email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 255) {
    return res.status(400).json({ message: 'Enter a valid email address.' });
  }
  if (!isEmailDeliveryConfigured()) return res.status(503).json({ message: 'Email verification is not configured. Please try again later.' });

  const client = await pool.connect();
  let challenge;
  let otp;
  let otpHash;
  let resendAvailableAt;
  try {
    await client.query('BEGIN');
    const result = await client.query(
      `SELECT name, resend_available_at, resend_available_at > NOW() AS is_cooling_down
       FROM pending_registrations
       WHERE email = $1
       FOR UPDATE`,
      [email]
    );
    challenge = result.rows[0];
    if (!challenge) {
      await client.query('ROLLBACK');
      return res.status(404).json({ message: 'No pending signup was found. Please start signup again.' });
    }

    const cooldown = new Date(challenge.resend_available_at);
    if (challenge.is_cooling_down) {
      await client.query('ROLLBACK');
      return res.status(429).json({
        message: 'Please wait before requesting another code.',
        resendAvailableAt: cooldown.toISOString()
      });
    }

    otp = createOtp();
    otpHash = hashOtp(email, otp);
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000);
    resendAvailableAt = new Date(Date.now() + 45 * 1000);
    await client.query(
      `UPDATE pending_registrations
       SET otp_hash = $1, otp_expires_at = $2, resend_available_at = $3, attempts = 0, updated_at = NOW()
       WHERE email = $4`,
      [otpHash, expiresAt, resendAvailableAt, email]
    );
    await client.query('COMMIT');
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      console.error(`Unable to roll back resend transaction: ${rollbackError.message}`);
    }
    console.error(`Unable to prepare a new registration code: ${err.message}`);
    return res.status(500).json({ message: 'Unable to resend the verification code. Please try again.' });
  } finally {
    client.release();
  }

  try {
    await sendRegistrationOtp({ email, name: challenge.name, otp });
  } catch (err) {
    try {
      await pool.query(
        `UPDATE pending_registrations
         SET otp_expires_at = NOW(), resend_available_at = NOW() + INTERVAL '30 seconds'
         WHERE email = $1 AND otp_hash = $2`,
        [email, otpHash]
      );
    } catch (cleanupError) {
      console.error(`Unable to invalidate unsent replacement code: ${cleanupError.message}`);
    }
    console.error(`Unable to resend registration verification email: ${err.message}`);
    return res.status(502).json({ message: 'Unable to send the new code. Please try again in 30 seconds.' });
  }

  return res.json({
    message: 'A new verification code was sent. The previous code is no longer valid.',
    resendAvailableAt: resendAvailableAt.toISOString()
  });
});

router.post('/register/verify', verifyOtpLimiter, async (req, res) => {
  const email = normalizeEmail(req.body?.email);
  const otp = typeof req.body?.otp === 'string' ? req.body.otp.trim() : '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 255) {
    return res.status(400).json({ message: 'Enter a valid email address.' });
  }
  if (!/^\d{6}$/.test(otp)) {
    return res.status(400).json({ message: 'Enter the 6-digit verification code.' });
  }

  const client = await pool.connect();
  let resultData;
  try {
    await client.query('BEGIN');
    const result = await client.query(
      `SELECT name, email, password_hash, otp_hash, otp_expires_at,
              otp_expires_at <= NOW() AS is_expired, attempts
       FROM pending_registrations
       WHERE email = $1
       FOR UPDATE`,
      [email]
    );
    const challenge = result.rows[0];
    if (!challenge) {
      await client.query('ROLLBACK');
      return res.status(404).json({ message: 'No pending signup was found. Please start signup again.' });
    }
    if (Number(challenge.attempts) >= 5) {
      await client.query('COMMIT');
      return res.status(429).json({ message: 'Too many incorrect codes. Request a new code to continue.' });
    }
    if (challenge.is_expired) {
      await client.query('COMMIT');
      return res.status(410).json({ message: 'This verification code has expired. Request a new code.' });
    }
    if (!verifyOtp(email, otp, challenge.otp_hash)) {
      const attempts = Number(challenge.attempts) + 1;
      await client.query(
        'UPDATE pending_registrations SET attempts = $1, updated_at = NOW() WHERE email = $2',
        [attempts, email]
      );
      await client.query('COMMIT');
      return res.status(attempts >= 5 ? 429 : 400).json({
        message: attempts >= 5
          ? 'Too many incorrect codes. Request a new code to continue.'
          : `Incorrect verification code. ${5 - attempts} attempt${5 - attempts === 1 ? '' : 's'} remaining.`
      });
    }

    const inserted = await client.query(
      `INSERT INTO users (name, email, password_hash, role, status)
       VALUES ($1, $2, $3, 'student', 'active')
       ON CONFLICT DO NOTHING
       RETURNING id, name, email, role, status, created_at`,
      [challenge.name, challenge.email, challenge.password_hash]
    );
    if (!inserted.rows[0]) {
      await client.query('DELETE FROM pending_registrations WHERE email = $1', [email]);
      await client.query('COMMIT');
      return res.status(409).json({ message: 'Email is already registered.' });
    }

    const user = inserted.rows[0];
    const token = jwt.sign({ id: user.id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '7d' });
    await client.query('DELETE FROM pending_registrations WHERE email = $1', [email]);
    await client.query('COMMIT');
    resultData = { token, profile: user };
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      console.error(`Unable to roll back verification transaction: ${rollbackError.message}`);
    }
    console.error(`Unable to verify signup code: ${err.message}`);
    return res.status(500).json({ message: 'Unable to verify the code. Please try again.' });
  } finally {
    client.release();
  }

  return res.status(201).json(resultData);
});

// @route   POST /api/auth/login
router.post('/login', loginLimiter, async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ message: 'Please provide email and password.' });
  }
  const normalizedEmail = normalizeEmail(email);

  try {
    const userResult = await pool.query('SELECT * FROM users WHERE LOWER(email) = $1', [normalizedEmail]);
    if (userResult.rows.length === 0) {
      return res.status(401).json({ message: 'Invalid credentials.' });
    }

    const user = userResult.rows[0];
    if (user.status !== 'active') {
      return res.status(403).json({ message: 'Account is inactive.' });
    }
    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid credentials.' });
    }

    const token = jwt.sign({ id: user.id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '7d' });
    const profile = { id: user.id, name: user.name, email: user.email, role: user.role, created_at: user.created_at };

    res.json({ token, profile });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: 'Server error. Check that PostgreSQL is running and the database tables are created.' });
  }
});

// @route   GET /api/auth/profile
router.get('/profile', authMiddleware, async (req, res) => {
  try {
    const userResult = await pool.query('SELECT id, name, email, role, status, created_at FROM users WHERE id = $1', [req.user.id]);
    if (userResult.rows.length === 0) return res.status(404).json({ message: 'User not found.' });
    const user = userResult.rows[0];

    const statsResult = await pool.query(`
      SELECT 
        COUNT(id) AS total_interviews,
        AVG(score) AS overall_avg_score
      FROM interviews
      WHERE user_id = $1
    `, [req.user.id]);
    
    const categoryStats = await pool.query(`
      SELECT type, AVG(score) as avg_score
      FROM interviews
      WHERE user_id = $1
      GROUP BY type
      ORDER BY avg_score DESC NULLS LAST
      LIMIT 1
    `, [req.user.id]);

    const total_interviews = parseInt(statsResult.rows[0].total_interviews) || 0;
    const overall_avg_score = parseFloat(statsResult.rows[0].overall_avg_score) || 0;
    const highest_category = categoryStats.rows.length > 0 ? categoryStats.rows[0].type : null;

    res.json({
      role: user.role,
      name: user.name,
      email: user.email,
      created_at: user.created_at,
      stats: {
        total_interviews,
        overall_avg_score: overall_avg_score.toFixed(2),
        highest_score_category: highest_category
      }
    });

  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: 'Server error. Check that PostgreSQL is running and the database tables are created.' });
  }
});

// @route   PUT /api/auth/profile
router.put('/profile', authMiddleware, async (req, res) => {
  const { name, email, currentPassword, newPassword } = req.body;
  if (!name && !email && !newPassword) {
    return res.status(400).json({ message: 'Provide a name, email, or new password to update.' });
  }

  if (email && (!isEmailValid(email) || email.trim().length > 255)) {
    return res.status(400).json({ message: 'Invalid email format.' });
  }

  if (newPassword && newPassword.length < 6) {
    return res.status(400).json({ message: 'New password must be at least 6 characters.' });
  }

  try {
    const userResult = await pool.query('SELECT * FROM users WHERE id = $1', [req.user.id]);
    if (userResult.rows.length === 0) return res.status(404).json({ message: 'User not found' });

    const user = userResult.rows[0];
    if (user.status !== 'active') {
      return res.status(403).json({ message: 'Account is inactive.' });
    }
    const normalizedEmail = email ? normalizeEmail(email) : user.email;
    const sensitiveChange = (email && normalizedEmail !== normalizeEmail(user.email)) || Boolean(newPassword);

    if (sensitiveChange) {
      if (!currentPassword) {
        return res.status(400).json({ message: 'Current password is required to change email or password.' });
      }

      const isMatch = await bcrypt.compare(currentPassword, user.password_hash);
      if (!isMatch) return res.status(401).json({ message: 'Current password is incorrect.' });
    }

    if (email && normalizedEmail !== normalizeEmail(user.email)) {
      const emailCheck = await pool.query('SELECT id FROM users WHERE LOWER(email) = $1 AND id <> $2', [normalizedEmail, req.user.id]);
      if (emailCheck.rows.length > 0) {
        return res.status(409).json({ message: 'Email already exists.' });
      }
    }

    const nextName = name || user.name;
    const nextEmail = normalizedEmail;
    const nextPasswordHash = newPassword ? await bcrypt.hash(newPassword, 10) : user.password_hash;

    const result = await pool.query(
      'UPDATE users SET name = $1, email = $2, password_hash = $3 WHERE id = $4 RETURNING id, name, email, role, created_at',
      [nextName, nextEmail, nextPasswordHash, req.user.id]
    );

    res.json(result.rows[0]);
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: 'Server error. Check that PostgreSQL is running and the database tables are created.' });
  }
});

module.exports = router;
