import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getSupabaseClient } from '../services/supabase';
import { Skeleton } from '../components/ui/Skeleton';
import { ErrorState } from '../components/ui/ErrorState';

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
      } catch (err: any) {
        setError(err?.message || 'Error processing authentication callback');
      }
    }

    processCallback();
  }, [navigate]);

  return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh', padding: '2rem' }}>
      {error ? (
        <ErrorState
          title="Authentication Callback Failed"
          message={error}
          onRetry={() => navigate('/signin')}
        />
      ) : (
        <div style={{ maxWidth: '400px', width: '100%', display: 'flex', flexDirection: 'column', gap: '1rem', textAlign: 'center' }}>
          <h3 className="font-editorial">Authenticating Session...</h3>
          <Skeleton height="2rem" />
          <Skeleton height="1rem" width="60%" />
        </div>
      )}
    </div>
  );
};
