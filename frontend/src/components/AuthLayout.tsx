import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { PublicHeader } from './PublicHeader';
import { PublicFooter } from './PublicFooter';

interface AuthLayoutProps {
  mode: 'signin' | 'signup';
  eyebrow: string;
  children: React.ReactNode;
}

const WORKSPACE_CAPABILITIES = [
  {
    num: '01',
    title: 'Synced Fleet Watchlists & Private Craft',
    description:
      'Keep your tracked public satellites and commissioned private spacecraft synced across sessions instead of browser-only storage.',
  },
  {
    num: '02',
    title: 'Maneuver Triage & Operator Notes',
    description:
      'Acknowledge, annotate, and review detected ΔV step burns (orbit raises, lowerings, and inclination shifts) in one operational log.',
  },
  {
    num: '03',
    title: 'Organization Roles & Invite Reconciliation',
    description:
      'Collaborate under viewer, operator, and owner roles. Pending organization invitations attach automatically on your first login.',
  },
];

export const AuthLayout: React.FC<AuthLayoutProps> = ({
  mode,
  eyebrow,
  children,
}) => {
  return (
    <div className="auth-page-wrapper">
      <PublicHeader theme="paper" />

      <main className="auth-main page-route-enter" role="main">
        <div className="auth-container">
          <div className="auth-split-grid">
            {/* Left Column: Clean Editorial Workspace Overview on Paper Canvas */}
            <aside className="auth-info-col" aria-label="Workspace overview">
              <div className="auth-info-header">
                <span className="auth-eyebrow mono">{eyebrow}</span>
                <h1 className="auth-info-title font-editorial">
                  Your Orbital Workspace.
                </h1>
                <p className="auth-info-lead">
                  Sign in or register an operator account to manage organization fleets, private spacecraft telemetry, and maneuver triage workflows.
                </p>
              </div>

              <div className="auth-capability-list">
                {WORKSPACE_CAPABILITIES.map((item) => (
                  <div key={item.num} className="auth-capability-item">
                    <span className="auth-cap-num mono">{item.num} //</span>
                    <div className="auth-cap-body">
                      <div className="auth-cap-title font-editorial">{item.title}</div>
                      <p className="auth-cap-desc">{item.description}</p>
                    </div>
                  </div>
                ))}
              </div>

              <div className="auth-access-strip" aria-label="Public vs authenticated access">
                <div className="auth-access-cell">
                  <span className="auth-access-label mono">WITHOUT ACCOUNT</span>
                  <p className="auth-access-text">
                    Browse all 445 tracked satellites, live SGP4 state vectors, and a local browser watchlist.
                  </p>
                  <div className="auth-access-links mono">
                    <Link to="/catalog" className="auth-inline-nav">
                      <span>Public Catalogue</span>
                      <ArrowUpRight size={13} aria-hidden="true" />
                    </Link>
                    <Link to="/workspace/fleet" className="auth-inline-nav">
                      <span>Local Watchlist</span>
                      <ArrowUpRight size={13} aria-hidden="true" />
                    </Link>
                  </div>
                </div>

                <div className="auth-access-cell">
                  <span className="auth-access-label mono">WITH ACCOUNT</span>
                  <p className="auth-access-text">
                    Persistent multi-tenant workspace, custom spacecraft records, maneuver triage, and JSON dossier exports.
                  </p>
                </div>
              </div>
            </aside>

            {/* Right Column: Warm-White Credential Card */}
            <div className="auth-form-col">
              <section
                className="auth-card"
                aria-label={mode === 'signin' ? 'Sign In Form' : 'Registration Form'}
              >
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

              <div className="auth-meta-footnote mono">
                <span>ES256 JWKS AUTH</span>
                <span className="auth-meta-sep" aria-hidden="true">·</span>
                <span>FASTAPI MEDIATED</span>
                <span className="auth-meta-sep" aria-hidden="true">·</span>
                <span>ORG-SCOPED RLS</span>
              </div>
            </div>
          </div>
        </div>
      </main>

      <PublicFooter />
    </div>
  );
};
