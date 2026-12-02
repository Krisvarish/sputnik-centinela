import { describe, it, expect, vi, beforeEach } from 'vitest';
import { api } from '../services/api';

describe('ApiClient Adapter', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    api.setToken(null);
  });

  it('injects Authorization Bearer header when token is set', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ id: 'item-1' }),
    });
    global.fetch = fetchMock;

    api.setToken('test-supabase-jwt-token-12345');
    await api.getFleet();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/v1/fleet');
    expect(options.headers).toBeDefined();
    expect(options.headers['Authorization']).toBe('Bearer test-supabase-jwt-token-12345');
  });

  it('omits Authorization header when no token is present', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ total_satellites: 445 }),
    });
    global.fetch = fetchMock;

    api.setToken(null);
    await api.fetchStats();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, options] = fetchMock.mock.calls[0];
    expect(options.headers['Authorization']).toBeUndefined();
  });

  it('handles 503 worker disabled error and exposes backend detail message', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 503,
      statusText: 'Service Unavailable',
      json: async () => ({
        detail: 'Background worker processing is disabled on this tier. Orbital data imports cannot be queued.',
      }),
    });
    global.fetch = fetchMock;

    const file = new File(['1 25544U...'], 'tle.txt', { type: 'text/plain' });
    await expect(api.uploadHistoricalData('sc-123', file)).rejects.toThrow(
      'Background worker processing is disabled on this tier. Orbital data imports cannot be queued.'
    );
  });

  it('preserves 401/404 errors from /api/v1/satellites without falling back to legacy /api/satellite', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      statusText: 'Unauthorized',
      json: async () => ({
        detail: 'Authentication required to view private spacecraft data',
      }),
    });
    global.fetch = fetchMock;

    await expect(api.getSatelliteDetail('sc-private-uuid')).rejects.toThrow(
      'Authentication required to view private spacecraft data'
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/satellites/sc-private-uuid');
  });
});
