import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Lock, Mail, ArrowRight, AlertCircle, CheckCircle, Eye, EyeOff, Check } from 'lucide-react';
import { AuthLayout } from '../components/AuthLayout';
import { Button } from '../components/ui/Button';
import { useAuth } from '../context/AuthContext';
import './AuthPages.css';

export const SignUpPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState(false);

  const { signUp } = useAuth();
  const navigate = useNavigate();

  const meetsLength = password.length >= 8;
  const passwordsMatch = password.length > 0 && password === confirmPassword;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError('Password must be at least 8 characters');
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    setIsLoading(true);
    try {
      const { error: signUpError } = await signUp(email.trim(), password);
      if (signUpError) {
        setError(signUpError.message || 'Registration failed');
      } else {
        setSuccess(true);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Registration error');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthLayout
      mode="signup"
      eyebrow="+ WORKSPACE ACCESS // REGISTER"
      pageTitle="Register Workspace Account"
      pageSubtitle="Create operator credentials to organize private spacecraft fleets, sync watchlists, and collaborate with your team."
    >
      <div className="auth-card-header">
        <span className="auth-kicker mono">+ NEW OPERATOR CREDENTIALS</span>
        <h2 className="auth-title font-editorial">Create Centinela Account</h2>
        <p className="auth-subtitle">
          If your email was invited to an organization, your memberships reconcile automatically on first login.
        </p>
      </div>

      {error && (
        <div className="auth-error-banner mono" role="alert">
          <AlertCircle size={16} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {success ? (
        <div className="auth-success-banner mono" role="status">
          <div className="auth-success-header">
            <CheckCircle size={20} aria-hidden="true" />
            <strong>Registration Submitted</strong>
          </div>
          <p>
            If email confirmation is enabled for your Supabase project, check your inbox to verify your address before signing in.
          </p>
          <Button
            variant="navy"
            size="md"
            onClick={() => navigate('/signin')}
            icon={<ArrowRight size={16} />}
          >
            Proceed to Sign In
          </Button>
        </div>
      ) : (
        <form className="auth-form" onSubmit={handleSubmit}>
          <div className="auth-form-group">
            <label className="auth-label mono" htmlFor="reg-email">
              EMAIL ADDRESS
            </label>
            <div className="auth-input-wrapper">
              <Mail size={16} className="auth-input-icon" aria-hidden="true" />
              <input
                id="reg-email"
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
            <label className="auth-label mono" htmlFor="reg-password">
              PASSWORD
            </label>
            <div className="auth-input-wrapper">
              <Lock size={16} className="auth-input-icon" aria-hidden="true" />
              <input
                id="reg-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                required
                className="auth-input has-toggle mono"
                placeholder="At least 8 characters"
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

          <div className="auth-form-group">
            <label className="auth-label mono" htmlFor="reg-confirm-password">
              CONFIRM PASSWORD
            </label>
            <div className="auth-input-wrapper">
              <Lock size={16} className="auth-input-icon" aria-hidden="true" />
              <input
                id="reg-confirm-password"
                type={showConfirmPassword ? 'text' : 'password'}
                autoComplete="new-password"
                required
                className="auth-input has-toggle mono"
                placeholder="Repeat password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
              <button
                type="button"
                className="auth-password-toggle"
                onClick={() => setShowConfirmPassword((prev) => !prev)}
                aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
              >
                {showConfirmPassword ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
              </button>
            </div>
          </div>

          <div className="auth-requirements-row mono" aria-live="polite">
            <span className={`auth-req-pill ${meetsLength ? 'is-met' : ''}`}>
              <Check size={12} aria-hidden="true" />
              <span>8+ characters</span>
            </span>
            <span className={`auth-req-pill ${passwordsMatch ? 'is-met' : ''}`}>
              <Check size={12} aria-hidden="true" />
              <span>Passwords match</span>
            </span>
          </div>

          <Button
            variant="navy"
            size="lg"
            type="submit"
            isLoading={isLoading}
            className="auth-submit-btn"
            icon={<ArrowRight size={18} />}
          >
            Create Workspace Account
          </Button>
        </form>
      )}

      <div className="auth-footer-nav mono">
        <div className="auth-footer-row">
          <span>Already registered?</span>
          <Link to="/signin" className="auth-link">
            Sign in to existing account
          </Link>
        </div>
        <div className="auth-footer-row">
          <span>Exploring public orbits?</span>
          <Link to="/workspace/fleet" className="auth-link">
            Use local browser watchlist
          </Link>
        </div>
      </div>
    </AuthLayout>
  );
};
