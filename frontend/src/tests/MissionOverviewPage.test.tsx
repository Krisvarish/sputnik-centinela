import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { MissionOverviewPage } from '../pages/workspace/MissionOverviewPage';

const mockUseAuth = vi.fn();
const mockUseFleet = vi.fn();

vi.mock('../context/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('../context/FleetContext', () => ({
  useFleet: () => mockUseFleet(),
}));

vi.mock('../services/api', () => ({
  api: {
    listOrganizations: vi.fn(),
    listSpacecraft: vi.fn(),
    fetchEvents: vi.fn(),
    fetchStats: vi.fn(),
    getSatelliteDetail: vi.fn(),
  },
}));

import { api } from '../services/api';

describe('MissionOverviewPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAuth.mockReturnValue({
      user: { email: 'kris@centinela.space' },
      signOut: vi.fn(),
    });
    mockUseFleet.mockReturnValue({
      watchlistIds: new Set(['39508']),
      count: 1,
    });
    vi.mocked(api.listOrganizations).mockResolvedValue([
      { id: 'org-1', name: 'Centinela Ops', slug: 'centinela-ops', created_at: '2026-10-01' },
    ]);
    vi.mocked(api.listSpacecraft).mockResolvedValue([]);
    vi.mocked(api.fetchStats).mockResolvedValue({
      total_satellites: 445,
      regimes: { LEO: 256, MEO: 64, GEO: 125 },
      status: { ok: 434, unsupported: 11 },
      satellites_with_events: 101,
      total_events: 340,
      model_version: 'sputnik-centinela-v3',
      generated_utc: '2026-10-04 13:20',
    });
    vi.mocked(api.fetchEvents).mockResolvedValue([
      {
        id: '35943-2026-10-02',
        kind: 'orbit raise',
        z: 6.8,
        confirmed: false,
        note: 'unconfirmed',
        date: '2026-10-02',
        prev_obs_date: '2026-10-01',
        delta_a_km: 1.91,
        delta_inc_deg: 0.0,
        dv_ms: 0.07,
        norad_id: '35943',
        name: 'COMSATBW-1',
        regime: 'GEO',
      },
      {
        id: '100270-2026-10-01',
        kind: 'inclination change',
        z: 14.9,
        confirmed: true,
        note: '',
        date: '2026-10-01',
        prev_obs_date: '2026-09-30',
        delta_a_km: 0.0,
        delta_inc_deg: 0.025,
        dv_ms: 1.34,
        norad_id: '100270',
        name: 'QZS-7',
        regime: 'GEO',
      },
    ]);
    vi.mocked(api.getSatelliteDetail).mockResolvedValue({
      id: '39508',
      norad_id: '39508',
      name: 'ABS 2',
      regime: 'GEO',
      status: 'ok',
      last_a_km: 42165.8,
      last_alt_km: 35787.7,
      last_inc_deg: 0.04,
      last_ecc: 0.0002,
      history: [],
      events: [{ id: 'e1', kind: 'orbit raise', z: 5.2, confirmed: true, note: '', date: '2026-10-01', delta_a_km: 0.8, delta_inc_deg: 0, dv_ms: 0.03 }],
    });
  });

  it('renders structured surveillance events, real catalog event count, and direct satellite links', async () => {
    render(
      <MemoryRouter initialEntries={['/workspace/overview']}>
        <MissionOverviewPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('COMSATBW-1')).toBeInTheDocument();
    });

    // Welcome banner shows authenticated posture + org name
    expect(screen.getByText('AUTHENTICATED CONSOLE')).toBeInTheDocument();
    expect(screen.getByText('1 (Centinela Ops)')).toBeInTheDocument();

    // Real total maneuver count from stats instead of capped list length
    expect(screen.getByText('340')).toBeInTheDocument();
    expect(screen.getByText(/Across 101 active spacecraft/i)).toBeInTheDocument();

    // Left panel shows watchlisted spacecraft linking directly to /satellite/39508
    const absLink = screen.getByRole('link', { name: /ABS 2/i });
    expect(absLink).toHaveAttribute('href', '/satellite/39508');

    // Right panel shows structured surveillance event telemetry and direct link
    const comsatLink = screen.getByRole('link', { name: /COMSATBW-1/i });
    expect(comsatLink).toHaveAttribute('href', '/satellite/35943');
    expect(screen.getByText('+1.91 km Δa')).toBeInTheDocument();
    expect(screen.getByText(/\+0.025° Δi/)).toBeInTheDocument();

    // Filter to Confirmed events only
    fireEvent.click(screen.getByRole('button', { name: /Confirmed \(1\)/i }));
    expect(screen.queryByText('COMSATBW-1')).not.toBeInTheDocument();
    expect(screen.getByText('QZS-7')).toBeInTheDocument();
  });

  it('shows honest local preview posture when user is not signed in', async () => {
    mockUseAuth.mockReturnValue({ user: null, signOut: vi.fn() });

    render(
      <MemoryRouter initialEntries={['/workspace/overview']}>
        <MissionOverviewPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('LOCAL WORKSPACE PREVIEW')).toBeInTheDocument();
    });
    expect(screen.getAllByRole('button', { name: /Sign In/i }).length).toBeGreaterThanOrEqual(1);
    expect(api.listOrganizations).not.toHaveBeenCalled();
    expect(api.listSpacecraft).not.toHaveBeenCalled();
  });

  it('displays custom username after Welcome when configured', async () => {
    mockUseAuth.mockReturnValue({
      user: { id: 'user-1', email: 'kris@centinela.space' },
      displayName: 'Commander Kris',
      profile: { id: 'user-1', email: 'kris@centinela.space', display_name: 'Commander Kris' },
      signOut: vi.fn(),
    });

    render(
      <MemoryRouter initialEntries={['/workspace/overview']}>
        <MissionOverviewPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Welcome, Commander Kris')).toBeInTheDocument();
    });
  });
});
