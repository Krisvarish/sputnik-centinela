import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react';
import { User, Session } from '@supabase/supabase-js';
import { getSupabaseClient } from '../services/supabase';
import { api } from '../services/api';
import { UserProfile } from '../types/models';

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  displayName: string;
  session: Session | null;
  token: string | null;
  isLoading: boolean;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signUp: (email: string, password: string) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
  updateDisplayName: (displayName: string) => Promise<UserProfile>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const loadBackendProfile = useCallback(async (accessToken: string | null) => {
    if (!accessToken) {
      setProfile(null);
      return;
    }
    try {
      const userProfile = await api.getMyProfile();
      setProfile(userProfile);
    } catch (err) {
      console.warn('Profile fetch notice:', err);
    }
  }, []);

  useEffect(() => {
    let isMounted = true;

    async function initAuth() {
      try {
        const supabase = await getSupabaseClient();
        if (!supabase) {
          if (isMounted) setIsLoading(false);
          return;
        }

        const { data: { session: initialSession } } = await supabase.auth.getSession();
        if (isMounted) {
          setSession(initialSession);
          setUser(initialSession?.user ?? null);
          const accessToken = initialSession?.access_token ?? null;
          setToken(accessToken);
          api.setToken(accessToken);
          setIsLoading(false);
          void loadBackendProfile(accessToken);
        }

        const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, currentSession) => {
          if (!isMounted) return;
          setSession(currentSession);
          setUser(currentSession?.user ?? null);
          const currentToken = currentSession?.access_token ?? null;
          setToken(currentToken);
          api.setToken(currentToken);
          setIsLoading(false);
          void loadBackendProfile(currentToken);
        });

        return () => {
          subscription.unsubscribe();
        };
      } catch (err) {
        console.warn('Auth initialization notice:', err);
        if (isMounted) setIsLoading(false);
      }
    }

    initAuth();

    return () => {
      isMounted = false;
    };
  }, [loadBackendProfile]);

  const signIn = useCallback(async (email: string, password: string) => {
    const supabase = await getSupabaseClient();
    if (!supabase) {
      return { error: new Error('Supabase client is not configured') };
    }
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return { error: error ? new Error(error.message) : null };
  }, []);

  const signUp = useCallback(async (email: string, password: string) => {
    const supabase = await getSupabaseClient();
    if (!supabase) {
      return { error: new Error('Supabase client is not configured') };
    }
    const { error } = await supabase.auth.signUp({ email, password });
    return { error: error ? new Error(error.message) : null };
  }, []);

  const signOut = useCallback(async () => {
    const supabase = await getSupabaseClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
    setUser(null);
    setProfile(null);
    setSession(null);
    setToken(null);
    api.setToken(null);
  }, []);

  const updateDisplayName = useCallback(async (newDisplayName: string) => {
    const updated = await api.updateMyProfile({ display_name: newDisplayName });
    setProfile(updated);

    try {
      const supabase = await getSupabaseClient();
      if (supabase) {
        const { data } = await supabase.auth.updateUser({
          data: { display_name: updated.display_name },
        });
        if (data?.user) {
          setUser(data.user);
        }
      }
    } catch {
      // Backend UserProfile remains authoritative even if Supabase metadata sync fails
    }

    return updated;
  }, []);

  const displayName = useMemo(() => {
    const backendName = profile?.display_name?.trim();
    if (backendName) return backendName;
    const metaName =
      typeof user?.user_metadata?.display_name === 'string'
        ? user.user_metadata.display_name.trim()
        : '';
    if (metaName) return metaName;
    return user?.email?.split('@')[0] || 'Mission Operator';
  }, [profile, user]);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        displayName,
        session,
        token,
        isLoading,
        signIn,
        signUp,
        signOut,
        updateDisplayName,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
