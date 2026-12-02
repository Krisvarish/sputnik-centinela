import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { MyFleetPage } from '../pages/workspace/MyFleetPage';

const mockRemoveFromWatchlist = vi.fn();

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: { email: 'kris@centinela.space' },
    signOut: vi.fn(),
  }),
}));

vi.mock('../context/FleetContext', () => ({
  useFleet: () => ({
    watchlistIds: new Set(['39508', '25544']),
    removeFromWatchlist: mockRemoveFromWatchlist,
    count: 2,
  }),
}));

vi.mock('../services/config', () => ({
  fetchRuntimeConfig: vi.fn().mockResolvedValue({ worker_enabled: false }),
}));

vi.mock('../services/api', () => ({
  api: {
    getSatelliteDetail: vi.fn(),
    listSpacecraft: vi.fn().mockResolvedValue([]),
    exportFleetReport: vi.fn().mockResolvedValue({}),
  },
}));

import { api } from '../services/api';

describe('MyFleetPage 4-Tab Functional Console', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(api.getSatelliteDetail).mockImplementation(async (id: string) => {
      if (id === '39508') {
        return {
          id: '39508',
          norad_id: '39508',
          name: 'ABS 2',
          regime: 'GEO',
          status: 'ok',
          stale: false,
          last_a_km: 42165.8,
          last_alt_km: 35787.7,
          last_inc_deg: 0.04,
          last_ecc: 0.0002,
          history: [],
          events: [
            {
              id: 'ev-1',
              kind: 'orbit raise',
              z: 7.4,
              confirmed: true,
              note: '',
              date: '2026-10-02',
              prev_obs_date: '2026-10-01',
              delta_a_km: 1.45,
              delta_inc_deg: 0,
              dv_ms: 0.05,
            },
          ],
        };
      }
      return {
        id: '25544',
        norad_id: '25544',
        name: 'ISS (ZARYA)',
        regime: 'LEO',
        status: 'ok',
        stale: true,
        last_a_km: 6798.1,
        last_alt_km: 420.0,
        last_inc_deg: 51.64,
        last_ecc: 0.0004,
        history: [],
        events: [
          {
            id: 'ev-2',
            kind: 'orbit lowering',
            z: 5.9,
            confirmed: false,
            note: 'pending',
            date: '2026-09-28',
            prev_obs_date: '2026-09-27',
            delta_a_km: -0.92,
            delta_inc_deg: 0,
            dv_ms: 0.52,
          },
        ],
      };
    });
  });

  it('computes real telemetry health and switches cleanly across Overview, Spacecraft, Events, and Imports tabs', async () => {
    render(
      <MemoryRouter initialEntries={['/workspace/fleet']}>
        <MyFleetPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getAllByText('ABS 2').length).toBeGreaterThan(0);
    });

    // Real telemetry health: 1 fresh, 1 stale -> 50% (never hardcoded 98.1%)
    expect(screen.getByText('50%')).toBeInTheDocument();
    expect(screen.getByText('1 stale or limited')).toBeInTheDocument();
    expect(screen.queryByText('98.1%')).not.toBeInTheDocument();

    // Overview shows both Active Fleet Watchlist & Fleet Maneuver Activity with direct links
    expect(screen.getByText('Active Fleet Watchlist')).toBeInTheDocument();
    expect(screen.getByText('Fleet Maneuver Activity')).toBeInTheDocument();
    expect(screen.getByText('+1.45 km Δa')).toBeInTheDocument();

    // Switch to Spacecraft tab -> filterable table
    fireEvent.click(screen.getByRole('tab', { name: /Spacecraft \(2\)/i }));
    expect(screen.getByLabelText('Fleet spacecraft roster')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'GEO' }));
    expect(screen.getByText('ABS 2')).toBeInTheDocument();
    expect(screen.queryByText('ISS (ZARYA)')).not.toBeInTheDocument();

    // Switch to Events tab -> fleet maneuvers with Confirmed filter
    fireEvent.click(screen.getByRole('tab', { name: /Events \(2\)/i }));
    expect(screen.getByText('Detected Fleet Maneuvers')).toBeInTheDocument();
    expect(screen.getByText('-0.92 km Δa')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Confirmed \(1\)/i }));
    expect(screen.getByText('+1.45 km Δa')).toBeInTheDocument();
    expect(screen.queryByText('-0.92 km Δa')).not.toBeInTheDocument();

    // Switch to Imports tab -> inline ingestion posture and data operations
    fireEvent.click(screen.getByRole('tab', { name: /Imports \(0\)/i }));
    expect(screen.getByText(/EPHEMERIS INGESTION: INLINE MODE ACTIVE/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Open Data Operations/i })).toBeInTheDocument();
  });
});
