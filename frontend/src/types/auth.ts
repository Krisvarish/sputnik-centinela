import { User, Session } from '@supabase/supabase-js';

export interface AuthState {
  user: User | null;
  session: Session | null;
  isLoading: boolean;
  token: string | null;
}

export interface RuntimeConfig {
  supabase_url: string;
  supabase_key: string;
  app_name?: string;
  app_version?: string;
  environment?: string;
  worker_enabled?: boolean;
}
