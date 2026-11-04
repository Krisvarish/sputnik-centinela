import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { CustomSatelliteCommissioningBlueprint } from '../components/CustomSatelliteCommissioningBlueprint';

describe('CustomSatelliteCommissioningBlueprint Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders canvas and accessible parameter tuning sliders', () => {
    render(<CustomSatelliteCommissioningBlueprint />);

    const container = screen.getByLabelText(/custom spacecraft commissioning blueprint visualizer/i);
    expect(container).toBeInTheDocument();

    const altSlider = screen.getByRole('slider', { name: /target orbital altitude/i });
    expect(altSlider).toBeInTheDocument();
    expect(altSlider).toHaveAttribute('min', '450');
    expect(altSlider).toHaveAttribute('max', '770');

    const incSlider = screen.getByRole('slider', { name: /target orbital inclination/i });
    expect(incSlider).toBeInTheDocument();
    expect(incSlider).toHaveAttribute('min', '50');
    expect(incSlider).toHaveAttribute('max', '98');
  });

  it('displays honest local design preview status and calculated period', () => {
    render(<CustomSatelliteCommissioningBlueprint initialAltitudeKm={550} />);

    expect(screen.getByText(/LOCAL AMBIENT DESIGN PREVIEW|INTERACTIVE TUNING/i)).toBeInTheDocument();
    expect(screen.getByText(/CIRCULAR PERIOD:/i)).toBeInTheDocument();
  });

  it('updates parameter state when altitude slider changes', () => {
    const onParametersChange = vi.fn();
    render(
      <CustomSatelliteCommissioningBlueprint
        initialAltitudeKm={500}
        onParametersChange={onParametersChange}
      />
    );

    const altSlider = screen.getByRole('slider', { name: /target orbital altitude/i });
    fireEvent.change(altSlider, { target: { value: '600' } });

    // Slider should accept the input value
    expect(altSlider).toHaveValue('600');
  });

  it('updates parameter state when inclination slider changes', () => {
    render(<CustomSatelliteCommissioningBlueprint initialInclinationDeg={97.4} />);

    const incSlider = screen.getByRole('slider', { name: /target orbital inclination/i });
    fireEvent.change(incSlider, { target: { value: '55.0' } });

    expect(incSlider).toHaveValue('55');
  });
});
