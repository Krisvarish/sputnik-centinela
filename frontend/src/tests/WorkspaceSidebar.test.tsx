import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { WorkspaceShell } from '../components/WorkspaceShell';

let mockAuthUser: { email: string } | null = { email: 'operator@centinela.space' };
const mockSignOut = vi.fn();

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: mockAuthUser,
    signOut: mockSignOut,
  }),
}));

vi.mock('../context/FleetContext', () => ({
  useFleet: () => ({
    count: 3,
  }),
}));

describe('WorkspaceShell & CollapsibleSidebar', () => {
  beforeEach(() => {
    mockAuthUser = { email: 'operator@centinela.space' };
    mockSignOut.mockReset();
    window.localStorage.clear();
    Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: 1280 });
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('persists collapsed state across remounts when switching workspace pages without rendering SC', () => {
    const { unmount } = render(
      <MemoryRouter initialEntries={['/workspace/overview']}>
        <WorkspaceShell title="Mission Overview">
          <div>Overview body</div>
        </WorkspaceShell>
      </MemoryRouter>
    );

    const aside = screen.getByLabelText('Mission Workspace Navigation');
    expect(aside.className).toContain('expanded');

    // Collapse the sidebar
    fireEvent.click(screen.getByRole('button', { name: /Collapse Sidebar/i }));
    expect(aside.className).toContain('collapsed');
    expect(screen.queryByText('SC')).not.toBeInTheDocument();
    expect(window.localStorage.getItem('sputnik_workspace_sidebar_collapsed')).toBe('true');

    // Simulate switching to another workspace page (unmount & remount WorkspaceShell)
    unmount();

    render(
      <MemoryRouter initialEntries={['/workspace/fleet']}>
        <WorkspaceShell title="My Fleet">
          <div>Fleet body</div>
        </WorkspaceShell>
      </MemoryRouter>
    );

    const remountedAside = screen.getByLabelText('Mission Workspace Navigation');
    expect(remountedAside.className).toContain('collapsed');
    expect(screen.queryByText('SC')).not.toBeInTheDocument();

    const fleetLabel = screen.getByText('My Fleet', { selector: '.sidebar-label' }).closest('.sidebar-label-wrap');
    expect(fleetLabel).toHaveAttribute('aria-hidden', 'true');
    expect(fleetLabel?.className).toContain('hidden');
  });

  it('supports Gmail-style hover expand while collapsed without persisting open state', () => {
    window.localStorage.setItem('sputnik_workspace_sidebar_collapsed', 'true');

    render(
      <MemoryRouter initialEntries={['/workspace/fleet']}>
        <WorkspaceShell title="My Fleet">
          <div>Fleet body</div>
        </WorkspaceShell>
      </MemoryRouter>
    );

    const aside = screen.getByLabelText('Mission Workspace Navigation');
    expect(aside.className).toContain('collapsed');

    // Hover over collapsed rail
    fireEvent.mouseEnter(aside);
    act(() => {
      vi.advanceTimersByTime(40);
    });

    expect(aside.className).toContain('hover-expanded');
    const eventsLabel = screen.getByText('Events & Burns').closest('.sidebar-label-wrap');
    expect(eventsLabel).toHaveAttribute('aria-hidden', 'false');
    expect(eventsLabel?.className).toContain('visible');
    expect(window.localStorage.getItem('sputnik_workspace_sidebar_collapsed')).toBe('true');

    // Mouse leaves -> returns to collapsed rail
    fireEvent.mouseLeave(aside);
    expect(aside.className).toContain('collapsed');
    expect(eventsLabel).toHaveAttribute('aria-hidden', 'true');
  });

  it('pins sidebar open when clicking toggle while collapsed', () => {
    window.localStorage.setItem('sputnik_workspace_sidebar_collapsed', 'true');

    render(
      <MemoryRouter initialEntries={['/workspace/fleet']}>
        <WorkspaceShell title="My Fleet">
          <div>Fleet body</div>
        </WorkspaceShell>
      </MemoryRouter>
    );

    const aside = screen.getByLabelText('Mission Workspace Navigation');
    fireEvent.click(screen.getByRole('button', { name: /Pin Sidebar Open/i }));

    expect(aside.className).toContain('expanded');
    expect(window.localStorage.getItem('sputnik_workspace_sidebar_collapsed')).toBe('false');
  });

  it('shows Sign In when signed out and Sign Out when signed in', () => {
    mockAuthUser = null;
    const { rerender } = render(
      <MemoryRouter initialEntries={['/workspace/fleet']}>
        <WorkspaceShell title="My Fleet">
          <div>Fleet body</div>
        </WorkspaceShell>
      </MemoryRouter>
    );

    expect(screen.getByRole('button', { name: 'Sign In' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Sign Out' })).not.toBeInTheDocument();

    mockAuthUser = { email: 'operator@centinela.space' };
    rerender(
      <MemoryRouter initialEntries={['/workspace/fleet']}>
        <WorkspaceShell title="My Fleet">
          <div>Fleet body</div>
        </WorkspaceShell>
      </MemoryRouter>
    );

    expect(screen.getByRole('button', { name: 'Sign Out' })).toBeInTheDocument();
  });
});
