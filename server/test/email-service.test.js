const test = require('node:test');
const assert = require('node:assert/strict');
const {
  isEmailDeliveryConfigured,
  sendRegistrationOtp
} = require('../services/emailService');

const emailJsEnvKeys = [
  'EMAILJS_SERVICE_ID',
  'EMAILJS_TEMPLATE_ID',
  'EMAILJS_PUBLIC_KEY',
  'EMAILJS_PRIVATE_KEY'
];

const withEmailJsConfig = async (callback) => {
  const previousValues = Object.fromEntries(
    emailJsEnvKeys.map((key) => [key, process.env[key]])
  );
  emailJsEnvKeys.forEach((key, index) => {
    process.env[key] = `test-${index}`;
  });

  try {
    await callback();
  } finally {
    emailJsEnvKeys.forEach((key) => {
      if (previousValues[key] === undefined) delete process.env[key];
      else process.env[key] = previousValues[key];
    });
  }
};

test('EmailJS configuration requires all service and server credentials', () => {
  const previousValues = Object.fromEntries(
    emailJsEnvKeys.map((key) => [key, process.env[key]])
  );
  emailJsEnvKeys.forEach((key) => { delete process.env[key]; });

  assert.equal(isEmailDeliveryConfigured(), false);
  process.env.EMAILJS_SERVICE_ID = 'service-test';
  process.env.EMAILJS_TEMPLATE_ID = 'template-test';
  process.env.EMAILJS_PUBLIC_KEY = 'public-test';
  process.env.EMAILJS_PRIVATE_KEY = 'private-test';
  assert.equal(isEmailDeliveryConfigured(), true);

  emailJsEnvKeys.forEach((key) => {
    if (previousValues[key] === undefined) delete process.env[key];
    else process.env[key] = previousValues[key];
  });
});

test('OTP email uses backend-generated values in EmailJS template params', async () => {
  await withEmailJsConfig(async () => {
    const originalFetch = global.fetch;
    let request;
    global.fetch = async (url, options) => {
      request = { url, options };
      return new Response('OK', { status: 200 });
    };

    try {
      await sendRegistrationOtp({
        email: 'candidate@example.com',
        name: 'Candidate',
        otp: '001234'
      });

      assert.equal(request.url, 'https://api.emailjs.com/api/v1.0/email/send');
      const body = JSON.parse(request.options.body);
      assert.equal(body.service_id, 'test-0');
      assert.equal(body.template_id, 'test-1');
      assert.equal(body.user_id, 'test-2');
      assert.equal(body.accessToken, 'test-3');
      assert.deepEqual(body.template_params, {
        to_email: 'candidate@example.com',
        to_name: 'Candidate',
        otp: '001234',
        expiry_minutes: 5,
        app_name: 'AI Interview Prep'
      });
    } finally {
      global.fetch = originalFetch;
    }
  });
});

test('EmailJS template receives an HTML-escaped user name', async () => {
  await withEmailJsConfig(async () => {
    const originalFetch = global.fetch;
    let templateParams;
    global.fetch = async (_url, options) => {
      templateParams = JSON.parse(options.body).template_params;
      return new Response('OK', { status: 200 });
    };

    try {
      await sendRegistrationOtp({
        email: 'candidate@example.com',
        name: '<b>Candidate</b>',
        otp: '001234'
      });
      assert.equal(templateParams.to_name, '&lt;b&gt;Candidate&lt;/b&gt;');
    } finally {
      global.fetch = originalFetch;
    }
  });
});

test('EmailJS delivery errors include provider status for backend diagnostics', async () => {
  await withEmailJsConfig(async () => {
    const originalFetch = global.fetch;
    global.fetch = async () => new Response('Template is not active', { status: 422 });

    try {
      await assert.rejects(
        sendRegistrationOtp({
          email: 'candidate@example.com',
          name: 'Candidate',
          otp: '001234'
        }),
        /EmailJS rejected the verification email \(HTTP 422\): Template is not active/
      );
    } finally {
      global.fetch = originalFetch;
    }
  });
});
