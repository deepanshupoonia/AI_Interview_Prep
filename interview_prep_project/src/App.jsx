import { useEffect, useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, Link, NavLink } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  BrainCircuit,
  Braces,
  ChevronDown,
  CircleHelp,
  Code2,
  Cpu,
  Database,
  FileUser,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  ShieldCheck,
  X
} from 'lucide-react';
import Login from './pages/Login';
import Register from './pages/Register';
import Dashboard from './pages/Dashboard';
import AdminDashboard from './pages/AdminDashboard';
import SectionPage from './pages/SectionPage';
import InterviewHistory from './pages/InterviewHistory';
import WeaknessAnalytics from './pages/WeaknessAnalytics';
import ResumePage from './pages/ResumePage';
import LandingPage from './pages/LandingPage';
import { preparationSections } from './data/prepSections';
import { apiUrl, readApiResponse } from './api';
import './App.css';
import './SaaS.css';

const sectionIcon = {
  DSA: Code2,
  OOP: Braces,
  OS: Cpu,
  DBMS: Database,
  HR: Activity
};

function App() {
  const isAuthenticated = !!localStorage.getItem('token');
  const [profile, setProfile] = useState(null);
  const [authReady, setAuthReady] = useState(!isAuthenticated);
  const [accountOpen, setAccountOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [accountForm, setAccountForm] = useState({
    name: '',
    email: '',
    currentPassword: '',
    newPassword: ''
  });
  const [accountMessage, setAccountMessage] = useState('');
  const [accountError, setAccountError] = useState('');
  const [liveInterview, setLiveInterview] = useState({
    active: false,
    formattedTimeLeft: '0:00',
    isTimeUp: false
  });

  useEffect(() => {
    if (!isAuthenticated) return;

    const fetchProfile = async () => {
      try {
        const res = await fetch(apiUrl('/api/auth/profile'), {
          headers: {
            Authorization: `Bearer ${localStorage.getItem('token')}`
          }
        });
        const data = await readApiResponse(res);

        if (res.ok) {
          setProfile(data);
          setAccountForm((current) => ({
            ...current,
            name: data.name || '',
            email: data.email || ''
          }));
        } else {
          localStorage.removeItem('token');
          setProfile(null);
          window.location.href = '/login';
        }
      } catch {
        setAccountError('Unable to load account details.');
      } finally {
        setAuthReady(true);
      }
    };

    fetchProfile();
  }, [isAuthenticated]);

  useEffect(() => {
    const handleLiveInterviewState = (event) => {
      setLiveInterview({
        active: Boolean(event.detail?.active),
        formattedTimeLeft: event.detail?.formattedTimeLeft || '0:00',
        isTimeUp: Boolean(event.detail?.isTimeUp)
      });

      if (event.detail?.active) {
        setAccountOpen(false);
      }
    };

    window.addEventListener('live-interview-state', handleLiveInterviewState);
    return () => window.removeEventListener('live-interview-state', handleLiveInterviewState);
  }, []);

  const updateAccount = async (event) => {
    event.preventDefault();
    setAccountMessage('');
    setAccountError('');

    try {
      const res = await fetch(apiUrl('/api/auth/profile'), {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('token')}`
        },
        body: JSON.stringify(accountForm)
      });
      const data = await readApiResponse(res);

      if (!res.ok) {
        setAccountError(data.message || 'Unable to update account.');
        return;
      }

      setProfile(data);
      setAccountForm({
        name: data.name || '',
        email: data.email || '',
        currentPassword: '',
        newPassword: ''
      });
      setAccountMessage('Account updated.');
    } catch {
      setAccountError('Cannot connect to server.');
    }
  };

  const routes = (
    <Routes>
      <Route path="/" element={isAuthenticated ? <Navigate to="/dashboard" replace /> : <LandingPage />} />
      <Route path="/login" element={isAuthenticated ? <Navigate to="/dashboard" replace /> : <Login />} />
      <Route path="/register" element={isAuthenticated ? <Navigate to="/dashboard" replace /> : <Register />} />
      <Route path="/dashboard" element={isAuthenticated ? <Dashboard /> : <Navigate to="/login" replace />} />
      <Route
        path="/admin"
        element={isAuthenticated ? (profile?.role === 'admin' ? <AdminDashboard /> : <Navigate to="/dashboard" replace />) : <Navigate to="/login" replace />}
      />
      <Route path="/sections/:slug" element={isAuthenticated ? <SectionPage /> : <Navigate to="/login" replace />} />
      <Route path="/history" element={isAuthenticated ? <InterviewHistory /> : <Navigate to="/login" replace />} />
      <Route path="/analytics" element={isAuthenticated ? <WeaknessAnalytics /> : <Navigate to="/login" replace />} />
      <Route path="/resume" element={isAuthenticated ? <ResumePage /> : <Navigate to="/login" replace />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );

  return (
    <Router>
      {!authReady ? (
        <div className="loading-state app-loading-state">Loading account...</div>
      ) : isAuthenticated ? (
        <div className={liveInterview.active ? 'App product-shell interview-active' : 'App product-shell'}>
          {!liveInterview.active && (
            <>
              {mobileNavOpen && <button className="sidebar-scrim" type="button" aria-label="Close navigation" onClick={() => setMobileNavOpen(false)} />}
              <aside className={mobileNavOpen ? 'product-sidebar is-open' : 'product-sidebar'} aria-label="Primary navigation">
                <Link className="brand-lockup product-brand" to="/dashboard" onClick={() => setMobileNavOpen(false)}>
                  <span className="brand-mark"><BrainCircuit size={20} strokeWidth={2.2} /></span>
                  <span>Prep<span className="brand-light">wise</span></span>
                </Link>

                <div className="sidebar-workspace">
                  <span className="workspace-avatar"><BrainCircuit size={15} /></span>
                  <span><strong>Interview prep</strong><small>Personal workspace</small></span>
                  <ChevronDown size={14} />
                </div>

                <nav className="product-nav">
                  <p className="nav-section-label">WORKSPACE</p>
                  <NavLink className={({ isActive }) => isActive ? 'product-nav-link active' : 'product-nav-link'} to="/dashboard" end onClick={() => setMobileNavOpen(false)}>
                    <LayoutDashboard size={17} /><span>Overview</span>
                  </NavLink>
                  <NavLink className={({ isActive }) => isActive ? 'product-nav-link active' : 'product-nav-link'} to="/analytics" onClick={() => setMobileNavOpen(false)}>
                    <BarChart3 size={17} /><span>Performance</span>
                  </NavLink>
                  <NavLink className={({ isActive }) => isActive ? 'product-nav-link active' : 'product-nav-link'} to="/history" onClick={() => setMobileNavOpen(false)}>
                    <History size={17} /><span>Interview history</span>
                  </NavLink>

                  <p className="nav-section-label nav-section-spaced">PREPARE</p>
                  {preparationSections.map((section) => {
                    const Icon = sectionIcon[section.id] || Activity;
                    return (
                      <NavLink
                        className={({ isActive }) => isActive ? 'product-nav-link active' : 'product-nav-link'}
                        key={section.id}
                        to={`/sections/${section.slug}`}
                        onClick={() => setMobileNavOpen(false)}
                      >
                        <Icon size={17} /><span>{section.title === 'OOPS' ? 'OOP' : section.title}</span>
                      </NavLink>
                    );
                  })}
                  <NavLink className={({ isActive }) => isActive ? 'product-nav-link active' : 'product-nav-link'} to="/resume" onClick={() => setMobileNavOpen(false)}>
                    <FileUser size={17} /><span>Resume profile</span>
                  </NavLink>
                  {profile?.role === 'admin' && (
                    <NavLink className={({ isActive }) => isActive ? 'product-nav-link active' : 'product-nav-link'} to="/admin" onClick={() => setMobileNavOpen(false)}>
                      <ShieldCheck size={17} /><span>Admin tools</span>
                    </NavLink>
                  )}
                </nav>

                <div className="sidebar-bottom">
                  <div className="sidebar-tip"><CircleHelp size={16} /><span>Small, consistent practice beats cramming.</span></div>
                  <button className="sidebar-profile" type="button" onClick={() => setAccountOpen((open) => !open)} aria-expanded={accountOpen}>
                    <span className="profile-avatar">{(profile?.name || 'S').trim().charAt(0).toUpperCase()}</span>
                    <span className="profile-copy"><strong>{profile?.name || 'Student'}</strong><small>Personal account</small></span>
                    <ChevronDown size={15} />
                  </button>
                </div>
              </aside>
            </>
          )}

          <div className="product-main-column">
            <header className="product-topbar">
              <div className="topbar-context">
                {!liveInterview.active && (
                  <button className="mobile-menu-toggle" type="button" aria-label={mobileNavOpen ? 'Close menu' : 'Open menu'} aria-expanded={mobileNavOpen} onClick={() => setMobileNavOpen((open) => !open)}>
                    {mobileNavOpen ? <X size={19} /> : <Menu size={19} />}
                  </button>
                )}
                <div><span>PREPWISE</span><strong>{liveInterview.active ? 'Focused practice session' : 'Your workspace'}</strong></div>
              </div>
              {liveInterview.active ? (
                <div className="topbar-actions">
                  <div className={liveInterview.isTimeUp ? 'interview-timer nav-timer time-up' : 'interview-timer nav-timer'} aria-live="polite">
                    <span>{liveInterview.isTimeUp ? 'Time up' : 'Time left'}</span>
                    <strong>{liveInterview.formattedTimeLeft}</strong>
                  </div>
                  <button className="btn btn-danger topbar-end-session" type="button" onClick={() => window.dispatchEvent(new Event('end-live-interview'))}>End session</button>
                </div>
              ) : (
                <div className="topbar-actions">
                  <span className="topbar-status"><span /> Workspace ready</span>
                  <button className="topbar-account-button" type="button" onClick={() => setAccountOpen((open) => !open)} aria-expanded={accountOpen}>
                    <span className="profile-avatar">{(profile?.name || 'S').trim().charAt(0).toUpperCase()}</span>
                    <span className="topbar-account-copy"><strong>{profile?.name || 'Student'}</strong><small>Account</small></span>
                    <ChevronDown size={15} />
                  </button>
                </div>
              )}
            </header>

            {accountOpen && !liveInterview.active && (
              <div className="account-panel" role="dialog" aria-label="Account settings">
                <form onSubmit={updateAccount}>
                  <div className="account-panel-header">
                    <div><p className="eyebrow">Your account</p><h2>Account settings</h2></div>
                    <button className="icon-button" type="button" onClick={() => setAccountOpen(false)} aria-label="Close account settings"><X size={17} /></button>
                  </div>
                  {accountError && <div className="error-text" role="alert">{accountError}</div>}
                  {accountMessage && <div className="success-text" role="status">{accountMessage}</div>}
                  <div className="form-group">
                    <label htmlFor="account-name">Name</label>
                    <input id="account-name" value={accountForm.name} onChange={(event) => setAccountForm({ ...accountForm, name: event.target.value })} />
                    <label htmlFor="account-email">Email address</label>
                    <input id="account-email" type="email" value={accountForm.email} onChange={(event) => setAccountForm({ ...accountForm, email: event.target.value })} />
                    <label htmlFor="account-current-password">Current password</label>
                    <input id="account-current-password" type="password" autoComplete="current-password" placeholder="Required to change account details" value={accountForm.currentPassword} onChange={(event) => setAccountForm({ ...accountForm, currentPassword: event.target.value })} />
                    <label htmlFor="account-new-password">New password</label>
                    <input id="account-new-password" type="password" autoComplete="new-password" placeholder="Leave blank to keep current password" value={accountForm.newPassword} onChange={(event) => setAccountForm({ ...accountForm, newPassword: event.target.value })} />
                    <button className="btn" type="submit">Save account</button>
                  </div>
                </form>
              </div>
            )}

            <main className="product-content">{routes}</main>
            {!liveInterview.active && (
              <button
                className="product-logout"
                type="button"
                onClick={() => {
                  localStorage.removeItem('token');
                  window.location.href = '/login';
                }}
              >
                <LogOut size={15} /><span>Sign out</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="App public-shell">{routes}</div>
      )}
    </Router>
  );
}

export default App;
