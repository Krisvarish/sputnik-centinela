import React, { useState } from 'react';
import { SatelliteForecasts } from '../types/models';
import { Badge } from './ui/Badge';
import './ConformalForecastChart.css';

interface ConformalForecastChartProps {
  forecasts: SatelliteForecasts | null | undefined;
  lastObsDate?: string;
  notes?: string[];
  supported?: boolean;
}

const RE_KM = 6378.135;

export const ConformalForecastChart: React.FC<ConformalForecastChartProps> = ({
  forecasts,
  notes = [],
  supported = true,
}) => {
  const [metric, setMetric] = useState<'a_km' | 'inc_deg'>('a_km');

  if (!supported || !forecasts || (!forecasts.a_km && !forecasts.inc_deg)) {
    return (
      <div className="forecast-empty-card">
        <h4 className="font-editorial text-muted">Scientific Forecasts Unavailable</h4>
        <p className="mono text-muted">
          Trajectory forecasting requires at least 30 days of consistent observation history and a supported regime (LEO / GEO).
        </p>
        {notes.length > 0 && (
          <ul className="forecast-notes-list mono">
            {notes.map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  const horizonData = metric === 'a_km' ? forecasts.a_km : forecasts.inc_deg;
  const horizons = ['1', '7', '14', '30'];

  return (
    <div className="conformal-forecast-card">
      <div className="forecast-card-header">
        <div className="forecast-title-group">
          <div className="forecast-badge-row">
            <h4 className="font-editorial forecast-card-heading">Empirical Conformal Horizons</h4>
            <Badge variant="navy">90% Coverage Target</Badge>
          </div>
          <p className="mono text-muted forecast-subtext">
            Brouwer mean elements forecast calibrated via held-out split-conformal inference
          </p>
        </div>

        <div className="chart-metric-toggle" role="group" aria-label="Forecast Metric Selector">
          <button
            className={`metric-toggle-btn mono ${metric === 'a_km' ? 'active' : ''}`}
            onClick={() => setMetric('a_km')}
          >
            Altitude (km)
          </button>
          <button
            className={`metric-toggle-btn mono ${metric === 'inc_deg' ? 'active' : ''}`}
            onClick={() => setMetric('inc_deg')}
          >
            Inclination (deg)
          </button>
        </div>
      </div>

      <div className="forecast-horizons-grid">
        {horizons.map((h) => {
          const item = horizonData ? horizonData[h] : null;
          if (!item) return null;

          const isAlt = metric === 'a_km';
          const pointDisp = isAlt ? item.point - RE_KM : item.point;
          const loDisp = isAlt ? item.lo - RE_KM : item.lo;
          const hiDisp = isAlt ? item.hi - RE_KM : item.hi;
          const baselineDisp = isAlt ? item.baseline - RE_KM : item.baseline;
          const widthSpan = hiDisp - loDisp;

          return (
            <div key={h} className="horizon-panel">
              <div className="horizon-badge-row">
                <span className="horizon-tag mono">+{h} DAYS</span>
                {item.ml_used && (
                  <span className="horizon-ml-badge mono">ML RESIDUAL</span>
                )}
              </div>

              <div className="horizon-point-display mono">
                <span className="horizon-point-val">
                  {pointDisp.toFixed(isAlt ? 2 : 4)}
                </span>
                <span className="horizon-unit">{isAlt ? ' km' : '°'}</span>
              </div>

              {/* Conformal Uncertainty Interval Display */}
              <div className="conformal-interval-box mono">
                <div className="conformal-interval-header">
                  <span>90% INTERVAL</span>
                  <span className="interval-width">±{(widthSpan / 2).toFixed(isAlt ? 2 : 4)}</span>
                </div>
                <div className="conformal-bar-track">
                  <div className="conformal-bar-fill" />
                  <div className="conformal-bar-median" />
                </div>
                <div className="conformal-bounds-labels">
                  <span>{loDisp.toFixed(isAlt ? 2 : 4)}</span>
                  <span>{hiDisp.toFixed(isAlt ? 2 : 4)}</span>
                </div>
              </div>

              {/* Baseline Comparison */}
              <div className="horizon-baseline-meta mono">
                <span className="text-muted">Baseline: {item.baseline_name}</span>
                <span>{baselineDisp.toFixed(isAlt ? 2 : 4)}</span>
              </div>
              {item.ml_used && item.ml_correction !== 0 && (
                <div className="horizon-correction-meta mono text-cyan">
                  <span>Δ ML: {item.ml_correction > 0 ? '+' : ''}{item.ml_correction.toFixed(4)} km</span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="forecast-footer-caption mono text-muted">
        <span>Model: sputnik-centinela-v3</span>
        <span>Maneuvers inside window void uncertainty bounds</span>
      </div>
    </div>
  );
};
