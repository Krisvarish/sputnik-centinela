import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { App } from '../App';

describe('App Bootstrap and Public Experience', () => {
  it('renders application with brand wordmark and hero headline', async () => {
    // Mock fetch for stats and meta
    global.fetch = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/config')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({
            supabase_url: 'https://mock.supabase.co',
            supabase_key: 'mock-key',
            app_version: '3.1.0',
            worker_enabled: false,
          }),
        });
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        json: async () => ({
          total_satellites: 445,
          regimes: { LEO: 256, GEO: 125, MEO: 64 },
          status: { ok: 434, unsupported: 11 },
          satellites_with_events: 101,
          total_events: 340,
        }),
      });
    });

    render(<App />);

    // Brand wordmark appears in header and footer
    expect(screen.getAllByText('Sputnik').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Centinela').length).toBeGreaterThanOrEqual(1);

    // Hero title
    expect(
      screen.getByText(/Precision trajectory forecasting and maneuver intelligence/i)
    ).toBeInTheDocument();

    // The two main entry pathways exist as prominent headings
    expect(
      screen.getByRole('heading', { name: /Explore & Analyse/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /^My Satellites$/i })
    ).toBeInTheDocument();
  });
});
