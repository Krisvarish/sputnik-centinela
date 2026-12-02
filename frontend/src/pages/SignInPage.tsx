import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Lock, Mail, ArrowRight, AlertCircle, Eye, EyeOff } from 'lucide-react';
import { AuthLayout } from '../components/AuthLayout';
import { Button } from '../components/ui/Button';
import { useAuth } from '../context/AuthContext';
import './AuthPages.css';

export const SignInPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const { signIn, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const redirectPath = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname || '/workspace/overview';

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
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Authentication error');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthLayout
      mode="signin"
      eyebrow="+ WORKSPACE ACCESS // SIGN IN"
      pageTitle="Mission Workspace Access"
      pageSubtitle="Authenticate to manage your organization fleet, register custom spacecraft, and inspect maneuver triage logs."
    >
      <div className="auth-card-header">
        <span className="auth-kicker mono">+ OPERATOR CREDENTIALS</span>
        <h2 className="auth-title font-editorial">Sign In to Centinela</h2>
        <p className="auth-subtitle">
          Enter your workspace email and password to open your telemetry session.
        </p>
      </div>

      {error && (
        <div className="auth-error-banner mono" role="alert">
          <AlertCircle size={16} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <form className="auth-form" onSubmit={handleSubmit}>
        <div className="auth-form-group">
          <label className="auth-label mono" htmlFor="auth-email">
            EMAIL ADDRESS
          </label>
          <div className="auth-input-wrapper">
            <Mail size={16} className="auth-input-icon" aria-hidden="true" />
            <input
              id="auth-email"
              type="email"
              autoComplete="email"
              required
              className="auth-input mono"
              placeholder="analyst@organization.org"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
        </div>

        <div className="auth-form-group">
          <label className="auth-label mono" htmlFor="auth-password">
            PASSWORD
          </label>
          <div className="auth-input-wrapper">
            <Lock size={16} className="auth-input-icon" aria-hidden="true" />
            <input
              id="auth-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              required
              className="auth-input has-toggle mono"
              placeholder="Enter password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button
              type="button"
              className="auth-password-toggle"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
            </button>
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
        <div className="auth-footer-row">
          <span>New to Sputnik Centinela?</span>
          <Link to="/signup" className="auth-link">
            Register new account
          </Link>
        </div>
        <div className="auth-footer-row">
          <span>No account yet?</span>
          <Link to="/workspace/fleet" className="auth-link">
            Use local browser watchlist
          </Link>
        </div>
      </div>
    </AuthLayout>
  );
};
