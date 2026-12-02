import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getSupabaseClient } from '../services/supabase';
import { PublicHeader } from '../components/PublicHeader';
import { PublicFooter } from '../components/PublicFooter';
import { Skeleton } from '../components/ui/Skeleton';
import { ErrorState } from '../components/ui/ErrorState';
import './AuthPages.css';

export const AuthCallbackPage: React.FC = () => {
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    async function processCallback() {
      try {
        const supabase = await getSupabaseClient();
        if (!supabase) {
          navigate('/signin', { replace: true });
          return;
        }

        const { data, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) {
          setError(sessionError.message);
        } else if (data.session) {
          navigate('/workspace/overview', { replace: true });
        } else {
          navigate('/signin', { replace: true });
        }
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Error processing authentication callback');
      }
    }

    processCallback();
  }, [navigate]);

  return (
    <div className="auth-page-wrapper">
      <PublicHeader theme="paper" />

      <main className="auth-callback-main page-route-enter" role="main">
        <div className="auth-callback-card">
          {error ? (
            <ErrorState
              title="Authentication Callback Failed"
              message={error}
              onRetry={() => navigate('/signin')}
            />
          ) : (
            <>
              <span className="auth-callback-kicker mono">+ SESSION HANDSHAKE</span>
              <h1 className="auth-title font-editorial">Authenticating Session</h1>
              <p className="auth-subtitle">
                Verifying your workspace token and loading organization context.
              </p>
              <Skeleton height="2rem" />
              <Skeleton height="1rem" width="60%" />
            </>
          )}
        </div>
      </main>

      <PublicFooter />
    </div>
  );
};
