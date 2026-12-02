import React from 'react';
import { Link } from 'react-router-dom';
import { Compass, Layers } from 'lucide-react';
import { PublicHeader } from './PublicHeader';
import { PublicFooter } from './PublicFooter';

interface AuthLayoutProps {
  mode: 'signin' | 'signup';
  eyebrow: string;
  pageTitle: string;
  pageSubtitle: string;
  children: React.ReactNode;
}

const BRIEFING_PILLARS = [
  {
    code: '01 // TENANCY & RLS',
    title: 'Organization-Scoped Fleets',
    description:
      'Role-based workspace access (viewer, operator, owner) mediated by FastAPI with deny-by-default PostgreSQL row-level security.',
  },
  {
    code: '02 // ASYMMETRIC AUTH',
    title: 'ES256 JWKS Verification',
    description:
      'Verified Supabase session tokens with automatic reconciliation of invited member placeholders on first authenticated login.',
  },
  {
    code: '03 // TELEMETRY & TRIAGE',
    title: 'Private Spacecraft Operations',
    description:
      'Commission custom spacecraft, sync watchlists across devices, triage detected burns, and export structured mission dossiers.',
  },
];

export const AuthLayout: React.FC<AuthLayoutProps> = ({
  mode,
  eyebrow,
  pageTitle,
  pageSubtitle,
  children,
}) => {
  return (
    <div className="auth-page-wrapper">
      <PublicHeader theme="paper" />

      <main className="auth-main page-route-enter" role="main">
        <div className="auth-container">
          <header className="auth-masthead">
            <div className="auth-masthead-titles">
              <span className="auth-masthead-eyebrow mono">{eyebrow}</span>
              <h1 className="auth-page-title font-editorial">{pageTitle}</h1>
              <p className="auth-page-subtitle">{pageSubtitle}</p>
            </div>

            <div className="auth-masthead-actions">
              <Link to="/catalog" className="auth-pill-link mono">
                <Compass size={14} aria-hidden="true" />
                <span>Public Catalogue</span>
              </Link>
              <Link to="/workspace/fleet" className="auth-pill-link mono">
                <Layers size={14} aria-hidden="true" />
                <span>Local Watchlist</span>
              </Link>
            </div>
          </header>

          <div className="auth-split-grid">
            <aside className="auth-briefing-panel" aria-label="Mission Workspace Architecture">
              <div className="auth-briefing-grid-bg" aria-hidden="true" />

              <div className="auth-briefing-content">
                <div className="auth-briefing-kicker-row mono">
                  <span className="auth-briefing-tag">+ MISSION WORKSPACE</span>
                  <span className="auth-briefing-rule" />
                  <span className="auth-briefing-meta">AUTH // V1</span>
                </div>

                <h2 className="auth-briefing-heading font-editorial">
                  Your fleet. Deeper trajectory intelligence.
                </h2>

                <p className="auth-briefing-lead">
                  Sign in or register an operator account to manage organization watchlists, monitor private spacecraft, and review maneuver detections in one workspace.
                </p>

                <div className="auth-briefing-pillars">
                  {BRIEFING_PILLARS.map((pillar) => (
                    <div key={pillar.code} className="auth-pillar-item">
                      <span className="auth-pillar-code mono">{pillar.code}</span>
                      <div className="auth-pillar-title font-editorial">{pillar.title}</div>
                      <div className="auth-pillar-desc">{pillar.description}</div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="auth-briefing-footer mono">
                <div className="auth-status-row">
                  <span className="auth-status-dot" aria-hidden="true" />
                  <span>GATEWAY: FASTAPI + SUPABASE JWT</span>
                </div>
                <span className="auth-briefing-note">
                  Exploring public orbits only? The 445-spacecraft catalogue and local browser watchlist work without an account.
                </span>
              </div>
            </aside>

            <section className="auth-card" aria-label={mode === 'signin' ? 'Sign In Form' : 'Registration Form'}>
              <nav className="auth-mode-tabs" aria-label="Authentication mode">
                <Link
                  to="/signin"
                  className={`auth-mode-tab ${mode === 'signin' ? 'is-active' : ''}`}
                  aria-current={mode === 'signin' ? 'page' : undefined}
                >
                  Sign In
                </Link>
                <Link
                  to="/signup"
                  className={`auth-mode-tab ${mode === 'signup' ? 'is-active' : ''}`}
                  aria-current={mode === 'signup' ? 'page' : undefined}
                >
                  Register Account
                </Link>
              </nav>

              {children}
            </section>
          </div>
        </div>
      </main>

      <PublicFooter />
    </div>
  );
};
