import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { TemeStateVectorPanel } from '../components/TemeStateVectorPanel';
import { ConformalForecastChart } from '../components/ConformalForecastChart';
import { OrbitalHistoryChart } from '../components/OrbitalHistoryChart';

import { normalizeSatellite } from '../types/normalizedSatellite';

describe('Satellite Dossier Refinements', () => {
  describe('TemeStateVectorPanel', () => {
    it('renders WGS-72 TEME state vectors and semi-major axis', () => {
      render(
        <TemeStateVectorPanel
          noradId={45465}
          name="AEHF 6 (USA 298)"
          regime="GEO"
          a_km={42165.4}
          alt_km={35787.3}
          inc_deg={2.33}
          period_min={1436.1}
          epoch="2026-10-03"
          stale={false}
          ageDays={0}
          timeRad={0}
        />
      );

      expect(screen.getByText(/WGS-72 TEME STATE VECTOR/i)).toBeInTheDocument();
      expect(screen.getByText(/a = 42165.4 KM/i)).toBeInTheDocument();
      expect(screen.getByText(/r_TEME \(km\)/i)).toBeInTheDocument();
      expect(screen.getByText(/v_TEME \(km\/s\)/i)).toBeInTheDocument();
      expect(screen.getByText(/Sub-Sat Latitude/i)).toBeInTheDocument();
      expect(screen.getByText(/Verified Epoch/i)).toBeInTheDocument();
    });

    it('handles missing inclination truthfully without fabricating fallback values', () => {
      render(
        <TemeStateVectorPanel
          noradId={12345}
          name="UNKNOWN SPECIMEN"
          regime="LEO"
          a_km={6800.0}
          alt_km={421.9}
          inc_deg={null}
          period_min={92.4}
          epoch="2026-09-01"
          stale={true}
          ageDays={12}
          timeRad={0}
        />
      );

      expect(screen.getByText(/0.00° \(Equatorial\)/i)).toBeInTheDocument();
      expect(screen.getByText(/Stale \(12d age\)/i)).toBeInTheDocument();
      expect(
        screen.getByText(/Inclination unlisted in source record; neutral equatorial reference plane assumed/i)
      ).toBeInTheDocument();
    });
  });

  describe('ConformalForecastChart', () => {
    const mockForecasts = {
      a_km: {
        '1': {
          point: 42165.4,
          baseline: 42165.4,
          baseline_name: 'persist',
          ml_correction: 0.0,
          ml_used: false,
          lo: 42165.2,
          hi: 42165.6,
        },
        '7': {
          point: 42165.4,
          baseline: 42165.4,
          baseline_name: 'persist',
          ml_correction: 0.0,
          ml_used: false,
          lo: 42164.4,
          hi: 42166.4,
        },
        '14': {
          point: 42165.4,
          baseline: 42165.4,
          baseline_name: 'persist',
          ml_correction: 0.0,
          ml_used: false,
          lo: 42163.7,
          hi: 42167.1,
        },
        '30': {
          point: 42165.4,
          baseline: 42165.4,
          baseline_name: 'persist',
          ml_correction: 0.0,
          ml_used: false,
          lo: 42162.3,
          hi: 42168.5,
        },
      },
      inc_deg: {
        '1': {
          point: 2.3268,
          baseline: 2.3268,
          baseline_name: 'persist',
          ml_correction: 0.0,
          ml_used: false,
          lo: 2.3237,
          hi: 2.3299,
        },
        '7': {
          point: 2.3128,
          baseline: 2.3128,
          baseline_name: 'ts30',
          ml_correction: 0.0,
          ml_used: false,
          lo: 2.2976,
          hi: 2.3279,
        },
        '14': {
          point: 2.2991,
          baseline: 2.2991,
          baseline_name: 'ts30',
          ml_correction: 0.0,
          ml_used: false,
          lo: 2.2766,
          hi: 2.3215,
        },
        '30': {
          point: 2.2677,
          baseline: 2.2677,
          baseline_name: 'ts30',
          ml_correction: 0.0,
          ml_used: false,
          lo: 2.2415,
          hi: 2.294,
        },
      },
    };

    it('renders 4 conformal horizons with derived period and converted altitude', () => {
      render(
        <ConformalForecastChart
          forecasts={mockForecasts}
          lastObsDate="2026-10-03"
          supported={true}
          modelVersion="sputnik-centinela-v3"
        />
      );

      expect(screen.getByText(/Multi-Horizon Conformal Forecasts/i)).toBeInTheDocument();
      expect(screen.getByText(/\+1 DAYS/i)).toBeInTheDocument();
      expect(screen.getByText(/\+7 DAYS/i)).toBeInTheDocument();
      expect(screen.getByText(/\+14 DAYS/i)).toBeInTheDocument();
      expect(screen.getByText(/\+30 DAYS/i)).toBeInTheDocument();

      // In altitude mode, point is 42165.4 - 6378.135 = 35787.265 -> 35787.26 km
      expect(screen.getAllByText(/35787.26/i).length).toBeGreaterThan(0);

      // Derived period block should be present
      expect(screen.getAllByText(/DERIVED PERIOD \(KEPLER\):/i).length).toBe(4);

      // Toggle to Inclination mode
      const incBtn = screen.getByRole('button', { name: /Inclination \(deg\)/i });
      fireEvent.click(incBtn);

      expect(screen.getAllByText(/2.3268/i).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/Baseline: ts30/i).length).toBeGreaterThan(0);
      expect(screen.getByText(/^Sputnik Centinela$/i)).toBeInTheDocument();
      expect(screen.queryByText(/sputnik-centinela-v3/i)).not.toBeInTheDocument();
    });

    it('shows honest unsupported state when forecasting is unavailable', () => {
      render(
        <ConformalForecastChart
          forecasts={null}
          supported={false}
          notes={['MEO regime persistence only']}
        />
      );

      expect(screen.getByText(/Scientific Forecasts Unavailable/i)).toBeInTheDocument();
      expect(screen.getByText(/• MEO regime persistence only/i)).toBeInTheDocument();
    });
  });

  describe('Normalized Satellite View-Model', () => {
    it('normalizes near-equatorial GEO satellite ABS 2 without 53.2° fallback', () => {
      const rawAbs2 = {
        norad_id: '39508',
        name: 'ABS 2',
        regime: 'GEO',
        status: 'ok',
        last_a_km: 42165.87,
        last_alt_km: 35787.74,
        last_inc_deg: 0.0368,
        last_obs: '2026-10-02',
        age_days: 34,
        stale: true,
        history: [{ date: '2026-10-02', a_km: 42165.87, inc_deg: 0.0368 }],
        events: [],
      };

      const vm = normalizeSatellite(rawAbs2);
      expect(vm.noradId).toBe('39508');
      expect(vm.name).toBe('ABS 2');
      expect(vm.incDeg).toBe(0.0368);
      expect(vm.periodStr).toBe('1436.2 min');
      expect(vm.freshnessStatus).toBe('STALE');
      expect(vm.epochAgeDays).toBe(34);
    });

    it('preserves null inclination when missing, never substituting another satellite', () => {
      const missingIncSat = {
        norad_id: '99999',
        name: 'CLASSIFIED SPECIMEN',
        regime: 'LEO',
        status: 'ok',
        last_a_km: 6800.0,
        last_alt_km: 421.9,
        last_inc_deg: null,
        history: [],
      };

      const vm = normalizeSatellite(missingIncSat);
      expect(vm.incDeg).toBeNull();
      expect(vm.aKm).toBe(6800.0);
    });
  });

  describe('OrbitalHistoryChart', () => {
    it('renders summary telemetry ribbon and anchors hover tooltip directly over hovered dot', () => {
      const sampleHistory = [
        { date: '2026-09-20', a_km: 6798.135, inc_deg: 51.64 },
        { date: '2026-09-21', a_km: 6799.635, inc_deg: 51.641 },
        { date: '2026-09-22', a_km: 6801.135, inc_deg: 51.642 },
      ];

      const { container } = render(<OrbitalHistoryChart history={sampleHistory} metric="alt_km" />);

      expect(screen.getByText('MINIMUM')).toBeInTheDocument();
      expect(screen.getByText('MEAN VALUE')).toBeInTheDocument();
      expect(screen.getByText('MAXIMUM')).toBeInTheDocument();
      expect(screen.getByText('NET CHANGE')).toBeInTheDocument();

      const hitCircles = container.querySelectorAll('.chart-point-hit');
      expect(hitCircles.length).toBe(3);

      fireEvent.mouseEnter(hitCircles[1]);
      const tooltip = screen.getByRole('tooltip');
      expect(tooltip).toBeInTheDocument();
      expect(tooltip).toHaveTextContent('2026-09-21');
      expect(tooltip).toHaveTextContent('421.50 km');
      // Tooltip must be dynamically anchored over the hovered point rather than fixed top-right corner
      expect(tooltip.style.left).toMatch(/%$/);
      expect(tooltip.style.top).toMatch(/px$/);
    });
  });
});
