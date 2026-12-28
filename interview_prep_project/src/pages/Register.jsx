import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Eye, EyeOff, LoaderCircle, LockKeyhole, Mail, MailCheck, UserRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import AuthLayout from '../components/AuthLayout';
import { apiUrl, readApiResponse } from '../api';

const Register = () => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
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
    <AuthLayout>
      <p className="eyebrow">{step === 'register' ? 'CREATE YOUR ACCOUNT' : 'EMAIL VERIFICATION'}</p>
      <h2>{step === 'register' ? 'Start preparing' : 'Check your inbox'}</h2>
      <p className="auth-subtitle">
        {step === 'register'
          ? 'Create your workspace and make each practice session count.'
          : `Enter the 6-digit code sent to ${email}. It expires in 5 minutes.`}
      </p>
      {error && <div className="error-text" role="alert">{error}</div>}
      {message && <div className="success-text" role="status">{message}</div>}

      {step === 'register' ? (
        <form onSubmit={handleRegister}>
          <div className="form-group">
            <label htmlFor="register-name">Full name</label>
            <div className="auth-input-wrap">
              <UserRound size={16} aria-hidden="true" />
              <input
                id="register-name"
                type="text"
                placeholder="Your name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={100}
                autoComplete="name"
                required
              />
            </div>
            <label htmlFor="register-email">Email address</label>
            <div className="auth-input-wrap">
              <Mail size={16} aria-hidden="true" />
              <input
                id="register-email"
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                maxLength={255}
                autoComplete="email"
                required
              />
            </div>
            <label htmlFor="register-password">Password</label>
            <div className="auth-input-wrap auth-password-field">
              <LockKeyhole size={16} aria-hidden="true" />
              <input
                id="register-password"
                type={showPassword ? 'text' : 'password'}
                placeholder="At least 8 characters"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                minLength={8}
                maxLength={72}
                autoComplete="new-password"
                required
              />
              <button className="password-toggle" type="button" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? 'Hide password' : 'Show password'}>
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            <button type="submit" className="btn" disabled={busy}>
              {busy ? <><LoaderCircle size={16} className="button-spinner" /> Sending code...</> : <>Create account <ArrowRight size={16} /></>}
            </button>
          </div>
        </form>
      ) : (
        <form onSubmit={handleVerify}>
          <div className="otp-recipient">
            <span><MailCheck size={16} /></span>
            <div><small>VERIFICATION EMAIL SENT TO</small><strong>{email}</strong></div>
          </div>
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
            <p id="otp-help" className="auth-subtitle">The code is single-use and expires after 5 minutes.</p>
            <button type="submit" className="btn" disabled={busy || otp.length !== 6}>
              {busy ? <><LoaderCircle size={16} className="button-spinner" /> Verifying...</> : <>Verify and create account <ArrowRight size={16} /></>}
            </button>
            <button type="button" className="btn btn-secondary" onClick={handleResend} disabled={busy || secondsRemaining > 0}>
              {busy ? 'Please wait...' : secondsRemaining > 0 ? `Resend code in ${secondsRemaining}s` : 'Resend verification code'}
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
              <ArrowLeft size={14} /> Use a different email
            </button>
          </div>
        </form>
      )}

      <div className="auth-footer">
        Already have an account? <Link to="/login">Sign in</Link>
      </div>
    </AuthLayout>
  );
};

export default Register;
