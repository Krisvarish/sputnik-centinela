import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { PublicHeader } from './PublicHeader';
import { PublicFooter } from './PublicFooter';

interface AuthLayoutProps {
  mode: 'signin' | 'signup';
  kicker: string;
  children: React.ReactNode;
}

export const AuthLayout: React.FC<AuthLayoutProps> = ({
  mode,
  kicker,
  children,
}) => {
  return (
    <div className="auth-page-wrapper">
      <PublicHeader theme="paper" />

      <main className="auth-main page-route-enter" role="main">
        <div className="auth-shell">
          <div className="auth-top-bar mono">
            <span className="auth-top-kicker">{kicker}</span>
            <Link to="/catalog" className="auth-back-link">
              <ArrowLeft size={13} aria-hidden="true" />
              <span>Catalogue</span>
            </Link>
          </div>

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
            <span>ORG-SCOPED WORKSPACE</span>
            <span className="auth-meta-sep" aria-hidden="true">·</span>
            <span>PUBLIC CATALOGUE OPEN</span>
          </div>
        </div>
      </main>

      <PublicFooter />
    </div>
  );
};
