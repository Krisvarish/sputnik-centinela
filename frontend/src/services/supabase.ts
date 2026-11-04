import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { fetchRuntimeConfig } from './config';

let clientInstance: SupabaseClient | null = null;
let initPromise: Promise<SupabaseClient | null> | null = null;

export async function getSupabaseClient(): Promise<SupabaseClient | null> {
  if (clientInstance) return clientInstance;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      const config = await fetchRuntimeConfig();
      if (!config.supabase_url || !config.supabase_key) {
        console.warn('Supabase URL or Publishable Key is not configured. Auth features will run in offline mode.');
        return null;
      }
      clientInstance = createClient(config.supabase_url, config.supabase_key, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
        },
      });
      return clientInstance;
    } catch (e) {
      console.error('Failed to initialize Supabase client:', e);
      return null;
    }
  })();

  return initPromise;
}
