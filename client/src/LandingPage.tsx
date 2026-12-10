import { useState } from 'react';
import {
  Activity,
  ArrowRight,
  BarChart3,
  FileSearch,
  Menu,
  ShieldCheck,
  X
} from 'lucide-react';
import './landing.css';

type LandingPageProps = {
  onOpenWorkspace: () => void;
};

const capabilities = [
  {
    icon: BarChart3,
    title: 'Read the forecast in context',
    detail:
      'Review historical price behavior, model estimates, and technical measures together instead of treating a single score as the answer.'
  },
  {
    icon: FileSearch,
    title: 'Follow every source check',
    detail:
      'Inspect cited records and see when documents are withheld. A matching source label is never presented as proof of authenticity.'
  },
  {
    icon: ShieldCheck,
    title: 'Keep risk visible',
    detail:
      'Explore hypothetical shocks and paper allocations with position, sector, cash, and drawdown limits in view.'
  }
];

export default function LandingPage({ onOpenWorkspace }: LandingPageProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="landing-page">
      <header className="landing-header">
        <a className="landing-brand" href="#top" aria-label="SignalForge home">
          <span className="landing-brand-mark"><Activity size={19} aria-hidden="true" /></span>
          <span className="landing-brand-name">
            <strong>SignalForge</strong>
          </span>
        </a>
        <button
          type="button"
          className="landing-menu-toggle"
          aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
          aria-controls="landing-navigation"
          aria-expanded={mobileMenuOpen}
          onClick={() => setMobileMenuOpen((current) => !current)}
        >
          {mobileMenuOpen ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
        </button>
        <nav
          id="landing-navigation"
          className={`landing-nav ${mobileMenuOpen ? 'landing-nav-open' : ''}`}
          aria-label="Main navigation"
        >
          <a href="#capabilities" onClick={() => setMobileMenuOpen(false)}>Platform</a>
          <a href="#method" onClick={() => setMobileMenuOpen(false)}>How it works</a>
          <button type="button" className="landing-nav-cta" onClick={() => {
            setMobileMenuOpen(false);
            onOpenWorkspace();
          }}>
            Open workspace <ArrowRight size={15} aria-hidden="true" />
          </button>
        </nav>
      </header>

      <main id="top">
        <section className="landing-hero" aria-labelledby="landing-title">
          <div className="landing-hero-copy">
            <p className="landing-kicker"><span /> Historical market research</p>
            <h1 id="landing-title">Better research starts with evidence you can inspect.</h1>
            <p className="landing-intro">
              SignalForge brings historical forecasts, source checks, and paper-portfolio
              guardrails into one focused workspace.
            </p>
            <div className="landing-actions">
              <button type="button" className="landing-primary-cta" onClick={onOpenWorkspace}>
                Open workspace <ArrowRight size={17} aria-hidden="true" />
              </button>
              <a className="landing-secondary-cta" href="#capabilities">See capabilities</a>
            </div>
            <p className="landing-disclosure">
              <ShieldCheck size={15} aria-hidden="true" />
              Historical data only. No live trading or investment advice.
            </p>
          </div>

          <div className="landing-product">
            <div className="landing-product-caption">
              <span className="landing-live-dot" />
              <span>Historical market research workspace</span>
            </div>
            <div className="laptop">
              <div className="laptop-screen">
                <div className="laptop-camera" />
                <img
                  src="/landing-dashboard-dark.png"
                  alt="SignalForge dark research dashboard showing the company universe, forecast analysis, and evidence context"
                  width="1394"
                  height="768"
                />
              </div>
              <div className="laptop-base"><span /></div>
            </div>
          </div>
        </section>

        <section className="landing-proofline" aria-label="Product principles">
          <p>Designed for careful analysis</p>
          <span>Historical price records</span>
          <span>Inspectable evidence</span>
          <span>Paper-only risk controls</span>
        </section>

        <section className="landing-capabilities" id="capabilities" aria-labelledby="capabilities-title">
          <div className="landing-section-heading">
            <p className="landing-kicker">One workspace, three useful views</p>
            <h2 id="capabilities-title">Analysis is stronger when its limits are visible.</h2>
          </div>
          <div className="landing-capability-list">
            {capabilities.map(({ icon: Icon, title, detail }) => (
              <article className="landing-capability" key={title}>
                <span className="landing-capability-icon"><Icon size={20} aria-hidden="true" /></span>
                <h3>{title}</h3>
                <p>{detail}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="landing-method" id="method" aria-labelledby="method-title">
          <div className="landing-method-mark"><Activity size={22} aria-hidden="true" /></div>
          <div>
            <p className="landing-kicker">A research tool, not a trading promise</p>
            <h2 id="method-title">Signals are estimates. Evidence stays open to review.</h2>
            <p>
              The workspace is built around historical inputs, explicit source checks,
              and transparent risk boundaries—so you can see what informed an analysis
              and what it cannot tell you.
            </p>
          </div>
          <button type="button" className="landing-method-cta" onClick={onOpenWorkspace}>
            Explore SignalForge <ArrowRight size={16} aria-hidden="true" />
          </button>
        </section>
      </main>

      <footer className="landing-footer">
        <a className="landing-brand landing-footer-brand" href="#top" aria-label="SignalForge home">
          <span className="landing-brand-mark"><Activity size={17} aria-hidden="true" /></span>
          <span className="landing-brand-name"><strong>SignalForge</strong></span>
        </a>
        <p>Historical research only; not investment advice or live trading.</p>
      </footer>
    </div>
  );
}
