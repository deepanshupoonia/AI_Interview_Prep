import { Link } from 'react-router-dom';
import { ArrowUpRight, BrainCircuit, Braces, ShieldCheck, Sparkles } from 'lucide-react';

const AuthLayout = ({ children }) => (
  <div className="auth-screen">
    <aside className="auth-showcase">
      <Link className="brand-lockup" to="/" aria-label="Interview Prep home">
        <span className="brand-mark"><BrainCircuit size={20} strokeWidth={2.2} /></span>
        <span>Prep<span className="brand-light">wise</span></span>
      </Link>

      <div className="auth-showcase-copy">
        <span className="auth-kicker"><Sparkles size={14} /> A more focused way to prepare</span>
        <h1>Practice with purpose.<br /><span>Interview with clarity.</span></h1>
        <p>Build confidence through realistic mock interviews, focused CS practice, and feedback that helps you improve.</p>
      </div>

      <div className="auth-preview-card">
        <div className="auth-preview-icon"><Braces size={19} /></div>
        <div>
          <span>YOUR PRACTICE SPACE</span>
          <strong>One thoughtful answer at a time.</strong>
        </div>
        <ArrowUpRight size={18} />
      </div>

      <div className="auth-showcase-footer">
        <span><ShieldCheck size={15} /> Your progress stays in your account</span>
        <span>AI Interview Prep</span>
      </div>
    </aside>

    <main className="auth-main">
      <Link className="auth-mobile-brand brand-lockup" to="/" aria-label="Interview Prep home">
        <span className="brand-mark"><BrainCircuit size={20} strokeWidth={2.2} /></span>
        <span>Prep<span className="brand-light">wise</span></span>
      </Link>
      <div className="auth-card">{children}</div>
    </main>
  </div>
);

export default AuthLayout;
