import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fetchRuntimeConfig } from '../services/config';

describe('RuntimeConfig Service', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('fetches public configuration from backend without secrets', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        supabase_url: 'https://test-project.supabase.co',
        supabase_key: 'sb_publishable_test_key_123',
        app_name: 'Sputnik Centinela',
        app_version: '3.1.0',
        environment: 'production',
        worker_enabled: false,
      }),
    });
    global.fetch = fetchMock;

    const config = await fetchRuntimeConfig();
    expect(config.supabase_url).toBe('https://test-project.supabase.co');
    expect(config.supabase_key).toBe('sb_publishable_test_key_123');
    expect(config.worker_enabled).toBe(false);

    // Verify no secret leakage
    const dumped = JSON.stringify(config);
    expect(dumped).not.toContain('service_role');
    expect(dumped).not.toContain('secret');
    expect(dumped).not.toContain('password');
    expect(dumped).not.toContain('database_url');
  });
});
