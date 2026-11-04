import React from 'react';
import './ScientificArchitectureDiagram.css';

interface ScientificArchitectureDiagramProps {
  activeBeat?: number;
  onSelectBeat?: (beat: number) => void;
  className?: string;
}

export const ScientificArchitectureDiagram: React.FC<ScientificArchitectureDiagramProps> = ({
  activeBeat = 1,
  onSelectBeat,
  className = '',
}) => {
  return (
    <div
      className={`sci-architecture-container ${className}`}
      role="img"
      aria-label="Diagram of Sputnik Centinela's Tri-Stage Orbital Inference Pipeline: Raw Observation Ephemerides to Brouwer Physics Baseline to Conformal Uncertainty Calibration"
    >
      {/* Interactive Subsystem Stage Selector Tabstrip */}
      <div className="sci-diag-tabstrip mono" role="tablist" aria-label="Orbital Pipeline Stages">
        <button
          role="tab"
          aria-selected={activeBeat === 1}
          className={`stage-tab-btn ${activeBeat === 1 ? 'active' : ''}`}
          onClick={() => onSelectBeat && onSelectBeat(1)}
        >
          <span className="tab-idx">01</span>
          <span className="tab-name">01. INGESTION</span>
        </button>

        <button
          role="tab"
          aria-selected={activeBeat === 2}
          className={`stage-tab-btn ${activeBeat === 2 ? 'active' : ''}`}
          onClick={() => onSelectBeat && onSelectBeat(2)}
        >
          <span className="tab-idx">02</span>
          <span className="tab-name">02. PHYSICS ENGINE</span>
        </button>

        <button
          role="tab"
          aria-selected={activeBeat === 3}
          className={`stage-tab-btn ${activeBeat === 3 ? 'active' : ''}`}
          onClick={() => onSelectBeat && onSelectBeat(3)}
        >
          <span className="tab-idx">03</span>
          <span className="tab-name">03. CALIBRATION</span>
        </button>
      </div>

      <svg
        viewBox="0 0 680 400"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="sci-diag-svg"
      >
        <defs>
          {/* Technical blueprint millimeter grid */}
          <pattern id="arch-grid" width="20" height="20" patternUnits="userSpaceOnUse">
            <line x1="20" y1="0" x2="0" y2="0" stroke="rgba(57, 189, 213, 0.07)" strokeWidth="0.75" />
            <line x1="0" y1="20" x2="0" y2="0" stroke="rgba(57, 189, 213, 0.07)" strokeWidth="0.75" />
          </pattern>

          {/* Earth core shading */}
          <radialGradient id="earth-geoid-grad" cx="45%" cy="45%" r="55%">
            <stop offset="0%" stopColor="#14263B" />
            <stop offset="75%" stopColor="#0B1422" />
            <stop offset="100%" stopColor="#080E18" />
          </radialGradient>

          {/* Conformal 90% confidence cone gradient */}
          <linearGradient id="conformal-envelope-grad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="rgba(57, 189, 213, 0.35)" />
            <stop offset="50%" stopColor="rgba(57, 189, 213, 0.18)" />
            <stop offset="100%" stopColor="rgba(57, 189, 213, 0.06)" />
          </linearGradient>

          {/* Cyan Glow Filter */}
          <filter id="diag-glow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="2.5" result="blur" />
            <feComposite in="SourceGraphic" in2="blur" operator="over" />
          </filter>
        </defs>

        {/* Blueprint background grid & border */}
        <rect width="680" height="400" fill="url(#arch-grid)" />
        <rect width="680" height="400" stroke="rgba(41, 43, 39, 0.12)" strokeWidth="1" fill="none" />

        {/* =====================================================================
            STAGE 1: Earth Geoid & Primary Coordinate Frame
            ===================================================================== */}
        <g className="geoid-reference" transform="translate(130, 210)">
          {/* Earth WGS-72 Ellipsoid */}
          <circle cx="0" cy="0" r="64" fill="url(#earth-geoid-grad)" stroke="var(--color-signal-cyan)" strokeWidth="1.5" />
          <ellipse cx="0" cy="0" rx="64" ry="24" stroke="rgba(57, 189, 213, 0.35)" strokeWidth="0.8" strokeDasharray="3 3" />
          <line x1="0" y1="-78" x2="0" y2="78" stroke="rgba(57, 189, 213, 0.45)" strokeWidth="0.9" strokeDasharray="2 3" />
          <circle cx="0" cy="0" r="2.5" fill="var(--color-warm-white)" />

          <text x="0" y="4" textAnchor="middle" className="mono svg-geoid-tag" fill="var(--color-warm-white)">WGS-72</text>
          <text x="0" y="16" textAnchor="middle" className="mono svg-geoid-sub" fill="var(--color-mineral-blue)">R_E = 6378 km</text>

          {/* Polar Axis Label */}
          <text x="0" y="-84" textAnchor="middle" className="mono svg-micro" fill="var(--color-secondary-ink)">+Z POLAR AXIS</text>
        </g>

        {/* =====================================================================
            STAGE 1 SUBSYSTEM: Observation Ingestion & Gap Preservation
            ===================================================================== */}
        <g className={`subsystem-stage stage-observation ${activeBeat === 1 ? 'is-active' : ''}`}>
          {/* Ingestion Flight Arc */}
          <path
            d="M 60 125 C 90 80, 160 85, 230 115 C 280 135, 330 180, 370 215"
            stroke="var(--color-mineral-blue)"
            strokeWidth="2"
            fill="none"
            className="obs-trajectory-path"
          />

          {/* Historical Observation Epoch Nodes */}
          <circle cx="85" cy="104" r="3.5" fill="var(--color-primary-ink)" />
          <text x="85" y="94" textAnchor="middle" className="mono svg-node-lbl" fill="var(--color-primary-ink)">t_0</text>

          <circle cx="130" cy="92" r="3.5" fill="var(--color-primary-ink)" />
          <circle cx="175" cy="98" r="3.5" fill="var(--color-primary-ink)" />

          {/* Authentic Observation Gap (Dashed span between 180 and 260) */}
          <line x1="175" y1="98" x2="265" y2="135" stroke="var(--color-burnished-bronze)" strokeWidth="1.2" strokeDasharray="3 3" />
          <circle cx="265" cy="135" r="4" fill="var(--color-signal-cyan)" filter="url(#diag-glow)" />

          {/* Callout: Preserved Gap Annotation */}
          <g transform="translate(195, 70)">
            <rect x="0" y="0" width="135" height="24" rx="2" fill="var(--color-sandstone)" stroke="rgba(41, 43, 39, 0.15)" strokeWidth="0.8" />
            <text x="8" y="12" className="mono svg-callout-bold" fill="var(--color-primary-ink)">UNMEASURED GAP</text>
            <text x="8" y="21" className="mono svg-callout-dim" fill="var(--color-secondary-ink)">Zero synthetic interpolation</text>
          </g>

          {/* Ingestion Data Badge */}
          <g transform="translate(24, 28)">
            <rect x="0" y="0" width="170" height="26" rx="2" fill="var(--color-warm-white)" stroke="var(--color-mineral-blue)" strokeWidth="1" />
            <circle cx="12" cy="13" r="3" fill="var(--color-status-ok)" />
            <text x="22" y="16" className="mono svg-badge-text" fill="var(--color-primary-ink)">01 · CELESTRAK / GP INGEST</text>
          </g>
        </g>

        {/* =====================================================================
            STAGE 2 SUBSYSTEM: Analytical Physics Propagation (J2 Drift)
            ===================================================================== */}
        <g className={`subsystem-stage stage-physics ${activeBeat === 2 ? 'is-active' : ''}`}>
          {/* Brouwer Mean Orbital Ellipse Continuation */}
          <path
            d="M 265 135 C 310 160, 350 190, 395 210 C 440 230, 480 235, 520 230"
            stroke="var(--color-signal-cyan)"
            strokeWidth="2.4"
            fill="none"
            strokeDasharray={activeBeat === 2 ? 'none' : '4 3'}
            className="physics-brouwer-track"
          />

          {/* J2 Oblateness Precession Vector Arrow */}
          <path
            d="M 395 210 Q 430 170, 470 178"
            stroke="var(--color-technical-copper)"
            strokeWidth="1.8"
            strokeDasharray="3 3"
            fill="none"
          />
          <polygon points="475,179 466,174 468,183" fill="var(--color-technical-copper)" />

          {/* Secular J2 Equation Callout */}
          <g transform="translate(370, 130)">
            <rect x="0" y="0" width="168" height="34" rx="2" fill="var(--color-warm-white)" stroke="var(--color-technical-copper)" strokeWidth="1" />
            <text x="8" y="14" className="mono svg-callout-bold" fill="var(--color-technical-copper)">Brouwer-Lyddane Mean</text>
            <text x="8" y="27" className="mono svg-callout-dim" fill="var(--color-secondary-ink)">dΩ/dt = -3/2 J2 (RE/p)² n cos(i)</text>
          </g>

          {/* Anchor Node: Latest Observation t_k */}
          <circle cx="395" cy="210" r="5" fill="var(--color-aerospace-navy)" stroke="var(--color-signal-cyan)" strokeWidth="2" />
          <text x="395" y="228" textAnchor="middle" className="mono svg-node-lbl text-cyan" fill="var(--color-signal-cyan)">EPOCH t_k</text>
        </g>

        {/* =====================================================================
            STAGE 3 SUBSYSTEM: Conformal Uncertainty Calibration & Forecasts
            ===================================================================== */}
        <g className={`subsystem-stage stage-conformal ${activeBeat === 3 ? 'is-active' : ''}`}>
          {/* Conformal 90% Confidence Envelope Cone */}
          <polygon
            points="395,210 520,185 640,160 640,300 520,275 395,210"
            fill="url(#conformal-envelope-grad)"
            className="conformal-envelope-area"
          />

          {/* Upper & Lower Conformal Boundaries */}
          <path d="M 395 210 L 520 185 L 640 160" stroke="var(--color-signal-cyan)" strokeWidth="1.4" strokeDasharray="4 3" />
          <path d="M 395 210 L 520 275 L 640 300" stroke="var(--color-signal-cyan)" strokeWidth="1.4" strokeDasharray="4 3" />

          {/* Central Calibrated Forecast Line */}
          <line x1="395" y1="210" x2="640" y2="230" stroke="var(--color-primary-ink)" strokeWidth="2" />

          {/* Forecast Horizon Anchors */}
          {/* +1d Horizon */}
          <g transform="translate(460, 215)">
            <line x1="0" y1="-15" x2="0" y2="15" stroke="rgba(57, 189, 213, 0.6)" strokeWidth="1" strokeDasharray="2 2" />
            <circle cx="0" cy="0" r="3.5" fill="var(--color-signal-cyan)" />
            <text x="0" y="-20" textAnchor="middle" className="mono svg-horizon-tag" fill="var(--color-primary-ink)">+1d</text>
          </g>

          {/* +7d Horizon (LEO ML Active) */}
          <g transform="translate(520, 222)">
            <line x1="0" y1="-32" x2="0" y2="32" stroke="rgba(57, 189, 213, 0.7)" strokeWidth="1.2" strokeDasharray="2 2" />
            <circle cx="0" cy="0" r="4.5" fill="var(--color-signal-cyan)" filter="url(#diag-glow)" />
            <text x="0" y="-36" textAnchor="middle" className="mono svg-horizon-bold text-cyan" fill="var(--color-signal-cyan)">+7d (41% SKILL)</text>
          </g>

          {/* +14d Horizon */}
          <g transform="translate(580, 226)">
            <line x1="0" y1="-50" x2="0" y2="50" stroke="rgba(57, 189, 213, 0.6)" strokeWidth="1" strokeDasharray="2 2" />
            <circle cx="0" cy="0" r="3.5" fill="var(--color-signal-cyan)" />
            <text x="0" y="-55" textAnchor="middle" className="mono svg-horizon-tag" fill="var(--color-primary-ink)">+14d</text>
          </g>

          {/* +30d Horizon */}
          <g transform="translate(640, 230)">
            <line x1="0" y1="-68" x2="0" y2="68" stroke="rgba(57, 189, 213, 0.6)" strokeWidth="1" strokeDasharray="2 2" />
            <circle cx="0" cy="0" r="4" fill="var(--color-primary-ink)" />
            <text x="0" y="-74" textAnchor="middle" className="mono svg-horizon-tag" fill="var(--color-primary-ink)">+30d</text>
          </g>

          {/* Conformal Calibration Callout Box */}
          <g transform="translate(470, 335)">
            <rect x="0" y="0" width="190" height="36" rx="2" fill="#132034" stroke="var(--color-signal-cyan)" strokeWidth="1" />
            <text x="10" y="15" className="mono svg-callout-bold text-cyan" fill="var(--color-signal-cyan)">90% Conformal Bounds</text>
            <text x="10" y="28" className="mono svg-callout-dim" fill="var(--color-warm-white)">Held-out split: s_i = |y_i - ŷ_i|</text>
          </g>
        </g>

        {/* Footer Provenance Stamp */}
        <g transform="translate(24, 370)">
          <line x1="0" y1="0" x2="632" y2="0" stroke="rgba(41, 43, 39, 0.12)" strokeWidth="1" />
          <text x="0" y="16" className="mono svg-footer-stamp" fill="var(--color-secondary-ink)">
            PROVENANCE: INDUCTIVE SPLIT-CONFORMAL INFERENCE (α = 0.10) OVER 404 HELD-OUT FLIGHT TRAJECTORIES
          </text>
        </g>
      </svg>
    </div>
  );
};
