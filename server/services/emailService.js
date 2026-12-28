const getEmailJsConfig = () => ({
  serviceId: String(process.env.EMAILJS_SERVICE_ID || '').trim(),
  templateId: String(process.env.EMAILJS_TEMPLATE_ID || '').trim(),
  publicKey: String(process.env.EMAILJS_PUBLIC_KEY || '').trim(),
  privateKey: String(process.env.EMAILJS_PRIVATE_KEY || '').trim()
});

const isEmailDeliveryConfigured = () => {
  const config = getEmailJsConfig();
  return Object.values(config).every(Boolean);
};

const sendRegistrationOtp = async ({ email, name, otp }) => {
  const config = getEmailJsConfig();
  if (!isEmailDeliveryConfigured()) throw new Error('EmailJS is not configured.');

  const response = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(15000),
    body: JSON.stringify({
      service_id: config.serviceId,
      template_id: config.templateId,
      user_id: config.publicKey,
      accessToken: config.privateKey,
      template_params: {
        to_email: email,
        to_name: escapeHtml(name),
        otp,
        expiry_minutes: 5,
        app_name: 'AI Interview Prep'
      }
    })
  });

  if (!response.ok) {
    const details = (await response.text()).slice(0, 500);
    throw new Error(`EmailJS rejected the verification email (HTTP ${response.status}): ${details || 'No error details returned.'}`);
  }
};

const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (character) => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
}[character]));

module.exports = { isEmailDeliveryConfigured, sendRegistrationOtp };
