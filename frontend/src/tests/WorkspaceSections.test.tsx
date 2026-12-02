import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { MySpacecraftPage } from '../pages/workspace/MySpacecraftPage';
import { MyEventsPage } from '../pages/workspace/MyEventsPage';
import { DataOperationsPage } from '../pages/workspace/DataOperationsPage';
import { WorkspaceSettingsPage } from '../pages/workspace/WorkspaceSettingsPage';
import { SatelliteProfilePage } from '../pages/SatelliteProfilePage';

const mockUseAuth = vi.fn();
const mockUseFleet = vi.fn();

vi.mock('../context/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('../context/FleetContext', () => ({
  useFleet: () => mockUseFleet(),
}));

vi.mock('../services/config', () => ({
  fetchRuntimeConfig: vi.fn().mockResolvedValue({ worker_enabled: false }),
}));

vi.mock('../services/api', () => ({
  api: {
    listSpacecraft: vi.fn(),
    listOrganizations: vi.fn(),
    listOrganizationMembers: vi.fn(),
    createOrganization: vi.fn(),
    updateSpacecraft: vi.fn(),
    deleteSpacecraft: vi.fn(),
    fetchEvents: vi.fn(),
    acknowledgeEvent: vi.fn(),
    updateEventReview: vi.fn(),
    uploadHistoricalData: vi.fn(),
    getMyProfile: vi.fn(),
    updateMyProfile: vi.fn(),
    getSatelliteDetail: vi.fn(),
    getSatelliteTrajectory: vi.fn(),
  },
}));

import { api } from '../services/api';

