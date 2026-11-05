import React, { useState } from 'react';
import { X, ChevronDown, ChevronRight, Orbit, Flame, Shield, Database, ExternalLink, AlertTriangle, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from './ui/Badge';
import { Button } from './ui/Button';
import { normalizeSatellite, NormalizedSatelliteViewModel } from '../types/normalizedSatellite';
import './ContextInspector.css';

interface ContextInspectorProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  satellite?: any;
  selectedEvent?: any;
  children?: React.ReactNode;
}

const getAssetUrl = (assetPath: string) => `${import.meta.env.BASE_URL}${assetPath.replace(/^\//, '')}`;

export const ContextInspector: React.FC<ContextInspectorProps> = ({
  isOpen,
  onClose,
  title = 'Satellite Context',
  subtitle,
  satellite,
  selectedEvent,
  children,
}) => {
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    elements: true,
    maneuvers: true,
    prediction: false,
    sources: false,
  });

  if (!isOpen) return null;

  const toggleSection = (key: string) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const vm: NormalizedSatelliteViewModel | null = satellite ? normalizeSatellite(satellite) : null;

  const name = vm?.name || title;
  const norad = vm?.noradId || '—';
  const regime = vm?.regime || '—';
  const altitude = vm ? `${vm.altKm.toFixed(1)} km` : 'Not available';
  const inclination = vm && vm.incDeg !== null ? `${vm.incDeg.toFixed(2)}°` : 'Not available';
  const period = vm ? vm.periodStr : 'Not available';
  const type = vm?.type || 'Spacecraft';
  const operator = vm?.operator || 'Operator';
  const sma = vm ? `${vm.aKm.toFixed(1)} km` : 'Not available';

  const epochStr = vm?.elementEpoch || 'Not available';
  const epochAgeStr =
    vm?.epochAgeDays !== null && vm?.epochAgeDays !== undefined
      ? `${vm.epochAgeDays}d`
      : 'Unknown';
  const freshnessStatus = vm?.freshnessStatus || 'UNKNOWN';

  const events = vm?.events || [];
  const hasForecast = Boolean(vm?.forecast && (vm.forecast.a_km || vm.forecast.inc_deg));

  return (
    <>
      <div
        className="inspector-backdrop"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        className="context-inspector-panel"
        role="complementary"
        aria-label="Context Analysis Inspector"
      >
        {/* Header */}
        <div className="inspector-header">
          <div className="inspector-title-group">
            <span className="inspector-tag mono">SATELLITE CONTEXT</span>
            <h3 className="inspector-title font-editorial">{name}</h3>
            <span className="inspector-norad mono text-muted">NORAD {norad}</span>
          </div>

          <button
            className="inspector-close-btn"
            onClick={onClose}
            aria-label="Close Inspector Panel"
            title="Close Inspector"
          >
            <X size={18} />
          </button>
        </div>

        <div className="inspector-content">
          {/* Concept Board Thumbnail Stage */}
          <div className="inspector-thumbnail-card">
            <img
              src={getAssetUrl('assets/profile_satellite_photo.png')}
              alt="Spacecraft orbital bus preview"
              className="inspector-thumb-img"
            />
            <div className="thumb-caption mono">
              <span className="thumb-name">{name}</span>
              <span className="thumb-regime text-cyan">{regime}</span>
            </div>
          </div>

          {/* Quick Parameters Grid */}
          <div className="inspector-meta-table mono">
            <div className="meta-row">
              <span className="meta-k">Type</span>
              <span className="meta-v">{type}</span>
            </div>
            <div className="meta-row">
              <span className="meta-k">Operator</span>
              <span className="meta-v">{operator}</span>
            </div>
            <div className="meta-row">
              <span className="meta-k">Regime</span>
              <span className="meta-v text-cyan font-bold">{regime}</span>
            </div>
            <div className="meta-row">
              <span className="meta-k">Altitude</span>
              <span className="meta-v">{altitude}</span>
            </div>
            <div className="meta-row">
              <span className="meta-k">Inclination</span>
              <span className="meta-v">{inclination}</span>
            </div>
            <div className="meta-row">
              <span className="meta-k">Period</span>
              <span className="meta-v">{period}</span>
            </div>
          </div>

          {/* Accordions Matching Concept Board */}
          <div className="inspector-accordions-group mono">
            {/* 1. Orbital Elements */}
            <div className="accordion-item">
              <button
                className="accordion-trigger"
                onClick={() => toggleSection('elements')}
                aria-expanded={openSections.elements}
              >
                <span>{openSections.elements ? '▾' : '▸'} Orbital Elements & Provenance</span>
              </button>
              {openSections.elements && (
                <div className="accordion-body">
                  <div className="acc-field">
                    <span>Semi-major Axis (a):</span>
                    <strong>{sma}</strong>
                  </div>
                  <div className="acc-field">
                    <span>Reference Frame:</span>
                    <strong>TEME / WGS-72</strong>
                  </div>
                  <div className="acc-field">
                    <span>Element Epoch:</span>
                    <strong>{epochStr}</strong>
                  </div>
                  <div className="acc-field">
                    <span>Epoch Age:</span>
                    <strong style={{ color: freshnessStatus === 'STALE' ? '#b4532a' : freshnessStatus === 'RECENT' ? '#148ea6' : 'inherit' }}>
                      {epochAgeStr} ({freshnessStatus})
                    </strong>
                  </div>
                  <div className="acc-field">
                    <span>Last Ingested:</span>
                    <strong>{vm?.ingestTimestamp || '2026-10-04'}</strong>
                  </div>
                  <div className="acc-field">
                    <span>Position Computation:</span>
                    <strong>Continuous simulation (WGS-72 TEME)</strong>
                  </div>
                </div>
              )}
            </div>

            {/* 2. Recent Maneuvers */}
            <div className="accordion-item">
              <button
                className="accordion-trigger"
                onClick={() => toggleSection('maneuvers')}
                aria-expanded={openSections.maneuvers}
              >
                <span>{openSections.maneuvers ? '▾' : '▸'} Recent Maneuvers ({events.length})</span>
              </button>
              {openSections.maneuvers && (
                <div className="accordion-body">
                  {selectedEvent ? (
                    <div className="event-detail-box">
                      <div className="ed-kind text-cyan font-bold">{selectedEvent.kind.toUpperCase()}</div>
                      <div>Date: {selectedEvent.date}</div>
                      <div>Δv: {Math.abs(selectedEvent.dv_ms).toFixed(2)} m/s</div>
                      <div>Significance: z = {selectedEvent.z ? selectedEvent.z.toFixed(2) : '—'}</div>
                      {selectedEvent.delta_inc_deg !== undefined && selectedEvent.delta_inc_deg !== 0 && (
                        <div>Δ Inc: {selectedEvent.delta_inc_deg > 0 ? '+' : ''}{selectedEvent.delta_inc_deg.toFixed(4)}°</div>
                      )}
                    </div>
                  ) : events.length > 0 ? (
                    <div className="acc-events-list">
                      {events.slice(0, 3).map((ev: any, idx: number) => (
                        <div key={idx} className="acc-event-item">
                          <span className="text-cyan">• {ev.kind.toUpperCase()} ({ev.date})</span>
                          <span>Δv = {Math.abs(ev.dv_ms).toFixed(2)} m/s</span>
                        </div>
                      ))}
                      {events.length > 3 && (
                        <div className="text-muted" style={{ fontSize: '0.68rem', marginTop: 4 }}>
                          +{events.length - 3} additional events in surveillance window
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="text-muted" style={{ fontSize: '0.72rem', padding: '0.25rem 0' }}>
                      No verified maneuver events detected in surveillance window.
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* 3. Prediction Summary */}
            <div className="accordion-item">
              <button
                className="accordion-trigger"
                onClick={() => toggleSection('prediction')}
                aria-expanded={openSections.prediction}
              >
                <span>{openSections.prediction ? '▾' : '▸'} Trajectory Prediction</span>
              </button>
              {openSections.prediction && (
                <div className="accordion-body">
                  {hasForecast ? (
                    <>
                      <div className="acc-field">
                        <span>Conformal Coverage:</span>
                        <strong className="text-ok">90% Marginal Coverage</strong>
                      </div>
                      <div className="acc-field">
                        <span>Horizons:</span>
                        <strong>+1d, +7d, +14d, +30d</strong>
                      </div>
                      <div className="acc-field">
                        <span>Serving Model:</span>
                        <strong>{vm?.modelVersion || 'sputnik-centinela-v3'}</strong>
                      </div>
                      <div className="acc-field">
                        <span>Status:</span>
                        <strong>{vm?.status === 'ok' ? 'Calibrated & Nominal' : 'Unsupported / Persistence'}</strong>
                      </div>
                    </>
                  ) : (
                    <div className="text-muted" style={{ fontSize: '0.72rem', padding: '0.25rem 0' }}>
                      Scientific forecasts held in persistence by safety policy for {regime} regime.
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* 4. Data Operations */}
            <div className="accordion-item">
              <button
                className="accordion-trigger"
                onClick={() => toggleSection('sources')}
                aria-expanded={openSections.sources}
              >
                <span>{openSections.sources ? '▾' : '▸'} Data Operations & Provenance</span>
              </button>
              {openSections.sources && (
                <div className="accordion-body">
                  <div className="acc-field">
                    <span>Ingestion Pipeline:</span>
                    <strong>CelesTrak GP / Space-Track</strong>
                  </div>
                  <div className="acc-field">
                    <span>Worker State:</span>
                    <span className="text-warning">Worker Disabled (Free Tier)</span>
                  </div>
                  <div className="acc-field">
                    <span>Update Cadence:</span>
                    <strong>Manual batch (rate-limit compliant)</strong>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Custom children if provided */}
          {children}

          {/* View full dossier button */}
          {vm?.noradId && vm.noradId !== '—' && (
            <div className="inspector-footer-action">
              <Link
                to={`/satellite/${vm.noradId}`}
                className="inspector-dossier-btn mono"
              >
                Open Full Spacecraft Dossier &rarr;
              </Link>
            </div>
          )}
        </div>
      </aside>
    </>
  );
};
