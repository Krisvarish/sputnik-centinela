import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Lock, Mail, ArrowRight, ShieldCheck, AlertCircle, CheckCircle } from 'lucide-react';
import { PublicHeader } from '../components/PublicHeader';
import { PublicFooter } from '../components/PublicFooter';
import { Button } from '../components/ui/Button';
import { useAuth } from '../context/AuthContext';
import './AuthPages.css';

export const SignUpPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState(false);

  const { signUp } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    if (password.length < 8) {
      setError('Password must be at least 8 characters');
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
    } catch (err: any) {
      setError(err?.message || 'Registration error');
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
            <span className="auth-kicker mono">NEW ACCOUNT REGISTRATION</span>
            <h1 className="auth-title font-editorial">Register Workspace Account</h1>
            <p className="auth-subtitle">
              Create your analyst credentials to begin tracking private spacecraft and team fleets.
            </p>
          </div>

          {error && (
            <div className="auth-error-banner mono" role="alert">
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          {success ? (
            <div className="auth-success-banner mono" role="status">
              <CheckCircle size={20} className="text-ok" />
              <div>
                <strong>Registration Submitted</strong>
                <p>If email confirmation is enabled for your Supabase project, check your inbox to confirm your account.</p>
              </div>
              <Button
                variant="primary"
                size="md"
                onClick={() => navigate('/signin')}
                className="mt-3"
              >
                Proceed to Sign In
              </Button>
            </div>
          ) : (
            <form className="auth-form" onSubmit={handleSubmit}>
              <div className="auth-form-group">
                <label className="auth-label mono" htmlFor="reg-email">EMAIL ADDRESS</label>
                <div className="auth-input-wrapper">
                  <Mail size={16} className="auth-input-icon" />
                  <input
                    id="reg-email"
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
                <label className="auth-label mono" htmlFor="reg-password">PASSWORD</label>
                <div className="auth-input-wrapper">
                  <Lock size={16} className="auth-input-icon" />
                  <input
                    id="reg-password"
                    type="password"
                    required
                    className="auth-input mono"
                    placeholder="At least 8 characters"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </div>
              </div>

              <div className="auth-form-group">
                <label className="auth-label mono" htmlFor="reg-confirm-password">CONFIRM PASSWORD</label>
                <div className="auth-input-wrapper">
                  <Lock size={16} className="auth-input-icon" />
                  <input
                    id="reg-confirm-password"
                    type="password"
                    required
                    className="auth-input mono"
                    placeholder="Repeat password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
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
                Create Account
              </Button>
            </form>
          )}

          <div className="auth-footer-nav mono">
            <span>Already registered?</span>
            <Link to="/signin" className="auth-link">
              Sign in to existing account
            </Link>
          </div>
        </div>
      </main>

      <PublicFooter />
    </div>
  );
};