describe('Workspace Sections (Spacecraft, Events, Operations, Settings)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAuth.mockReturnValue({
      user: { id: 'user-1', email: 'kris@centinela.space' },
      signOut: vi.fn(),
    });
    mockUseFleet.mockReturnValue({
      watchlistIds: new Set(['39508']),
      count: 1,
    });
  });

  it('MySpacecraftPage avoids 401 when signed out and supports edit/cross-links when signed in', async () => {
    mockUseAuth.mockReturnValue({ user: null, signOut: vi.fn() });

    const { unmount } = render(
      <MemoryRouter initialEntries={['/workspace/spacecraft']}>
        <MySpacecraftPage />
      </MemoryRouter>
    );

    expect(screen.getByText(/Sign In Required for Proprietary Assets/i)).toBeInTheDocument();
    expect(api.listSpacecraft).not.toHaveBeenCalled();
    unmount();

    mockUseAuth.mockReturnValue({
      user: { id: 'user-1', email: 'kris@centinela.space' },
      signOut: vi.fn(),
    });

    vi.mocked(api.listOrganizations).mockResolvedValue([
      { id: 'org-1', name: 'Centinela Ops', slug: 'centinela-ops', created_at: '2026-10-01' },
    ]);
    vi.mocked(api.listSpacecraft).mockResolvedValue([
      {
        id: 'sc-1',
        org_id: 'org-1',
        name: 'CENTINELA-1',
        custom_id: 'SC-01',
        norad_id: 39508,
        regime: 'GEO',
        status: 'active',
        created_at: '2026-10-05',
      },
    ]);
    vi.mocked(api.updateSpacecraft).mockResolvedValue({} as any);

    render(
      <MemoryRouter initialEntries={['/workspace/spacecraft']}>
        <MySpacecraftPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('CENTINELA-1')).toBeInTheDocument();
    });

    expect(screen.getByRole('link', { name: /Dossier/i })).toHaveAttribute('href', '/satellite/sc-1');
    expect(screen.getByRole('link', { name: /Ephemeris/i })).toHaveAttribute(
      'href',
      '/workspace/operations?spacecraft=sc-1'
    );

    fireEvent.click(screen.getByRole('button', { name: /Edit CENTINELA-1/i }));
    fireEvent.click(screen.getByRole('button', { name: /Save Changes/i }));

    await waitFor(() => {
      expect(api.updateSpacecraft).toHaveBeenCalledWith('sc-1', expect.objectContaining({ name: 'CENTINELA-1' }));
    });
  });

  it('MyEventsPage filters by scope/status and hides Ack/Dismiss on synthetic catalog events', async () => {
    vi.mocked(api.fetchEvents).mockResolvedValue([
      {
        id: '39508-2026-10-02',
        kind: 'orbit raise',
        z: 7.1,
        confirmed: true,
        note: '',
        date: '2026-10-02',
        prev_obs_date: '2026-10-01',
        delta_a_km: 1.5,
        delta_inc_deg: 0,
        dv_ms: 0.05,
        norad_id: '39508',
        name: 'ABS 2',
        regime: 'GEO',
      },
      {
        id: '123e4567-e89b-12d3-a456-426614174000',
        kind: 'orbit lowering',
        z: 6.2,
        confirmed: false,
        note: 'private burn',
        date: '2026-10-03',
        prev_obs_date: '2026-10-02',
        delta_a_km: -0.8,
        delta_inc_deg: 0,
        dv_ms: 0.41,
        norad_id: '99999',
        name: 'PRIVATE-SAT',
        regime: 'LEO',
      },
    ]);

    render(
      <MemoryRouter initialEntries={['/workspace/events']}>
        <MyEventsPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('ABS 2')).toBeInTheDocument();
    });

    // Only the UUID-backed event renders Ack/Dismiss controls
    expect(screen.getAllByRole('button', { name: /Ack/i })).toHaveLength(1);

    // Filter to My Fleet -> only ABS 2 (39508) remains
    fireEvent.click(screen.getByRole('button', { name: 'My Fleet' }));
    expect(screen.getByText('ABS 2')).toBeInTheDocument();
    expect(screen.queryByText('PRIVATE-SAT')).not.toBeInTheDocument();
  });

  it('DataOperationsPage preselects ?spacecraft= and exposes active synchronous tools', async () => {
    vi.mocked(api.listSpacecraft).mockResolvedValue([
      { id: 'sc-1', org_id: 'org-1', name: 'ALPHA', regime: 'LEO', status: 'active', created_at: '2026-10-05' },
      { id: 'sc-2', org_id: 'org-1', name: 'BETA', regime: 'GEO', status: 'active', created_at: '2026-10-05' },
    ]);

    render(
      <MemoryRouter initialEntries={['/workspace/operations?spacecraft=sc-2']}>
        <DataOperationsPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByDisplayValue('BETA (GEO)')).toBeInTheDocument();
    });

    expect(screen.getByText(/DIRECT INGESTION ACTIVE/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Validate Single TLE/i })).toHaveAttribute('href', '/science');
    expect(screen.getByRole('link', { name: /Export Tracked Fleet Dossier/i })).toHaveAttribute(
      'href',
      '/workspace/fleet'
    );
    expect(screen.getByRole('button', { name: /Sample TLE/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Sample CSV/i })).toBeInTheDocument();

    // Simulate uploading a truncated TLE file
    vi.mocked(api.uploadHistoricalData).mockResolvedValueOnce({
      id: 'imp-1',
      org_id: 'org-1',
      spacecraft_id: 'sc-2',
      storage_key: 'k',
      original_filename: 'bad.tle',
      file_size_bytes: 22,
      declared_format: 'auto',
      status: 'failed',
      error_message: 'TLE parse error at line 1: TLE lines must each be 69 characters long (got 11 and 10)',
      submitted_at: '2026-12-02T00:00:00Z',
    });

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const badFile = new File(['1 25544U...\n2 25544...'], 'bad.tle', { type: 'text/plain' });
    fireEvent.change(fileInput, { target: { files: [badFile] } });
    fireEvent.submit(fileInput.closest('form') as HTMLFormElement);

    await waitFor(() => {
      expect(screen.getByText(/Import Processing Failed/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/full 69-character fixed-width Line 1 and Line 2/i)).toBeInTheDocument();
  });

  it('WorkspaceSettingsPage shows honest preview posture when signed out and loads org members when signed in', async () => {
    mockUseAuth.mockReturnValue({ user: null, signOut: vi.fn() });

    const { unmount } = render(
      <MemoryRouter initialEntries={['/workspace/settings']}>
        <WorkspaceSettingsPage />
      </MemoryRouter>
    );

    expect(screen.getByText('Not signed in (Local Preview)')).toBeInTheDocument();
    expect(screen.queryByText('operator@centinela.org')).not.toBeInTheDocument();
    unmount();

    mockUseAuth.mockReturnValue({
      user: { id: 'user-1', email: 'kris@centinela.space' },
      signOut: vi.fn(),
    });

    vi.mocked(api.listOrganizations).mockResolvedValue([
      { id: 'org-1', name: 'Centinela Ops', slug: 'centinela-ops', created_at: '2026-10-01' },
    ]);
    vi.mocked(api.listOrganizationMembers).mockResolvedValue([
      { id: 'm-1', org_id: 'org-1', user_id: 'user-12345678', role: 'owner', status: 'active' },
    ]);

    render(
      <MemoryRouter initialEntries={['/workspace/settings']}>
        <WorkspaceSettingsPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Centinela Ops')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Members/i }));

    await waitFor(() => {
      expect(screen.getByText(/owner/i)).toBeInTheDocument();
    });

    const usernameInput = screen.getByLabelText(/UPDATE OPERATOR USERNAME/i);
    expect(usernameInput).toHaveValue('kris');
    vi.mocked(api.updateMyProfile).mockResolvedValueOnce({
      id: 'user-1',
      email: 'kris@centinela.space',
      display_name: 'Commander Kris',
    });
    fireEvent.change(usernameInput, { target: { value: 'Commander Kris' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Username/i }));

    await waitFor(() => {
      expect(api.updateMyProfile).toHaveBeenCalledWith({ display_name: 'Commander Kris' });
      expect(screen.getByText(/Username updated/i)).toBeInTheDocument();
    });
  });

  it('SatelliteProfilePage renders private spacecraft uploaded dossier and fetches trajectory by UUID', async () => {
    mockUseAuth.mockReturnValue({
      user: { id: 'user-1', email: 'kris@centinela.space' },
      isLoading: false,
      token: 'jwt-123',
      signOut: vi.fn(),
    });
    mockUseFleet.mockReturnValue({
      watchlistIds: new Set(),
      count: 0,
      isWatchlisted: () => false,
      toggleWatchlist: vi.fn(),
    });

    vi.mocked(api.getSatelliteDetail).mockResolvedValueOnce({
      id: 'sc-uuid-1',
      norad_id: 25544,
      custom_id: 'TEST-SAT-1',
      org_id: 'org-1',
      is_private: true,
      name: 'TestSat-Alpha',
      regime: 'LEO',
      status: 'active',
      last_a_km: 6780.2,
      last_alt_km: 402.1,
      last_inc_deg: 51.64,
      last_ecc: 0.00067,
      last_obs: '2024-01-03',
      history: [
        { date: '2024-01-01', a_km: 6780.0, inc_deg: 51.64 },
        { date: '2024-01-02', a_km: 6780.1, inc_deg: 51.64 },
        { date: '2024-01-03', a_km: 6780.2, inc_deg: 51.64 },
      ],
      events: [],
      forecast: null,
    });
    vi.mocked(api.getSatelliteTrajectory).mockResolvedValueOnce({
      propagation_available: false,
      samples: [],
    });

    render(
      <MemoryRouter initialEntries={['/satellite/sc-uuid-1']}>
        <Routes>
          <Route path="/satellite/:id" element={<SatelliteProfilePage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'TestSat-Alpha' })).toBeInTheDocument();
    });

    expect(api.getSatelliteDetail).toHaveBeenCalledWith('sc-uuid-1');
    expect(api.getSatelliteTrajectory).toHaveBeenCalledWith('sc-uuid-1', { samples: 180 });
    expect(screen.getByText(/PROPRIETARY SPACECRAFT DOSSIER/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Upload Ephemeris/i })).toBeInTheDocument();
  });
});
