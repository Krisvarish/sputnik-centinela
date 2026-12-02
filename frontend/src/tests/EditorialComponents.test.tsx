import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { SatelliteIllustration } from '../components/SatelliteIllustration';
import { ScientificArchitectureDiagram } from '../components/ScientificArchitectureDiagram';
import { ConstellationRadarVisual } from '../components/ConstellationRadarVisual';
import { PrivateFleetVisual } from '../components/PrivateFleetVisual';

describe('Design Iteration 2 Editorial Components', () => {
  it('renders SatelliteIllustration with aerospace geometry and nadir optical beam', () => {
    const { container } = render(<SatelliteIllustration />);
    expect(screen.getByRole('img', { name: /Original technical engineering blueprint/i })).toBeInTheDocument();
    expect(container.querySelector('.orbital-arc-primary')).toBeInTheDocument();
    expect(container.querySelector('.satellite-bus')).toBeInTheDocument();
    expect(container.querySelector('.nadir-scan-cone')).toBeInTheDocument();
    expect(screen.getByText('MULTISPECTRAL IMAGER')).toBeInTheDocument();
    expect(screen.getByText('X-BAND HIGH-GAIN FEED')).toBeInTheDocument();
    expect(screen.getByText('TRIPLE-JUNCTION GaAs')).toBeInTheDocument();
  });

  it('renders ScientificArchitectureDiagram with 3-stage inference pipeline', () => {
    const { container } = render(<ScientificArchitectureDiagram />);
    expect(screen.getByRole('img', { name: /Tri-Stage Orbital Inference Pipeline/i })).toBeInTheDocument();
    expect(screen.getByText('01. INGESTION')).toBeInTheDocument();
    expect(screen.getByText('02. PHYSICS ENGINE')).toBeInTheDocument();
    expect(screen.getByText('03. CALIBRATION')).toBeInTheDocument();
    expect(screen.getByText('Brouwer-Lyddane Mean')).toBeInTheDocument();
    expect(screen.getByText('90% Conformal Bounds')).toBeInTheDocument();
  });

  it('renders ConstellationRadarVisual with LEO, MEO, GEO shells and satellite tags', () => {
    const { container } = render(<ConstellationRadarVisual />);
    expect(screen.getByRole('img', { name: /Orbital Constellation Radar Map/i })).toBeInTheDocument();
    expect(screen.getByText(/LEO SHELL · 200–2,000 KM/i)).toBeInTheDocument();
    expect(screen.getByText(/GEO BELT · 35,786 KM/i)).toBeInTheDocument();
    expect(screen.getByText(/GLOBALSTAR M101/i)).toBeInTheDocument();
    expect(screen.getByText(/ISS \(ZARYA\)/i)).toBeInTheDocument();
  });

  it('renders PrivateFleetVisual with RLS security posture and inline ingestion status', () => {
    render(
      <MemoryRouter>
        <PrivateFleetVisual />
      </MemoryRouter>
    );
    expect(screen.getByRole('img', { name: /Authenticated Fleet Monitoring HUD/i })).toBeInTheDocument();
    expect(screen.getByText(/MISSION OPS CENTER/i)).toBeInTheDocument();
    expect(screen.getByText(/RLS PRIVILEGED/i)).toBeInTheDocument();
    expect(screen.getByText(/INGESTION PIPELINE: INLINE VALIDATION & FORECASTING/i)).toBeInTheDocument();
  });
});
