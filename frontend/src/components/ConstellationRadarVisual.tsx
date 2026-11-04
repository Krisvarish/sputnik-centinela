import React from 'react';
import './ConstellationRadarVisual.css';

export const ConstellationRadarVisual: React.FC = () => {
  return (
    <div
      className="constellation-radar-container"
      role="img"
      aria-label="Orbital Constellation Radar Map illustrating LEO, MEO, and GEO orbital shells with verified observation ephemerides from the public catalog"
    >
      <svg viewBox="0 0 560 390" fill="none" xmlns="http://www.w3.org/2000/svg" className="constellation-svg">
        <defs>
          <pattern id="radar-fine-grid" width="24" height="24" patternUnits="userSpaceOnUse">
            <line x1="24" y1="0" x2="0" y2="0" stroke="rgba(57, 189, 213, 0.08)" strokeWidth="0.8" />
            <line x1="0" y1="24" x2="0" y2="0" stroke="rgba(57, 189, 213, 0.08)" strokeWidth="0.8" />
          </pattern>

          <radialGradient id="earth-core-grad" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#0B1422" />
            <stop offset="85%" stopColor="#14283D" />
            <stop offset="100%" stopColor="#1B3B59" />
          </radialGradient>

          {/* Radar Sweep Wedge */}
          <linearGradient id="radar-sweep-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="rgba(57, 189, 213, 0.18)" />
            <stop offset="80%" stopColor="rgba(57, 189, 213, 0.02)" />
            <stop offset="100%" stopColor="rgba(57, 189, 213, 0)" />
          </linearGradient>
        </defs>

        {/* Blueprint background grid */}
        <rect width="560" height="390" fill="url(#radar-fine-grid)" />
        <rect width="560" height="390" stroke="rgba(41, 43, 39, 0.14)" strokeWidth="1" fill="none" />

        {/* Crosshairs & Polar Angles */}
        <g opacity="0.4" stroke="var(--color-mineral-blue)" strokeWidth="0.75" strokeDasharray="2 4">
          <line x1="280" y1="24" x2="280" y2="366" />
          <line x1="24" y1="195" x2="536" y2="195" />
          <line x1="100" y1="70" x2="460" y2="320" />
          <line x1="100" y1="320" x2="460" y2="70" />
        </g>

        {/* Radar Sweep Beam */}
        <path
          d="M 280 195 L 440 80 A 165 165 0 0 1 445 130 Z"
          fill="url(#radar-sweep-grad)"
          className="radar-sweep-beam"
        />

        {/* Outer Orbit Shell: GEO (Geostationary Arc, r = 42,164 km) */}
        <circle cx="280" cy="195" r="162" stroke="rgba(155, 81, 224, 0.45)" strokeWidth="1" strokeDasharray="3 4" />
        <text x="285" y="44" className="mono radar-shell-label" fill="#8E44AD">GEO BELT · 35,786 KM</text>

        {/* Intermediate Orbit Shell: MEO (Navigation Constellations) */}
        <circle cx="280" cy="195" r="108" stroke="rgba(217, 130, 43, 0.45)" strokeWidth="1" strokeDasharray="2 3" />
        <text x="285" y="98" className="mono radar-shell-label" fill="#B56338">MEO SHELL · ~20,200 KM</text>

        {/* Inner Orbit Shell: LEO (Dense Observation Regime) */}
        <circle cx="280" cy="195" r="60" stroke="var(--color-signal-cyan)" strokeWidth="1.2" strokeDasharray="4 3" />
        <text x="285" y="145" className="mono radar-shell-label text-cyan" fill="var(--color-signal-cyan-dim)">LEO SHELL · 200–2,000 KM</text>

        {/* Earth Globe Core */}
        <circle cx="280" cy="195" r="32" fill="url(#earth-core-grad)" stroke="var(--color-signal-cyan)" strokeWidth="1.5" />
        <ellipse cx="280" cy="195" rx="32" ry="12" stroke="rgba(57, 189, 213, 0.45)" strokeWidth="0.8" strokeDasharray="2 2" fill="none" />
        <circle cx="280" cy="195" r="2.5" fill="var(--color-warm-white)" />
        <text x="280" y="198" textAnchor="middle" className="mono earth-tag" fill="var(--color-warm-white)">WGS-72</text>

        {/* Actual Monitored Objects */}
        {/* LEO Object: GLOBALSTAR M101 [100330] */}
        <g transform="translate(240, 155)">
          <path d="M 0 0 A 60 60 0 0 1 42 -12" stroke="var(--color-signal-cyan)" strokeWidth="2" fill="none" />
          <circle cx="42" cy="-12" r="3.5" fill="var(--color-signal-cyan)" />
          <line x1="42" y1="-12" x2="72" y2="-28" stroke="var(--color-signal-cyan)" strokeWidth="0.8" />
          <text x="78" y="-28" className="mono object-label" fill="var(--color-primary-ink)">GLOBALSTAR M101 [100330]</text>
          <text x="78" y="-18" className="mono object-sub text-cyan" fill="var(--color-signal-cyan-dim)">+1.39 km BURN DETECTED</text>
        </g>

        {/* LEO Object: ISS [25544] */}
        <g transform="translate(315, 230)">
          <circle cx="0" cy="0" r="3" fill="var(--color-primary-ink)" />
          <line x1="0" y1="0" x2="38" y2="15" stroke="rgba(41, 43, 39, 0.35)" strokeWidth="0.8" />
          <text x="44" y="16" className="mono object-label" fill="var(--color-primary-ink)">ISS (ZARYA) [25544]</text>
          <text x="44" y="27" className="mono object-sub" fill="var(--color-secondary-ink)">ALT 418.2 KM · INC 51.64°</text>
        </g>

        {/* GEO Object: ABS 2 [39508] */}
        <g transform="translate(400, 100)">
          <circle cx="0" cy="0" r="3.5" fill="#8E44AD" />
          <line x1="0" y1="0" x2="28" y2="-12" stroke="#8E44AD" strokeWidth="0.8" />
          <text x="34" y="-14" className="mono object-label" fill="var(--color-primary-ink)">ABS 2 [39508] GEO</text>
          <text x="34" y="-3" className="mono object-sub" fill="var(--color-secondary-ink)">35,788 KM · PERSISTENCE ACTIVE</text>
        </g>

        {/* Dossier Corner Card: Catalog Corpus Stamp */}
        <g transform="translate(20, 24)">
          <rect x="0" y="0" width="180" height="24" rx="2" fill="var(--color-sandstone)" stroke="rgba(41, 43, 39, 0.15)" strokeWidth="0.8" />
          <text x="10" y="16" className="mono hud-tag" fill="var(--color-primary-ink)">ASTRODYNAMICS CATALOG</text>
        </g>

        {/* Bottom Legend */}
        <g transform="translate(20, 360)">
          <text x="0" y="14" className="mono hud-stats" fill="var(--color-secondary-ink)">
            445 VERIFIED PROFILES · INTACT OBSERVATION GAPS · ZERO SIGN-IN
          </text>
        </g>
      </svg>
    </div>
  );
};
