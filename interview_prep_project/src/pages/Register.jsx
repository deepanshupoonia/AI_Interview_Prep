import { useEffect, useState } from 'react';
import { apiUrl, readApiResponse } from '../api';

const Register = () => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [step, setStep] = useState('register');
  const [resendAvailableAt, setResendAvailableAt] = useState('');
  const [currentTime, setCurrentTime] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (step !== 'verify' || !resendAvailableAt) return undefined;
    const timer = window.setInterval(() => setCurrentTime(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [step, resendAvailableAt]);

  const resendTimestamp = Date.parse(resendAvailableAt);
  const secondsRemaining = Number.isFinite(resendTimestamp)
    ? Math.max(0, Math.ceil((resendTimestamp - currentTime) / 1000))
    : 0;

  const handleRegister = async (event) => {
    event.preventDefault();
    setError('');
    setMessage('');
    setBusy(true);
    try {
      const response = await fetch(apiUrl('/api/auth/register'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password })
      });
      const data = await readApiResponse(response);

      if (response.ok || data.pending) {
        setEmail(data.email || email.trim().toLowerCase());
        setPassword('');
        setStep('verify');
        setResendAvailableAt(data.resendAvailableAt || '');
        setCurrentTime(Date.now());
        setMessage(data.message || 'Enter the verification code sent to your email.');
      } else {
        setError(data.message || 'Unable to start registration.');
      }
    } catch {
      setError('Cannot connect to server.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerify = async (event) => {
    event.preventDefault();
    setError('');
    setMessage('');
    setBusy(true);
    try {
      const response = await fetch(apiUrl('/api/auth/register/verify'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, otp })
      });
      const data = await readApiResponse(response);

      if (!response.ok) {
        setError(data.message || 'Unable to verify the code.');
        return;
      }

      localStorage.setItem('token', data.token);
      window.location.href = data.profile?.role === 'admin' ? '/admin' : '/dashboard';
    } catch {
      setError('Cannot connect to server.');
    } finally {
      setBusy(false);
    }
  };

  const handleResend = async () => {
    setError('');
    setMessage('');
    setBusy(true);
    try {
      const response = await fetch(apiUrl('/api/auth/register/resend'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email })
      });
      const data = await readApiResponse(response);
      if (!response.ok) {
        setError(data.message || 'Unable to resend the code.');
        if (data.resendAvailableAt) {
          setResendAvailableAt(data.resendAvailableAt);
          setCurrentTime(Date.now());
        }
        return;
      }

      setOtp('');
      setResendAvailableAt(data.resendAvailableAt || '');
      setCurrentTime(Date.now());
      setMessage(data.message || 'A new verification code was sent.');
    } catch {
      setError('Cannot connect to server.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-container">
      <div className="card">
        <p className="eyebrow">{step === 'register' ? 'Start Practicing' : 'Email verification'}</p>
        <h2>{step === 'register' ? 'Create Account' : 'Verify your email'}</h2>
        <p className="auth-subtitle">
          {step === 'register'
            ? 'Build your profile and track mock interview progress over time.'
            : `Enter the 6-digit code sent to ${email}. The code expires in 5 minutes.`}
        </p>
        {error && <div className="error-text" role="alert">{error}</div>}
        {message && <div className="success-text" role="status">{message}</div>}

        {step === 'register' ? (
          <form onSubmit={handleRegister}>
            <div className="form-group">
              <label htmlFor="register-name">Full name</label>
              <input
                id="register-name"
                type="text"
                placeholder="Full Name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={100}
                autoComplete="name"
                required
              />
              <label htmlFor="register-email">Email address</label>
              <input
                id="register-email"
                type="email"
                placeholder="Email address"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                maxLength={255}
                autoComplete="email"
                required
              />
              <label htmlFor="register-password">Password</label>
              <input
                id="register-password"
                type="password"
                placeholder="At least 8 characters"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                minLength={8}
                maxLength={72}
                autoComplete="new-password"
                required
              />
              <button type="submit" className="btn" disabled={busy}>
                {busy ? 'Sending code...' : 'Sign Up'}
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleVerify}>
            <div className="form-group">
              <label htmlFor="register-otp">6-digit verification code</label>
              <input
                id="register-otp"
                className="otp-input"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                autoFocus
                value={otp}
                onChange={(event) => setOtp(event.target.value.replace(/\D/g, '').slice(0, 6))}
                aria-describedby="otp-help"
                required
              />
              <p id="otp-help" className="auth-subtitle">The code can be used once and expires after 5 minutes.</p>
              <button type="submit" className="btn" disabled={busy || otp.length !== 6}>
                {busy ? 'Verifying...' : 'Verify and Create Account'}
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleResend}
                disabled={busy || secondsRemaining > 0}
              >
                {busy ? 'Please wait...' : secondsRemaining > 0 ? `Resend code in ${secondsRemaining}s` : 'Resend code'}
              </button>
              <button
                type="button"
                className="auth-back-button"
                onClick={() => {
                  setStep('register');
                  setOtp('');
                  setError('');
                  setMessage('');
                }}
                disabled={busy}
              >
                Use a different email
              </button>
            </div>
          </form>
        )}

        <div className="auth-footer">
          Already have an account? <a href="/login">Login here</a>
        </div>
      </div>
    </div>
  );
};

export default Register;
