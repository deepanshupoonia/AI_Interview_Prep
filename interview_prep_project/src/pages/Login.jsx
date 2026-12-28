import { useState } from 'react';
import { ArrowRight, Eye, EyeOff, LoaderCircle, LockKeyhole, Mail } from 'lucide-react';
import { Link } from 'react-router-dom';
import AuthLayout from '../components/AuthLayout';
import { apiUrl, readApiResponse } from '../api';

const Login = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await fetch(apiUrl('/api/auth/login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const data = await readApiResponse(res);
      
      if (res.ok) {
        localStorage.setItem('token', data.token);
        window.location.href = data.profile?.role === 'admin' ? '/admin' : '/dashboard'; 
      } else {
        setError(data.message || 'Login failed');
      }
    } catch {
      setError('Cannot connect to server');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout>
      <p className="eyebrow">WELCOME BACK</p>
      <h2>Sign in to Prepwise</h2>
      <p className="auth-subtitle">Pick up where you left off and keep your interview practice moving.</p>
      {error && <div className="error-text" role="alert">{error}</div>}
      <form onSubmit={handleLogin}>
        <div className="form-group">
          <label htmlFor="login-email">Email address</label>
          <div className="auth-input-wrap">
            <Mail size={16} aria-hidden="true" />
            <input
              id="login-email"
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              required
            />
          </div>
          <label htmlFor="login-password">Password</label>
          <div className="auth-input-wrap auth-password-field">
            <LockKeyhole size={16} aria-hidden="true" />
            <input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              placeholder="Enter your password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
              required
            />
            <button className="password-toggle" type="button" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? 'Hide password' : 'Show password'}>
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
          <button type="submit" className="btn" disabled={busy}>
            {busy ? <><LoaderCircle size={16} className="button-spinner" /> Signing in...</> : <>Sign in <ArrowRight size={16} /></>}
          </button>
        </div>
      </form>
      <div className="auth-footer">
        New to Prepwise? <Link to="/register">Create an account</Link>
      </div>
    </AuthLayout>
  );
};

export default Login;
