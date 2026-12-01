import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { SciencePage } from '../pages/SciencePage';

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ user: null, signOut: vi.fn() }),
}));

vi.mock('../context/FleetContext', () => ({
  useFleet: () => ({ watchlistIds: new Set<string>(), count: 0 }),
}));

vi.mock('../services/api', () => ({
  api: {
    fetchMeta: vi.fn(),
    fetchStats: vi.fn(),
    validateTle: vi.fn(),
  },
}));

import { api } from '../services/api';

describe('SciencePage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(api.fetchMeta).mockResolvedValue({
      model_version: 'sputnik-centinela-v3',
      generated_utc: '2026-10-04 13:20',
      n_satellites: 445,
      limitations:
        'Forecast intervals apply only to OK satellites with valid conformal baseline residuals.',
      evaluation: {
        split: '404 satellites evaluated with 31-day embargo on fresh split.',
        leo_altitude_skill_vs_persistence: {
          '+7d': '42% [12, 63]',
          '+14d': '59% [36, 74]',
          '+30d': '69% [46, 80]',
        },
        leo_altitude_ml_7d: 'MAE 0.204 -> 0.145 km (29% reduction vs ts30)',
        geo_inclination_skill_vs_persistence: {
          '+7d': '48% [2, 84]',
          '+14d': '63% [25, 90]',
          '+30d': '73% [39, 92]',
        },
        event_recall_injected: '100% from 0.25 m/s across regimes',
      },
    });
    vi.mocked(api.fetchStats).mockResolvedValue({
      total_satellites: 445,
      regimes: { LEO: 256, MEO: 64, GEO: 125 },
      status: { ok: 434, unsupported: 11 },
      satellites_with_events: 101,
      total_events: 340,
      model_version: 'sputnik-centinela-v3',
      generated_utc: '2026-10-04 13:20',
    });
  });

  it('renders monograph sections, live telemetry ledger, gating benchmarks, and limitations', async () => {
    render(
      <MemoryRouter>
        <SciencePage />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole('heading', { name: /How Sputnik Centinela Works/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /01 Purpose & Pipeline/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /06 TLE Validator/i })).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('445')).toBeInTheDocument();
      expect(screen.getByText(/256 LEO · 64 MEO · 125 GEO/i)).toBeInTheDocument();
      expect(screen.getByText(/sputnik-centinela-v3/i)).toBeInTheDocument();
      expect(screen.getByText('WGS-72 CONSTANTS & BRANCHING')).toBeInTheDocument();
      expect(screen.getByText('SPLIT-CONFORMAL & BURN RECALL')).toBeInTheDocument();
      expect(screen.getByText('100% from 0.25 m/s across regimes')).toBeInTheDocument();
      expect(screen.getByText('42% [12, 63]')).toBeInTheDocument();
      expect(
        screen.getByText(/MAE 0\.204 -> 0\.145 km \(29% reduction vs ts30\)/i),
      ).toBeInTheDocument();
      expect(
        screen.getByText(/Forecast intervals apply only to OK satellites with valid conformal baseline residuals/i),
      ).toBeInTheDocument();
    });
  });

  it('loads TLE presets and renders parsed WGS-72 elements on valid submission', async () => {
    vi.mocked(api.validateTle).mockResolvedValue({
      valid: true,
      norad_id: '39508',
      name: 'ABS 2',
      regime: 'GEO',
      a_km: 42164.18,
      alt_km: 35786.05,
      inc_deg: 0.0368,
      ecc: 0.00024,
      raan_deg: 84.12,
      argp_deg: 120.0,
      mean_anomaly_deg: 240.0,
      mean_motion_rev_day: 1.002702,
      bstar: -0.000012,
      epoch: '2026-10-03T12:00:00Z',
      notes: ['Deep-space SDP4 propagation required'],
    });

    render(
      <MemoryRouter>
        <SciencePage />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'ABS 2 (GEO)' }));

    const nameInput = screen.getByLabelText('SPACECRAFT IDENTIFIER') as HTMLInputElement;
    expect(nameInput.value).toBe('ABS 2');

    fireEvent.click(screen.getByRole('button', { name: /Parse & Validate TLE/i }));

    await waitFor(() => {
      expect(api.validateTle).toHaveBeenCalledTimes(1);
      expect(screen.getByText('PARSED SUCCESSFULLY')).toBeInTheDocument();
      expect(screen.getByText('39508')).toBeInTheDocument();
      expect(screen.getByText('42164.18 km')).toBeInTheDocument();
      expect(screen.getByText('35786.05 km')).toBeInTheDocument();
      expect(screen.getByText('0.0368°')).toBeInTheDocument();
      expect(screen.getByText('Deep-space SDP4 propagation required')).toBeInTheDocument();
    });
  });

  it('renders backend validation errors cleanly when TLE checksum fails', async () => {
    vi.mocked(api.validateTle).mockResolvedValue({
      valid: false,
      error: 'Modulo-10 checksum validation failed on Line 1',
    });

    render(
      <MemoryRouter>
        <SciencePage />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: /Parse & Validate TLE/i }));

    await waitFor(() => {
      expect(api.validateTle).toHaveBeenCalledTimes(1);
      expect(screen.getByText('INVALID TLE')).toBeInTheDocument();
      expect(
        screen.getByText(/Modulo-10 checksum validation failed on Line 1/),
      ).toBeInTheDocument();
    });
  });
});
