import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ArchitecturalDossierExplorer } from '../components/ArchitecturalDossierExplorer';
import { DOSSIER_SPECIMENS } from '../components/dossierExplorerData';

const mockedNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockedNavigate,
  };
});

describe('ArchitecturalDossierExplorer Component', () => {
  beforeEach(() => {
    mockedNavigate.mockReset();
  });

  it('renders all four specimen selector tabs with correct accessibility attributes', () => {
    render(
      <MemoryRouter>
        <ArchitecturalDossierExplorer />
      </MemoryRouter>
    );

    const tabList = screen.getByRole('tablist', { name: /catalogue specimen selector/i });
    expect(tabList).toBeInTheDocument();

    const tabs = screen.getAllByRole('tab');
    expect(tabs).toHaveLength(4);
    expect(tabs[0]).toHaveTextContent('#1 48274 · STARLINK');
    expect(tabs[1]).toHaveTextContent('#2 25544 · ISS (ZARYA)');
    expect(tabs[2]).toHaveTextContent('#3 53807 · COSMOS-2558');
    expect(tabs[3]).toHaveTextContent('#4 38774 · BEIDOU-14');

    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
    expect(tabs[1]).toHaveAttribute('aria-selected', 'false');
    expect(tabs[2]).toHaveAttribute('aria-selected', 'false');
    expect(tabs[3]).toHaveAttribute('aria-selected', 'false');
  });

  it('renders initial Starlink specimen details and telemetry HUD box', () => {
    render(
      <MemoryRouter>
        <ArchitecturalDossierExplorer />
      </MemoryRouter>
    );

    // Floating dossier card fields
    expect(screen.getByText('STARLINK-31527')).toBeInTheDocument();
    expect(screen.getByText('48274')).toBeInTheDocument();
    expect(screen.getByText('LEO')).toBeInTheDocument();
    expect(screen.getByText('53.2°')).toBeInTheDocument();
    expect(screen.getByText('95.1 min')).toBeInTheDocument();
    expect(screen.getByText(/Autonomous Hall-effect krypton ion station-keeping/i)).toBeInTheDocument();

    // Telemetry HUD box
    expect(screen.getByText('540.4 KM')).toBeInTheDocument();
    expect(screen.getByText('1.04e-4')).toBeInTheDocument();
    expect(screen.getByText('+1.42 M/S')).toBeInTheDocument();
    expect(screen.getByText('±0.18 KM')).toBeInTheDocument();

    // TLE footer and empirical coverage
    expect(screen.getByText(/TLE \/\/ 1 48274U 21044A/i)).toBeInTheDocument();
    expect(screen.getByText('EMPIRICAL COVERAGE: 90.2%')).toBeInTheDocument();
  });

  it('switches to ISS (ZARYA) specimen upon tab click', () => {
    const onSelectSatellite = vi.fn();
    render(
      <MemoryRouter>
        <ArchitecturalDossierExplorer onSelectSatellite={onSelectSatellite} />
      </MemoryRouter>
    );

    const issTab = screen.getByRole('tab', { name: /ISS \(ZARYA\)/i });
    fireEvent.click(issTab);

    expect(issTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('ISS (ZARYA)')).toBeInTheDocument();
    expect(screen.getByText('25544')).toBeInTheDocument();
    expect(screen.getByText('51.6°')).toBeInTheDocument();
    expect(screen.getByText('92.9 min')).toBeInTheDocument();
    expect(screen.getByText(/Continuous atmospheric drag decay countered by Progress MS reboosts/i)).toBeInTheDocument();

    // ISS telemetry and TLE
    expect(screen.getByText('418.4 KM')).toBeInTheDocument();
    expect(screen.getByText('2.96e-4')).toBeInTheDocument();
    expect(screen.getByText('+2.15 M/S')).toBeInTheDocument();
    expect(screen.getByText(/TLE \/\/ 1 25544U 98067A/i)).toBeInTheDocument();
    expect(screen.getByText('EMPIRICAL COVERAGE: 90.5%')).toBeInTheDocument();

    expect(onSelectSatellite).toHaveBeenCalledWith(DOSSIER_SPECIMENS[1]);
  });

  it('switches to COSMOS-2558 via keyboard arrow keys', () => {
    render(
      <MemoryRouter>
        <ArchitecturalDossierExplorer />
      </MemoryRouter>
    );

    const tabs = screen.getAllByRole('tab');
    // From Starlink, press ArrowRight twice to get to Cosmos-2558
    fireEvent.keyDown(tabs[0], { key: 'ArrowRight' });
    fireEvent.keyDown(tabs[1], { key: 'ArrowRight' });

    expect(tabs[2]).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('COSMOS-2558')).toBeInTheDocument();
    expect(screen.getByText('53807')).toBeInTheDocument();
    expect(screen.getByText('97.3°')).toBeInTheDocument();
    expect(screen.getByText('93.6 min')).toBeInTheDocument();
    expect(screen.getByText(/Sun-synchronous plane-matching & phasing burns near USA-326/i)).toBeInTheDocument();
    expect(screen.getByText('447.8 KM')).toBeInTheDocument();
    expect(screen.getByText('+3.64 M/S')).toBeInTheDocument();
    expect(screen.getByText('EMPIRICAL COVERAGE: 89.9%')).toBeInTheDocument();
  });

  it('switches to BEIDOU-14 and renders datamoshed insufficient data schematic', () => {
    render(
      <MemoryRouter>
        <ArchitecturalDossierExplorer />
      </MemoryRouter>
    );

    const beidouTab = screen.getByRole('tab', { name: /BEIDOU-14/i });
    fireEvent.click(beidouTab);

    expect(beidouTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('BEIDOU 14')).toBeInTheDocument();
    expect(screen.getByText('38774')).toBeInTheDocument();
    expect(screen.getByText('MEO')).toBeInTheDocument();
    expect(screen.getByText('56.5°')).toBeInTheDocument();
    expect(screen.getByText('773.1 min')).toBeInTheDocument();
    expect(screen.getByText(/Complete SGP4\/OMM mean elements are currently unverified/i)).toBeInTheDocument();

    // Datamosh schematic labels
    expect(screen.getByText(/SIGNAL DEGRADED \/\/ INSUFFICIENT DATA/i)).toBeInTheDocument();
    expect(screen.getByText(/EPHEMERIS VOID: SGP4 SYNTHESIS INHIBITED/i)).toBeInTheDocument();
  });

  it('navigates to satellite profile route when clicking VIEW DETAILS button', () => {
    render(
      <MemoryRouter>
        <ArchitecturalDossierExplorer />
      </MemoryRouter>
    );

    const viewDetailsBtn = screen.getByRole('button', { name: /view full dossier details for STARLINK-31527/i });
    fireEvent.click(viewDetailsBtn);

    expect(mockedNavigate).toHaveBeenCalledWith('/satellite/48274');

    // Switch to ISS and click view details
    const issTab = screen.getByRole('tab', { name: /ISS \(ZARYA\)/i });
    fireEvent.click(issTab);

    const issViewDetailsBtn = screen.getByRole('button', { name: /view full dossier details for ISS \(ZARYA\)/i });
    fireEvent.click(issViewDetailsBtn);

    expect(mockedNavigate).toHaveBeenCalledWith('/satellite/25544');
  });
});
