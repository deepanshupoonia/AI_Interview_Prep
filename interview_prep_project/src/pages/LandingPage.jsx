import { Link } from 'react-router-dom';
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  BrainCircuit,
  Check,
  Code2,
  Database,
  Play,
  Sparkles,
  Target,
  TerminalSquare,
  Workflow
} from 'lucide-react';

const featureCards = [
  {
    icon: Code2,
    number: '01',
    title: 'Practice the patterns',
    description: 'Browse company-wise DSA questions, track what you have solved, and open problems directly on LeetCode.',
    tag: 'DSA practice',
    className: 'feature-indigo'
  },
  {
    icon: BrainCircuit,
    number: '02',
    title: 'Strengthen core CS',
    description: 'Build fluency in databases, operating systems, object-oriented design, and behavioral interviews.',
    tag: 'Core concepts',
    className: 'feature-teal'
  },
  {
    icon: TerminalSquare,
    number: '03',
    title: 'Think out loud',
    description: 'Work through timed mock interviews, coding exercises, and adaptive follow-ups in one focused workspace.',
    tag: 'Mock interviews',
    className: 'feature-violet'
  },
  {
    icon: BarChart3,
    number: '04',
    title: 'Know what to improve',
    description: 'Review your answers, see real performance trends, and use your study path to choose a next step.',
    tag: 'Progress insights',
    className: 'feature-amber'
  }
];

