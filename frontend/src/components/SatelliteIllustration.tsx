import React, { useEffect, useRef } from 'react';
import './SatelliteIllustration.css';

interface SatelliteIllustrationProps {
  className?: string;
}

export const SatelliteIllustration: React.FC<SatelliteIllustrationProps> = ({ className = '' }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const busGroupRef = useRef<SVGGElement>(null);

  // Bounded scroll response: gentle translation and micro-rotation without extreme tilts
  useEffect(() => {
    let ticking = false;

    const onScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          const scrollY = window.scrollY;
          if (scrollY < 900) {
            if (containerRef.current) {
              const translateY = scrollY * 0.07;
              const opacity = Math.max(0.3, 1 - scrollY / 750);
              containerRef.current.style.transform = `translate3d(0, ${translateY}px, 0)`;
              containerRef.current.style.opacity = `${opacity}`;
            }
            if (busGroupRef.current) {
              const rot = -11 + Math.min(2.0, scrollY * 0.0025);
              busGroupRef.current.style.transform = `translate(370px, 260px) rotate(${rot}deg)`;
            }
          }
          ticking = false;
        });
        ticking = true;
      }
    };

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!prefersReducedMotion) {
      window.addEventListener('scroll', onScroll, { passive: true });
    }

    return () => {
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className={`satellite-illustration-container ${className}`}
      role="img"
      aria-label="Original technical engineering blueprint schematic of a remote-sensing satellite in Low Earth Orbit with deployable triple-junction GaAs solar wings, nadir multispectral imager, X-band zenith antenna, and orbital reference arcs"
    >
      <svg
        viewBox="0 0 760 520"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="satellite-svg"
      >
        <defs>
          {/* Aerospace blueprint fine coordinate grid */}
          <pattern id="sat-blueprint-grid" width="28" height="28" patternUnits="userSpaceOnUse">
            <path d="M 28 0 L 0 0 0 28" fill="none" stroke="rgba(57, 189, 213, 0.07)" strokeWidth="0.75" />
            <circle cx="28" cy="28" r="0.75" fill="rgba(41, 43, 39, 0.12)" />
          </pattern>

          {/* Solar cell panel gradient */}
          <linearGradient id="sat-solar-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#0B1422" />
            <stop offset="50%" stopColor="#14263B" />
            <stop offset="100%" stopColor="#0C1B2E" />
          </linearGradient>

          {/* Nadir sensor optical cone gradient */}
          <linearGradient id="sat-nadir-grad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="rgba(57, 189, 213, 0.24)" />
            <stop offset="70%" stopColor="rgba(57, 189, 213, 0.06)" />
            <stop offset="100%" stopColor="rgba(57, 189, 213, 0)" />
          </linearGradient>

          {/* Signal beacon filter */}
          <filter id="sat-glow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="2.5" result="blur" />
            <feComposite in="SourceGraphic" in2="blur" operator="over" />
          </filter>
        </defs>

        {/* Blueprint background grid */}
        <rect width="760" height="520" fill="url(#sat-blueprint-grid)" opacity="0.9" />

        {/* Orbital Trajectories & Coordinate Frame Layer */}
        <g className="orbital-reference-layer">
          {/* Primary Keplerian Orbit Ellipse */}
          <ellipse
            cx="370"
            cy="260"
            rx="335"
            ry="190"
            className="sat-orbit-primary orbital-arc-primary"
            stroke="var(--color-mineral-blue)"
            strokeWidth="1.2"
            strokeDasharray="6 7"
            transform="rotate(-15 370 260)"
          />

          {/* Secondary Equatorial Reference Plane */}
          <ellipse
            cx="370"
            cy="260"
            rx="305"
            ry="80"
            className="sat-orbit-secondary"
            stroke="rgba(57, 189, 213, 0.3)"
            strokeWidth="1"
            strokeDasharray="3 5"
            transform="rotate(6 370 260)"
          />

          {/* Nodal Line Axis */}
          <line
            x1="120"
            y1="375"
            x2="620"
            y2="145"
            stroke="rgba(57, 189, 213, 0.4)"
            strokeWidth="0.85"
            strokeDasharray="4 4"
          />

          {/* Ascending Node Beacon */}
          <g transform="translate(620, 145)">
            <circle cx="0" cy="0" r="10" className="sat-node-pulse" fill="none" stroke="var(--color-signal-cyan)" strokeWidth="1" />
            <circle cx="0" cy="0" r="3.5" fill="var(--color-signal-cyan)" filter="url(#sat-glow)" />
            <text x="14" y="4" className="svg-label mono text-cyan" fill="var(--color-signal-cyan)">Ω = 142.84° ASCENDING NODE</text>
          </g>

          {/* Honest Technical Blueprint Frame Annotations */}
          <g className="archival-marks" stroke="var(--color-mineral-blue)" strokeWidth="1">
            {/* Top Left: Model identification */}
            <path d="M 24 24 L 24 42 M 24 24 L 42 24" />
            <text x="30" y="38" className="svg-label mono" fill="var(--color-secondary-ink)" stroke="none">REPRESENTATIVE LEO SPACECRAFT BUS</text>
            <text x="30" y="51" className="svg-sublabel mono" fill="var(--color-secondary-ink)" stroke="none">REFERENCE FRAME: TEME // BROUWER MEAN</text>

            {/* Top Right: System class */}
            <path d="M 736 24 L 736 42 M 736 24 L 718 24" />
            <text x="730" y="38" textAnchor="end" className="svg-label mono" fill="var(--color-secondary-ink)" stroke="none">ORBITAL INCLINATION CLASS: SSO</text>
            <text x="730" y="51" textAnchor="end" className="svg-sublabel mono" fill="var(--color-secondary-ink)" stroke="none">SECULAR DRIFT: J2 NODAL RATE</text>

            {/* Bottom Left: Nadir vector coordinate */}
            <path d="M 24 496 L 24 478 M 24 496 L 42 496" />
            <text x="30" y="490" className="svg-label mono" fill="var(--color-secondary-ink)" stroke="none">+Z NADIR OPTICAL SENSOR VECTOR</text>

            {/* Bottom Right: Geoid specification */}
            <path d="M 736 496 L 736 478 M 736 496 L 718 496" />
            <text x="730" y="490" textAnchor="end" className="svg-label mono" fill="var(--color-secondary-ink)" stroke="none">WGS-72 REFERENCE GEOID MODEL</text>
          </g>
        </g>

        {/* Central Spacecraft Bus Assembly (Centered at 370, 260) */}
        <g
          ref={busGroupRef}
          className="sat-bus-assembly satellite-bus"
          transform="translate(370, 260) rotate(-11)"
        >
          {/* Nadir Optical Sensor Projection Cone */}
          <polygon
            points="-20,90 20,90 56,225 -56,225"
            fill="url(#sat-nadir-grad)"
            className="sat-nadir-cone nadir-scan-cone"
          />

          {/* Port Solar Wing (Left) */}
          <g className="sat-wing sat-wing-port" transform="translate(-68, 0)">
            {/* Deployable Trusses */}
            <line x1="0" y1="0" x2="-85" y2="0" stroke="var(--color-signal-cyan)" strokeWidth="2.2" />
            <line x1="-32" y1="-8" x2="-32" y2="8" stroke="var(--color-mineral-blue)" strokeWidth="1.2" />
            <line x1="-64" y1="-8" x2="-64" y2="8" stroke="var(--color-mineral-blue)" strokeWidth="1.2" />

            {/* Inboard Panel */}
            <rect x="-170" y="-46" width="82" height="92" rx="2" fill="url(#sat-solar-grad)" stroke="var(--color-signal-cyan)" strokeWidth="1.4" />
            <line x1="-129" y1="-46" x2="-129" y2="46" stroke="rgba(57, 189, 213, 0.45)" strokeWidth="0.8" />
            <line x1="-170" y1="-23" x2="-88" y2="-23" stroke="rgba(57, 189, 213, 0.4)" strokeWidth="0.8" />
            <line x1="-170" y1="0" x2="-88" y2="0" stroke="rgba(57, 189, 213, 0.6)" strokeWidth="1" />
            <line x1="-170" y1="23" x2="-88" y2="23" stroke="rgba(57, 189, 213, 0.4)" strokeWidth="0.8" />

            {/* Outboard Panel */}
            <rect x="-258" y="-46" width="82" height="92" rx="2" fill="url(#sat-solar-grad)" stroke="var(--color-signal-cyan)" strokeWidth="1.4" />
            <line x1="-217" y1="-46" x2="-217" y2="46" stroke="rgba(57, 189, 213, 0.45)" strokeWidth="0.8" />
            <line x1="-258" y1="-23" x2="-176" y2="-23" stroke="rgba(57, 189, 213, 0.4)" strokeWidth="0.8" />
            <line x1="-258" y1="0" x2="-176" y2="0" stroke="rgba(57, 189, 213, 0.6)" strokeWidth="1" />
            <line x1="-258" y1="23" x2="-176" y2="23" stroke="rgba(57, 189, 213, 0.4)" strokeWidth="0.8" />

            {/* Wingtip Magnetometer / RCS Probe */}
            <line x1="-258" y1="0" x2="-282" y2="0" stroke="var(--color-signal-cyan)" strokeWidth="1.4" />
            <circle cx="-282" cy="0" r="3" fill="var(--color-signal-cyan)" />
          </g>

          {/* Starboard Solar Wing (Right) */}
          <g className="sat-wing sat-wing-starboard" transform="translate(68, 0)">
            <line x1="0" y1="0" x2="85" y2="0" stroke="var(--color-signal-cyan)" strokeWidth="2.2" />
            <line x1="32" y1="-8" x2="32" y2="8" stroke="var(--color-mineral-blue)" strokeWidth="1.2" />
            <line x1="64" y1="-8" x2="64" y2="8" stroke="var(--color-mineral-blue)" strokeWidth="1.2" />

            {/* Inboard Panel */}
            <rect x="88" y="-46" width="82" height="92" rx="2" fill="url(#sat-solar-grad)" stroke="var(--color-signal-cyan)" strokeWidth="1.4" />
            <line x1="129" y1="-46" x2="129" y2="46" stroke="rgba(57, 189, 213, 0.45)" strokeWidth="0.8" />
            <line x1="88" y1="-23" x2="170" y2="-23" stroke="rgba(57, 189, 213, 0.4)" strokeWidth="0.8" />
            <line x1="88" y1="0" x2="170" y2="0" stroke="rgba(57, 189, 213, 0.6)" strokeWidth="1" />
            <line x1="88" y1="23" x2="170" y2="23" stroke="rgba(57, 189, 213, 0.4)" strokeWidth="0.8" />

            {/* Outboard Panel */}
            <rect x="176" y="-46" width="82" height="92" rx="2" fill="url(#sat-solar-grad)" stroke="var(--color-signal-cyan)" strokeWidth="1.4" />
            <line x1="217" y1="-46" x2="217" y2="46" stroke="rgba(57, 189, 213, 0.45)" strokeWidth="0.8" />
            <line x1="176" y1="-23" x2="258" y2="-23" stroke="rgba(57, 189, 213, 0.4)" strokeWidth="0.8" />
            <line x1="176" y1="0" x2="258" y2="0" stroke="rgba(57, 189, 213, 0.6)" strokeWidth="1" />
            <line x1="176" y1="23" x2="258" y2="23" stroke="rgba(57, 189, 213, 0.4)" strokeWidth="0.8" />

            {/* Wingtip Attitude Thruster Probe */}
            <line x1="258" y1="0" x2="282" y2="0" stroke="var(--color-signal-cyan)" strokeWidth="1.4" />
            <circle cx="282" cy="0" r="3" fill="var(--color-signal-cyan)" />
          </g>

          {/* Central Structural Spacecraft Bus (Aerospace Hexagonal Truss) */}
          <polygon
            points="-60,-72 60,-72 74,0 60,72 -60,72 -74,0"
            fill="var(--color-aerospace-navy)"
            stroke="var(--color-signal-cyan)"
            strokeWidth="2"
          />

          {/* Internal Structural Trusses & MLI Thermal Blanket Hatching */}
          <line x1="-50" y1="-46" x2="50" y2="-46" stroke="rgba(57, 189, 213, 0.35)" strokeWidth="1" />
          <line x1="-56" y1="0" x2="56" y2="0" stroke="rgba(194, 125, 56, 0.7)" strokeWidth="1.2" strokeDasharray="3 3" />
          <line x1="-50" y1="46" x2="50" y2="46" stroke="rgba(57, 189, 213, 0.35)" strokeWidth="1" />

          {/* Star Trackers & Optical Navigation Sensors */}
          <circle cx="-30" cy="-28" r="7.5" fill="#132034" stroke="var(--color-signal-cyan)" strokeWidth="1.2" />
          <circle cx="-30" cy="-28" r="2.8" fill="var(--color-signal-cyan)" />
          <circle cx="30" cy="-28" r="7.5" fill="#132034" stroke="var(--color-signal-cyan)" strokeWidth="1.2" />
          <circle cx="30" cy="-28" r="2.8" fill="var(--color-signal-cyan)" />

          {/* Earth-Facing Nadir Optical Telescope Module */}
          <rect x="-24" y="64" width="48" height="40" rx="2" fill="#132034" stroke="var(--color-signal-cyan)" strokeWidth="1.6" />
          <line x1="-18" y1="78" x2="18" y2="78" stroke="rgba(57, 189, 213, 0.6)" strokeWidth="1.2" />
          <ellipse cx="0" cy="104" rx="20" ry="7" fill="var(--color-aerospace-navy)" stroke="var(--color-signal-cyan)" strokeWidth="1.4" />
          <circle cx="0" cy="104" r="3.5" fill="var(--color-signal-cyan)" />

          {/* Zenith-Facing High-Gain Parabolic Telemetry Dish */}
          <path
            d="M -44 -72 Q 0 -126 44 -72"
            fill="none"
            stroke="var(--color-signal-cyan)"
            strokeWidth="1.8"
          />
          <line x1="0" y1="-72" x2="0" y2="-108" stroke="var(--color-signal-cyan)" strokeWidth="1.4" />
          <line x1="-28" y1="-80" x2="0" y2="-108" stroke="rgba(57, 189, 213, 0.55)" strokeWidth="1" />
          <line x1="28" y1="-80" x2="0" y2="-108" stroke="rgba(57, 189, 213, 0.55)" strokeWidth="1" />
          <circle cx="0" cy="-110" r="3.5" fill="var(--color-signal-cyan)" filter="url(#sat-glow)" />

          {/* Hydrazine Attitude Control Micro-Nozzles */}
          <polygon points="-74,-8 -82,-14 -82,-2" fill="var(--color-mineral-blue)" stroke="var(--color-signal-cyan)" strokeWidth="0.8" />
          <polygon points="74,-8 82,-14 82,-2" fill="var(--color-mineral-blue)" stroke="var(--color-signal-cyan)" strokeWidth="0.8" />

          {/* Nadir Flight Vector Indicator */}
          <line x1="0" y1="106" x2="0" y2="152" stroke="var(--color-signal-cyan)" strokeWidth="1.2" strokeDasharray="3 3" />
          <polygon points="0,158 -4,150 4,150" fill="var(--color-signal-cyan)" />
        </g>

        {/* Numbered Technical Callouts Layer (Anchored, non-crossing, generous padding) */}
        <g className="sat-callout-layer">
          {/* Callout 01: Zenith Telemetry Antenna (Top-Right Quadrant) */}
          <g className="callout-entry callout-01">
            <path d="M 370 148 L 370 78 L 472 78" className="callout-line" stroke="var(--color-signal-cyan)" strokeWidth="1" fill="none" />
            <circle cx="370" cy="148" r="3" fill="var(--color-signal-cyan)" />
            <rect x="478" y="68" width="22" height="16" rx="2" fill="var(--color-sandstone)" />
            <text x="489" y="80" textAnchor="middle" className="callout-num mono" fill="var(--color-primary-ink)">01</text>
            <text x="508" y="74" className="callout-title mono" fill="var(--color-primary-ink)">X-BAND HIGH-GAIN FEED</text>
            <text x="508" y="88" className="callout-desc mono" fill="var(--color-secondary-ink)">8.4 GHz Telemetry Downlink</text>
          </g>

          {/* Callout 02: Solar Wing Photovoltaic Array (Right Quadrant) */}
          <g className="callout-entry callout-02">
            <path d="M 570 260 L 610 205 L 642 205" className="callout-line" stroke="var(--color-signal-cyan)" strokeWidth="1" fill="none" />
            <circle cx="570" cy="260" r="3" fill="var(--color-signal-cyan)" />
            <rect x="648" y="195" width="22" height="16" rx="2" fill="var(--color-sandstone)" />
            <text x="659" y="207" textAnchor="middle" className="callout-num mono" fill="var(--color-primary-ink)">02</text>
            <text x="659" y="224" textAnchor="middle" className="callout-title mono" fill="var(--color-primary-ink)">TRIPLE-JUNCTION GaAs</text>
            <text x="659" y="237" textAnchor="middle" className="callout-desc mono" fill="var(--color-secondary-ink)">3.4 kW BOL Solar Generation</text>
          </g>

          {/* Callout 03: Earth Observation Payload (Bottom Quadrant) */}
          <g className="callout-entry callout-03">
            <path d="M 370 370 L 370 435 L 260 435" className="callout-line" stroke="var(--color-signal-cyan)" strokeWidth="1" fill="none" />
            <circle cx="370" cy="370" r="3" fill="var(--color-signal-cyan)" />
            <rect x="230" y="425" width="22" height="16" rx="2" fill="var(--color-sandstone)" />
            <text x="241" y="437" textAnchor="middle" className="callout-num mono" fill="var(--color-primary-ink)">03</text>
            <text x="220" y="431" textAnchor="end" className="callout-title mono" fill="var(--color-primary-ink)">MULTISPECTRAL IMAGER</text>
            <text x="220" y="445" textAnchor="end" className="callout-desc mono" fill="var(--color-secondary-ink)">Nadir 0.85m GSD · Optical Sensor</text>
          </g>

          {/* Callout 04: Reaction Control & Station Keeping (Left Quadrant) */}
          <g className="callout-entry callout-04">
            <path d="M 180 260 L 115 260 L 115 315 L 75 315" className="callout-line" stroke="var(--color-signal-cyan)" strokeWidth="1" fill="none" />
            <circle cx="180" cy="260" r="3" fill="var(--color-signal-cyan)" />
            <rect x="45" y="305" width="22" height="16" rx="2" fill="var(--color-sandstone)" />
            <text x="56" y="317" textAnchor="middle" className="callout-num mono" fill="var(--color-primary-ink)">04</text>
            <text x="75" y="336" className="callout-title mono" fill="var(--color-primary-ink)">STATION-KEEPING</text>
            <text x="75" y="349" className="callout-desc mono" fill="var(--color-secondary-ink)">Hydrazine Micro-Thrusters (Δv)</text>
          </g>
        </g>
      </svg>
    </div>
  );
};
