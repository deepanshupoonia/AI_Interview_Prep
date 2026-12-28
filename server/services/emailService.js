const nodemailer = require('nodemailer');

let transporter;

const getSmtpConfig = () => {
  const host = String(process.env.SMTP_HOST || '').trim();
  const port = Number(process.env.SMTP_PORT || 587);
  const user = String(process.env.SMTP_USER || '').trim();
  const pass = process.env.SMTP_PASS || '';
  const from = String(process.env.SMTP_FROM || user).trim();
  const secure = String(process.env.SMTP_SECURE || '').toLowerCase() === 'true' || port === 465;

  if (!host || !Number.isInteger(port) || port < 1 || port > 65535 || !user || !pass || !from) {
    return null;
  }

  return { host, port, user, pass, from, secure };
};

const getTransporter = (config) => {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.secure,
      auth: { user: config.user, pass: config.pass },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 20000
    });
  }
  return transporter;
};

const isEmailDeliveryConfigured = () => Boolean(getSmtpConfig());

const sendRegistrationOtp = async ({ email, name, otp }) => {
  const config = getSmtpConfig();
  if (!config) throw new Error('SMTP email delivery is not configured.');

  await getTransporter(config).sendMail({
    from: config.from,
    to: email,
    subject: 'Verify your AI Interview Prep account',
    text: `Hello ${name},\n\nYour email verification code is ${otp}. It expires in 5 minutes. If you did not request this, you can ignore this email.\n\nAI Interview Prep`,
    html: `<p>Hello ${escapeHtml(name)},</p><p>Your email verification code is:</p><p style="font-size:28px;font-weight:700;letter-spacing:6px">${otp}</p><p>This code expires in 5 minutes. If you did not request this, you can ignore this email.</p><p>AI Interview Prep</p>`
  });
};

const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (character) => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
}[character]));

module.exports = { isEmailDeliveryConfigured, sendRegistrationOtp };
