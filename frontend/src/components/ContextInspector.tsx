import React, { useState } from 'react';
import { X, ChevronDown, ChevronRight, Orbit, Flame, Shield, Database, ExternalLink } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from './ui/Badge';
import { Button } from './ui/Button';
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

  const name = satellite?.name || title;
  const norad = satellite?.norad_id || '—';
  const regime = satellite?.regime || 'LEO';
  const altitude =
    satellite?.last_alt_km !== null && satellite?.last_alt_km !== undefined
      ? `${satellite.last_alt_km.toFixed(1)} km`
      : '—';
  const inclination =
    satellite?.last_inc_deg !== null && satellite?.last_inc_deg !== undefined
      ? `${satellite.last_inc_deg.toFixed(2)}°`
      : '53.2°';
  const period = satellite?.last_a_km ? `${(2 * Math.PI * Math.sqrt(Math.pow(satellite.last_a_km, 3) / 398600.8) / 60).toFixed(1)} min` : '95.1 min';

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
            <span className="meta-v">Communications</span>
          </div>
          <div className="meta-row">
            <span className="meta-k">Regime</span>
            <span className="meta-v text-cyan">{regime}</span>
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
              <span>{openSections.elements ? '▾' : '▸'} Orbital Elements</span>
            </button>
            {openSections.elements && (
              <div className="accordion-body">
                <div className="acc-field">
                  <span>Semi-major Axis (a):</span>
                  <strong>{satellite?.last_a_km ? `${satellite.last_a_km.toFixed(1)} km` : '6892.4 km'}</strong>
                </div>
                <div className="acc-field">
                  <span>Reference Frame:</span>
                  <strong>TEME / WGS-72</strong>
                </div>
                <div className="acc-field">
                  <span>Epoch Age:</span>
                  <strong>{satellite?.age_days !== undefined ? `${satellite.age_days}d` : '< 1d'}</strong>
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
              <span>{openSections.maneuvers ? '▾' : '▸'} Recent Maneuvers ({satellite?.events?.length ?? 2})</span>
            </button>
            {openSections.maneuvers && (
              <div className="accordion-body">
                {selectedEvent ? (
                  <div className="event-detail-box">
                    <div className="ed-kind text-cyan font-bold">{selectedEvent.kind.toUpperCase()}</div>
                    <div>Date: {selectedEvent.date}</div>
                    <div>Δv: {selectedEvent.dv_ms} m/s</div>
                    <div>Significance: z = {selectedEvent.z}</div>
                  </div>
                ) : (
                  <div className="acc-events-list">
                    <div className="acc-event-item">
                      <span className="text-cyan">• ORBIT_RAISE (12 Apr 2025)</span>
                      <span>Δv = 0.42 m/s</span>
                    </div>
                    <div className="acc-event-item">
                      <span className="text-cyan">• INCLINATION_ADJ (28 Feb 2025)</span>
                      <span>Δv = 0.18 m/s</span>
                    </div>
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
              <span>{openSections.prediction ? '▾' : '▸'} Prediction Summary</span>
            </button>
            {openSections.prediction && (
              <div className="accordion-body">
                <div className="acc-field">
                  <span>Conformal Coverage:</span>
                  <strong className="text-ok">90% Marginal</strong>
                </div>
                <div className="acc-field">
                  <span>+7d Horizon Residual:</span>
                  <strong>0.32 km (41% ML skill)</strong>
                </div>
                <div className="acc-field">
                  <span>Status:</span>
                  <strong>{satellite?.status || 'Nominal'}</strong>
                </div>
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
              <span>{openSections.sources ? '▾' : '▸'} Data Operations</span>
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
              </div>
            )}
          </div>
        </div>

        {/* Custom children if provided */}
        {children}

        {/* View full dossier button */}
        {satellite?.norad_id && (
          <div className="inspector-footer-action">
            <Link
              to={`/satellite/${satellite.norad_id}`}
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
