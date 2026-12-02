import React, { useState } from 'react';
import { AlertTriangle, Clock, ShieldCheck, Info } from 'lucide-react';
import { SatelliteForecasts } from '../types/models';
import { formatModelName } from '../types/normalizedSatellite';
import { Badge } from './ui/Badge';
import './ConformalForecastChart.css';

const RE_KM = 6378.135; // WGS-72 Equatorial Radius (km)
const MU = 398600.8;   // WGS-72 Gravitational Parameter (km^3/s^2)

export interface ConformalForecastChartProps {
  forecasts: SatelliteForecasts | null | undefined;
  lastObsDate?: string;
  notes?: string[];
  supported?: boolean;
  ageDays?: number | null;
  stale?: boolean;
  modelVersion?: string;
}

function calculateDerivedPeriodMin(a_km: number): string {
  if (!a_km || a_km <= RE_KM) return '—';
  const periodSec = 2 * Math.PI * Math.sqrt(Math.pow(a_km, 3) / MU);
  return (periodSec / 60).toFixed(1);
}

export const ConformalForecastChart: React.FC<ConformalForecastChartProps> = ({
  forecasts,
  lastObsDate,
  notes = [],
  supported = true,
  ageDays,
  stale,
  modelVersion = 'Sputnik Centinela',
}) => {
  const [metric, setMetric] = useState<'a_km' | 'inc_deg'>('a_km');

  if (!supported || !forecasts || (!forecasts.a_km && !forecasts.inc_deg)) {
    return (
      <div className="forecast-empty-card mono">
        <h3 className="font-editorial forecast-empty-heading">Scientific Forecasts Unavailable</h3>
        <p className="text-muted" style={{ maxWidth: 540 }}>
          Trajectory forecasting requires at least 30 days of consistent observation history and a supported regime (LEO / GEO). MEO regime and unconfirmed tracks are held in persistence by safety policy.
        </p>
        {notes && notes.length > 0 && (
          <ul className="forecast-notes-list">
            {notes.map((n, i) => (
              <li key={i}>• {n}</li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  const horizonData = metric === 'a_km' ? forecasts.a_km : forecasts.inc_deg;
  const horizons = ['1', '7', '14', '30'];
  const isAlt = metric === 'a_km';
  const isStale = Boolean(stale || (ageDays !== null && ageDays !== undefined && ageDays > 7));

  return (
    <div className="conformal-forecast-card" aria-label="Multi-Horizon Conformal Forecasts">
      {/* Header with Title and Metric Selector */}
      <div className="forecast-card-header">
        <div className="forecast-title-group">
          <div className="forecast-badge-row">
            <h3 className="font-editorial forecast-card-heading">Multi-Horizon Conformal Forecasts</h3>
            <Badge variant="navy">90% Marginal Coverage</Badge>
          </div>
          <p className="mono forecast-subtext">
            Brouwer mean elements forecast calibrated via split-conformal inference on held-out test satellites (+1d, +7d, +14d, +30d)
          </p>
        </div>

        <div className="chart-metric-selector">
          <div className="chart-metric-toggle mono" role="group" aria-label="Forecast Metric Selector">
            <button
              className={`metric-toggle-btn ${isAlt ? 'active' : ''}`}
              onClick={() => setMetric('a_km')}
            >
              Altitude (km)
            </button>
            <button
              className={`metric-toggle-btn ${!isAlt ? 'active' : ''}`}
              onClick={() => setMetric('inc_deg')}
            >
              Inclination (deg)
            </button>
          </div>
          <span className="mono metric-toggle-explainer">
            {isAlt
              ? 'Mean altitude derived from semi-major axis (a − R_E) using WGS-72 (6,378.135 km).'
              : 'Brouwer mean orbital plane inclination in degrees.'}
          </span>
        </div>
      </div>

      {/* Stale Warning Banner if applicable */}
      {isStale && (
        <div className="forecast-stale-banner mono">
          <AlertTriangle size={15} />
          <span>
            Notice: Source element set is {ageDays ? `${ageDays} days old` : 'older than 7 days'}. Forecasts represent secular persistence; unobserved maneuvers may degrade accuracy.
          </span>
        </div>
      )}

      {/* Four Horizons Grid */}
      <div className="forecast-horizons-grid">
        {horizons.map((h) => {
          const item = horizonData ? horizonData[h] : null;
          if (!item) {
            return (
              <div key={h} className="horizon-panel mono">
                <div className="horizon-badge-row">
                  <span className="horizon-tag">+{h} DAYS</span>
                </div>
                <div className="conformal-interval-unavailable">
                  Horizon +{h}d unsupported or uncalibrated.
                </div>
              </div>
            );
          }

          const pointDisp = isAlt ? item.point - RE_KM : item.point;
          const loDisp = item.lo !== null ? (isAlt ? item.lo - RE_KM : item.lo) : null;
          const hiDisp = item.hi !== null ? (isAlt ? item.hi - RE_KM : item.hi) : null;
          const baselineDisp = isAlt ? item.baseline - RE_KM : item.baseline;
          const hasValidInterval = loDisp !== null && hiDisp !== null && hiDisp >= loDisp;
          const span = hasValidInterval ? hiDisp! - loDisp! : 0;
          const halfWidth = span / 2;

          // Normalized relative position of the point forecast inside [lo, hi]
          const normPointPct =
            hasValidInterval && span > 0
              ? Math.max(4, Math.min(96, ((item.point - item.lo) / (item.hi - item.lo)) * 100))
              : 50;

          // Derived Keplerian Period from a_km
          const derivedPeriodPoint = isAlt ? calculateDerivedPeriodMin(item.point) : null;
          const derivedPeriodLo = isAlt && item.lo ? calculateDerivedPeriodMin(item.lo) : null;
          const derivedPeriodHi = isAlt && item.hi ? calculateDerivedPeriodMin(item.hi) : null;

          return (
            <div key={h} className="horizon-panel mono">
              <div className="horizon-badge-row">
                <span className="horizon-tag">+{h} DAYS</span>
                {item.ml_used && (
                  <span className="horizon-ml-badge">ML RESIDUAL</span>
                )}
              </div>

              {/* Point Forecast Readout */}
              <div className="horizon-point-display">
                <span className="horizon-point-val">
                  {pointDisp.toFixed(isAlt ? 2 : 4)}
                </span>
                <span className="horizon-unit">{isAlt ? ' km' : '°'}</span>
              </div>

              {/* Conformal Uncertainty Interval */}
              <div className="conformal-interval-box">
                <div className="conformal-interval-header">
                  <span>90% CONFORMAL INTERVAL</span>
                  {hasValidInterval && (
                    <span className="interval-width">±{halfWidth.toFixed(isAlt ? 2 : 4)}</span>
                  )}
                </div>

                {hasValidInterval ? (
                  <>
                    <div className="conformal-bar-track">
                      <div className="conformal-bar-fill" />
                      <div
                        className="conformal-bar-point-marker"
                        style={{ left: `${normPointPct}%` }}
                        title={`Point forecast: ${pointDisp.toFixed(isAlt ? 2 : 4)}`}
                      />
                    </div>
                    <div className="conformal-bounds-labels">
                      <span>{loDisp!.toFixed(isAlt ? 2 : 4)}</span>
                      <span>{hiDisp!.toFixed(isAlt ? 2 : 4)}</span>
                    </div>
                  </>
                ) : (
                  <div className="conformal-interval-unavailable">
                    Empirical interval unavailable
                  </div>
                )}
              </div>

              {/* Secondary Derived Parameter: Period from Semi-Major Axis */}
              {isAlt && derivedPeriodPoint && (
                <div className="horizon-derived-block">
                  <span className="derived-title">DERIVED PERIOD (KEPLER):</span>
                  <div className="derived-value-row">
                    <span>{derivedPeriodPoint} min</span>
                    {derivedPeriodLo && derivedPeriodHi && (
                      <span className="derived-bounds">
                        [{derivedPeriodLo} – {derivedPeriodHi}m]
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Baseline Comparison */}
              <div className="horizon-baseline-meta">
                <span className="text-muted">Baseline: {item.baseline_name}</span>
                <span>{baselineDisp.toFixed(isAlt ? 2 : 4)}</span>
              </div>

              {/* ML Correction readout if applied */}
              {item.ml_used && item.ml_correction !== 0 && (
                <div className="horizon-correction-meta">
                  <span>
                    Δ ML: {item.ml_correction > 0 ? '+' : ''}
                    {item.ml_correction.toFixed(4)} km
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Explanatory Footer */}
      <div className="forecast-footer-caption mono">
        <span>
          Model: <strong>{formatModelName(modelVersion)}</strong> · Conformal coverage target: 90% marginal across fleet.
        </span>
        <span>
          Epoch as of: {lastObsDate || '2026-10-03'} · Keplerian period T = 2π√(a³/μ)
        </span>
      </div>
    </div>
  );
};
