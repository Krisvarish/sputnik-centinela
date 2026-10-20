import { RuntimeConfig } from '../types/auth';

let cachedConfig: RuntimeConfig | null = null;

export async function fetchRuntimeConfig(): Promise<RuntimeConfig> {
  if (cachedConfig) {
    return cachedConfig;
  }

  // Check if build-time VITE env vars are available
  const envUrl = import.meta.env.VITE_SUPABASE_URL || '';
  const envKey = import.meta.env.VITE_SUPABASE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY || '';

  try {
    const res = await fetch('/api/v1/config/public');
    if (res.ok) {
      const data = await res.json();
      cachedConfig = {
        supabase_url: data.supabase_url || envUrl,
        supabase_key: data.supabase_key || envKey,
        app_name: data.app_name || 'Sputnik Centinela',
        app_version: data.app_version || '3.1.0',
        environment: data.environment || 'production',
        worker_enabled: data.worker_enabled !== false,
      };
      return cachedConfig;
    }
  } catch (err) {
    console.warn('Failed to fetch /api/v1/config/public, attempting legacy /api/config', err);
  }

  try {
    const res = await fetch('/api/config');
    if (res.ok) {
      const data = await res.json();
      cachedConfig = {
        supabase_url: data.supabase_url || envUrl,
        supabase_key: data.supabase_key || envKey,
        app_name: data.app_name || 'Sputnik Centinela',
        app_version: data.app_version || '3.1.0',
        environment: data.environment || 'production',
        worker_enabled: data.worker_enabled !== false,
      };
      return cachedConfig;
    }
  } catch (err) {
    console.warn('Failed to fetch runtime config from backend, using environment defaults', err);
  }

  // Fallback to build-time vars or defaults
  cachedConfig = {
    supabase_url: envUrl,
    supabase_key: envKey,
    app_name: 'Sputnik Centinela',
    app_version: '3.1.0',
    environment: 'production',
    worker_enabled: false,
  };
  return cachedConfig;
}
