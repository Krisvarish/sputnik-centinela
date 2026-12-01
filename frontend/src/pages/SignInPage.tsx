import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Lock, Mail, ArrowRight, ShieldCheck, AlertCircle } from 'lucide-react';
import { PublicHeader } from '../components/PublicHeader';
import { PublicFooter } from '../components/PublicFooter';
import { Button } from '../components/ui/Button';
import { useAuth } from '../context/AuthContext';
import './AuthPages.css';

export const SignInPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const { signIn, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const redirectPath = (location.state as any)?.from?.pathname || '/workspace/overview';

  // If already signed in, redirect directly to workspace
  React.useEffect(() => {
    if (user) {
      navigate(redirectPath, { replace: true });
    }
  }, [user, navigate, redirectPath]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      const { error: signInError } = await signIn(email.trim(), password);
      if (signInError) {
        setError(signInError.message || 'Invalid email or password');
      } else {
        navigate(redirectPath, { replace: true });
      }
    } catch (err: any) {
      setError(err?.message || 'Authentication error');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="auth-page-wrapper">
      <PublicHeader />

      <main className="auth-main page-route-enter" role="main">
        <div className="auth-card">
          <div className="auth-card-header">
            <span className="auth-kicker mono">AUTHENTICATED WORKSPACE</span>
            <h1 className="auth-title font-editorial">Sign In to Centinela</h1>
            <p className="auth-subtitle">
              Enter your credentials to access your fleet, registered spacecraft, and mission telemetry.
            </p>
          </div>

          {error && (
            <div className="auth-error-banner mono" role="alert">
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          <form className="auth-form" onSubmit={handleSubmit}>
            <div className="auth-form-group">
              <label className="auth-label mono" htmlFor="auth-email">EMAIL ADDRESS</label>
              <div className="auth-input-wrapper">
                <Mail size={16} className="auth-input-icon" />
                <input
                  id="auth-email"
                  type="email"
                  required
                  className="auth-input mono"
                  placeholder="analyst@spaceforce.org"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
            </div>

            <div className="auth-form-group">
              <label className="auth-label mono" htmlFor="auth-password">PASSWORD</label>
              <div className="auth-input-wrapper">
                <Lock size={16} className="auth-input-icon" />
                <input
                  id="auth-password"
                  type="password"
                  required
                  className="auth-input mono"
                  placeholder="••••••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
            </div>

            <Button
              variant="navy"
              size="lg"
              type="submit"
              isLoading={isLoading}
              className="auth-submit-btn"
              icon={<ArrowRight size={18} />}
            >
              Sign In to Mission Workspace
            </Button>
          </form>

          <div className="auth-footer-nav mono">
            <span>Don't have an organization account?</span>
            <Link to="/signup" className="auth-link">
              Register new account
            </Link>
          </div>
        </div>
      </main>

      <PublicFooter />
    </div>
  );
};