const LandingPage = () => (
  <div className="landing-page">
    <nav className="marketing-nav" aria-label="Main navigation">
      <Link className="brand-lockup" to="/" aria-label="Prepwise home">
        <span className="brand-mark"><BrainCircuit size={20} strokeWidth={2.2} /></span>
        <span>Prep<span className="brand-light">wise</span></span>
      </Link>
      <div className="marketing-nav-links">
        <a href="#features">Platform</a>
        <a href="#how-it-works">How it works</a>
        <Link to="/login">Sign in</Link>
        <Link className="marketing-nav-cta" to="/register">Get started <ArrowUpRight size={15} /></Link>
      </div>
      <Link className="marketing-mobile-cta" to="/register" aria-label="Get started"><ArrowUpRight size={18} /></Link>
    </nav>

    <main>
      <section className="landing-hero">
        <div className="hero-grid-lines" aria-hidden="true" />
        <div className="hero-copy">
          <div className="hero-eyebrow"><span className="hero-eyebrow-dot" /> YOUR NEXT INTERVIEW, BETTER PREPARED</div>
          <h1>Make your next<br />answer your <span>best one.</span></h1>
          <p>Practice technical interviews with a plan. Work through coding questions, explain core concepts, and get structured feedback on every session.</p>
          <div className="hero-actions">
            <Link className="hero-primary-cta" to="/register">Start preparing <ArrowRight size={17} /></Link>
            <a className="hero-secondary-cta" href="#features"><span><Play size={13} fill="currentColor" /></span> Explore the platform</a>
          </div>
          <div className="hero-note">
            <span className="hero-note-icon"><Check size={14} /></span>
            <span>Practice at your pace. Keep your progress in one place.</span>
          </div>
        </div>

        <div className="hero-visual" aria-label="Preview of the interview practice workspace">
          <div className="hero-visual-orb hero-orb-one" />
          <div className="hero-visual-orb hero-orb-two" />
          <div className="workspace-preview">
            <div className="preview-window-top">
              <div className="preview-window-dots"><i /><i /><i /></div>
              <span>PREPWISE / PRACTICE SPACE</span>
              <span className="preview-window-status"><span /> LIVE PREVIEW</span>
            </div>
            <div className="preview-app">
              <aside className="preview-rail">
                <div className="preview-rail-logo"><BrainCircuit size={17} /></div>
                <span className="preview-rail-item active"><Target size={15} /></span>
                <span className="preview-rail-item"><Code2 size={15} /></span>
                <span className="preview-rail-item"><Database size={15} /></span>
                <span className="preview-rail-item"><BarChart3 size={15} /></span>
              </aside>
              <div className="preview-content">
                <div className="preview-topline">
                  <div><span>MOCK INTERVIEW</span><strong>Technical round</strong></div>
                  <span className="preview-session-pill"><span /> In progress</span>
                </div>
                <div className="preview-question-card">
                  <div className="preview-question-meta"><span>DSA</span><span>Question 02</span></div>
                  <p>How would you find the longest substring without repeating characters?</p>
                  <div className="preview-answer-lines"><i /><i /><i /></div>
                  <div className="preview-card-footer"><span><Sparkles size={13} /> Follow-up ready</span><span>Answer in your own words</span></div>
                </div>
                <div className="preview-bottom-row">
                  <div className="preview-focus-card">
                    <span className="preview-small-label">SESSION FOCUS</span>
                    <strong>Reason through the approach</strong>
                    <div className="preview-focus-track"><span /></div>
                  </div>
                  <div className="preview-signal-card">
                    <div className="preview-signal-icon"><Workflow size={16} /></div>
                    <span>Clear thinking</span>
                    <strong>is a skill.</strong>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div className="floating-practice-chip"><span><Check size={13} /></span> Practice that stays focused</div>
        </div>

        <a className="hero-scroll-cue" href="#features"><span>SCROLL TO EXPLORE</span><ArrowDown size={14} /></a>
      </section>

      <section className="landing-features" id="features">
        <div className="landing-section-heading">
          <div>
            <span className="section-kicker"><span /> THE WHOLE PREP LOOP</span>
            <h2>Everything you need.<br /><span>Nothing you don’t.</span></h2>
          </div>
          <p>Move from study to practice to reflection without losing your momentum.</p>
        </div>
        <div className="landing-feature-grid">
          {featureCards.map(({ icon: Icon, number, title, description, tag, className }) => (
            <article className={`landing-feature-card ${className}`} key={number}>
              <div className="feature-card-top"><span className="feature-icon"><Icon size={19} /></span><span>{number}</span></div>
              <div><span className="feature-tag">{tag}</span><h3>{title}</h3><p>{description}</p></div>
              <ArrowUpRight className="feature-arrow" size={18} />
            </article>
          ))}
        </div>
      </section>

      <section className="landing-workflow" id="how-it-works">
        <div className="workflow-copy">
          <span className="section-kicker"><span /> A BETTER PRACTICE RHYTHM</span>
          <h2>Show up.<br /><span>Get sharper.</span></h2>
          <p>Make preparation feel manageable. Choose what to practice, work through a realistic session, then use your feedback to decide what comes next.</p>
          <Link className="workflow-link" to="/register">Build your practice plan <ArrowRight size={16} /></Link>
        </div>
        <div className="workflow-steps">
          <article><span>01</span><div><strong>Choose your focus</strong><p>Pick a subject, a resume-based session, or a mixed mock interview.</p></div><Target size={18} /></article>
          <article><span>02</span><div><strong>Practice out loud</strong><p>Answer questions and work through coding problems in a timed session.</p></div><TerminalSquare size={18} /></article>
          <article><span>03</span><div><strong>Review and improve</strong><p>Use your saved feedback and real progress signals to guide the next session.</p></div><BarChart3 size={18} /></article>
        </div>
      </section>

      <section className="landing-cta">
        <div className="cta-glow" />
        <div><span className="section-kicker"><span /> YOUR NEXT STEP</span><h2>Make preparation<br />part of your routine.</h2></div>
        <Link className="hero-primary-cta" to="/register">Create your account <ArrowRight size={17} /></Link>
        <div className="cta-decoration" aria-hidden="true"><div /><div /><div /></div>
      </section>
    </main>

    <footer className="marketing-footer">
      <Link className="brand-lockup" to="/" aria-label="Prepwise home">
        <span className="brand-mark"><BrainCircuit size={18} /></span>
        <span>Prep<span className="brand-light">wise</span></span>
      </Link>
      <span>AI Interview Prep · Practice with purpose.</span>
      <div><Link to="/login">Sign in</Link><Link to="/register">Create account</Link></div>
    </footer>
  </div>
);

export default LandingPage;
