import React, { useState, useCallback, useRef, useEffect, KeyboardEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { DOSSIER_SPECIMENS, DossierSpecimen } from './dossierExplorerData';
import './ArchitecturalDossierExplorer.css';

/**
 * Specimen 0: STARLINK-31527
 * Flat-Panel Bus + Single Solar Array + Kr-Ion Thruster Plume
 */
const StarlinkCadSvg: React.FC = () => (
  <g aria-label="STARLINK-31527 CAD orthographic plan and side elevation">
    {/* Plan View with Animated Photovoltaic Shimmer */}
    <rect x="78" y="34" width="118" height="38" fill="rgba(44, 181, 212, 0.1)" stroke="#2cb5d4" strokeWidth="1.2" className="cad-pv-panel" />
    <line x1="98" y1="34" x2="98" y2="72" stroke="rgba(44, 181, 212, 0.4)" strokeWidth="0.8" />
    <line x1="118" y1="34" x2="118" y2="72" stroke="rgba(44, 181, 212, 0.4)" strokeWidth="0.8" />
    <line x1="138" y1="34" x2="138" y2="72" stroke="rgba(44, 181, 212, 0.4)" strokeWidth="0.8" />
    <line x1="158" y1="34" x2="158" y2="72" stroke="rgba(44, 181, 212, 0.4)" strokeWidth="0.8" />
    <line x1="178" y1="34" x2="178" y2="72" stroke="rgba(44, 181, 212, 0.4)" strokeWidth="0.8" />
    <line x1="78" y1="47" x2="196" y2="47" stroke="rgba(44, 181, 212, 0.3)" strokeWidth="0.8" />
    <line x1="78" y1="60" x2="196" y2="60" stroke="rgba(44, 181, 212, 0.3)" strokeWidth="0.8" />

    {/* Shimmer Light Bar */}
    <line x1="82" y1="34" x2="82" y2="72" stroke="rgba(226, 241, 255, 0.65)" strokeWidth="2" className="cad-solar-shimmer" />

    <line x1="196" y1="44" x2="210" y2="49" stroke="#e2f1ff" strokeWidth="1.2" />
    <line x1="196" y1="62" x2="210" y2="57" stroke="#e2f1ff" strokeWidth="1.2" />
    <rect x="210" y="38" width="44" height="30" fill="#0d1b2e" stroke="#e2f1ff" strokeWidth="1.4" />
    <rect x="215" y="42" width="15" height="22" fill="none" stroke="rgba(226, 241, 255, 0.5)" strokeWidth="0.9" />
    <rect x="234" y="42" width="15" height="22" fill="none" stroke="rgba(44, 181, 212, 0.7)" strokeWidth="0.9" />

    {/* Pulsating Kr-Ion Thruster Plume */}
    <polygon points="254,49 284,40 284,66 254,57" fill="rgba(44, 181, 212, 0.28)" stroke="#2cb5d4" strokeWidth="1.2" strokeDasharray="3 2" className="cad-thruster-plume" />
    <circle cx="268" cy="53" r="1.5" fill="#7dd3fc" className="cad-plume-particle p-1" />
    <circle cx="278" cy="48" r="1.2" fill="#7dd3fc" className="cad-plume-particle p-2" />
    <circle cx="282" cy="58" r="1.4" fill="#7dd3fc" className="cad-plume-particle p-3" />
    <text x="260" y="35" fill="#2cb5d4" fontSize="9.5" fontWeight="600" fontFamily="'JetBrains Mono', ui-monospace, monospace">KR-ION PLUME</text>

    {/* Side Elevation */}
    <line x1="78" y1="108" x2="210" y2="108" stroke="#2cb5d4" strokeWidth="2" />
    <rect x="210" y="103" width="44" height="9" fill="#0d1b2e" stroke="#e2f1ff" strokeWidth="1.2" />
    {/* Phased Array Downlink Radiation Fan */}
    <polygon points="218,112 198,142 238,142" fill="rgba(44, 181, 212, 0.15)" stroke="rgba(44, 181, 212, 0.65)" strokeWidth="0.9" strokeDasharray="2 2" className="cad-phased-array-beam" />
    <polygon points="242,112 222,142 262,142" fill="rgba(44, 181, 212, 0.15)" stroke="rgba(44, 181, 212, 0.65)" strokeWidth="0.9" strokeDasharray="2 2" className="cad-phased-array-beam" />
    <line x1="78" y1="22" x2="254" y2="22" stroke="#647890" strokeWidth="0.8" />
    <line x1="78" y1="18" x2="78" y2="26" stroke="#647890" strokeWidth="0.8" />
    <line x1="254" y1="18" x2="254" y2="26" stroke="#647890" strokeWidth="0.8" />
    <text x="122" y="18" fill="#94a3b8" fontSize="9.5" fontFamily="'JetBrains Mono', ui-monospace, monospace">ARRAY SPAN: 8.10m</text>
    <text x="10" y="111" fill="#647890" fontSize="9.5" fontFamily="'JetBrains Mono', ui-monospace, monospace">SIDE ELEV</text>
    <text x="10" y="42" fill="#647890" fontSize="9.5" fontFamily="'JetBrains Mono', ui-monospace, monospace">PLAN VIEW</text>
  </g>
);

/**
 * Specimen 1: ISS (ZARYA)
 * Integrated Truss Spine + 4 Pairs of Solar Array Wings + Pressurized Modules + Progress Vector
 */
const IssCadSvg: React.FC = () => (
  <g aria-label="ISS (ZARYA) CAD orthographic integrated truss and solar array structure">
    {/* Main Integrated Truss Horizontal Spine */}
    <line x1="72" y1="79" x2="268" y2="79" stroke="#e2f1ff" strokeWidth="2.2" />
    {/* 4 Pairs of Solar Array Wings with Gimbal Shimmer */}
    <rect x="80" y="28" width="18" height="44" fill="rgba(44, 181, 212, 0.14)" stroke="#2cb5d4" strokeWidth="1.1" className="iss-array-wing" />
    <rect x="80" y="86" width="18" height="44" fill="rgba(44, 181, 212, 0.14)" stroke="#2cb5d4" strokeWidth="1.1" className="iss-array-wing" />
    <rect x="104" y="28" width="18" height="44" fill="rgba(44, 181, 212, 0.14)" stroke="#2cb5d4" strokeWidth="1.1" className="iss-array-wing" />
    <rect x="104" y="86" width="18" height="44" fill="rgba(44, 181, 212, 0.14)" stroke="#2cb5d4" strokeWidth="1.1" className="iss-array-wing" />
    <rect x="218" y="28" width="18" height="44" fill="rgba(44, 181, 212, 0.14)" stroke="#2cb5d4" strokeWidth="1.1" className="iss-array-wing" />
    <rect x="218" y="86" width="18" height="44" fill="rgba(44, 181, 212, 0.14)" stroke="#2cb5d4" strokeWidth="1.1" className="iss-array-wing" />
    <rect x="242" y="28" width="18" height="44" fill="rgba(44, 181, 212, 0.14)" stroke="#2cb5d4" strokeWidth="1.1" className="iss-array-wing" />
    <rect x="242" y="86" width="18" height="44" fill="rgba(44, 181, 212, 0.14)" stroke="#2cb5d4" strokeWidth="1.1" className="iss-array-wing" />
    {/* Central Pressurized Module Stack */}
    <rect x="156" y="42" width="18" height="76" fill="#0d1b2e" stroke="#e2f1ff" strokeWidth="1.4" />
    <rect x="138" y="64" width="54" height="14" fill="#0d1b2e" stroke="#e2f1ff" strokeWidth="1.2" />
    {/* Animated Flashing Docking Port Beacon */}
    <circle cx="165" cy="42" r="2.5" fill="#38bdf8" className="iss-docking-beacon" />
    {/* Animated Progress Aft Reboost Thruster Plume */}
    <polygon points="165,118 152,146 178,146" fill="rgba(234, 179, 8, 0.35)" stroke="#eab308" strokeWidth="1.2" strokeDasharray="2 2" className="iss-reboost-plume" />
    <text x="182" y="138" fill="#eab308" fontSize="9.5" fontWeight="600" fontFamily="'JetBrains Mono', ui-monospace, monospace">PROGRESS REBOOST ΔV</text>
    <line x1="72" y1="18" x2="268" y2="18" stroke="#647890" strokeWidth="0.8" />
    <text x="120" y="14" fill="#94a3b8" fontSize="9.5" fontFamily="'JetBrains Mono', ui-monospace, monospace">TRUSS SPAN: 109.0m</text>
  </g>
);

/**
 * Specimen 2: COSMOS-2558
 * SSO Co-Orbital Inspector — Octagonal Optical Bus + Cantilevered Solar Wings + Boresight Cone
 */
const CosmosCadSvg: React.FC = () => (
  <g aria-label="COSMOS-2558 CAD orthographic optical inspection bus schematic">
    {/* Left & Right Cantilevered Solar Wings */}
    <polygon points="78,46 136,56 136,88 78,78" fill="rgba(44, 181, 212, 0.12)" stroke="#2cb5d4" strokeWidth="1.2" />
    <polygon points="252,46 194,56 194,88 252,78" fill="rgba(44, 181, 212, 0.12)" stroke="#2cb5d4" strokeWidth="1.2" />
    <line x1="98" y1="49" x2="98" y2="81" stroke="rgba(44, 181, 212, 0.4)" strokeWidth="0.8" />
    <line x1="118" y1="53" x2="118" y2="85" stroke="rgba(44, 181, 212, 0.4)" strokeWidth="0.8" />
    <line x1="214" y1="53" x2="214" y2="85" stroke="rgba(44, 181, 212, 0.4)" strokeWidth="0.8" />
    <line x1="234" y1="49" x2="234" y2="81" stroke="rgba(44, 181, 212, 0.4)" strokeWidth="0.8" />
    {/* Central Optical Reconnaissance Barrel & Octagonal Service Bus */}
    <polygon points="150,42 180,42 192,56 192,88 180,102 150,102 138,88 138,56" fill="#0d1b2e" stroke="#e2f1ff" strokeWidth="1.4" />
    <circle cx="165" cy="72" r="18" fill="none" stroke="#2cb5d4" strokeWidth="1.3" />
    <circle cx="165" cy="72" r="9" fill="rgba(44, 181, 212, 0.2)" stroke="#e2f1ff" strokeWidth="1" />
    {/* Animated Forward Optical Boresight Cone */}
    <polygon points="156,42 136,12 194,12 174,42" fill="rgba(44, 181, 212, 0.22)" stroke="rgba(44, 181, 212, 0.75)" strokeWidth="1.1" strokeDasharray="2 2" className="cosmos-optical-cone" />
    <line x1="165" y1="42" x2="165" y2="12" stroke="#7dd3fc" strokeWidth="1" strokeDasharray="3 2" className="cosmos-laser-axis" />
    <text x="198" y="24" fill="#2cb5d4" fontSize="9.5" fontWeight="600" fontFamily="'JetBrains Mono', ui-monospace, monospace">OPTICAL BORESIGHT</text>
    {/* Co-Orbital Phasing Target Reticle */}
    <circle cx="165" cy="72" r="28" fill="none" stroke="rgba(234, 179, 8, 0.45)" strokeWidth="0.8" strokeDasharray="3 3" className="cosmos-reticle-spin" />
    <text x="72" y="134" fill="#eab308" fontSize="9.5" fontFamily="'JetBrains Mono', ui-monospace, monospace">CO-ORBITAL PHASING PLANE: 97.3° SSO</text>
  </g>
);

/**
 * Specimen 3: BEIDOU-14 / TELEMETRY VOID
 * Cinematic Datamoshed CAD Blueprint indicating insufficient orbital data
 */
const DatamoshCadSvg: React.FC = () => (
  <g aria-label="BEIDOU 14 Datamoshed telemetry void and signal degradation animation">
    {/* Corrupted Ground Reticle & Distressed Coordinate Frame */}
    <ellipse cx="230" cy="79" rx="140" ry="48" fill="none" stroke="rgba(180, 83, 42, 0.35)" strokeWidth="1.2" strokeDasharray="4 4" className="datamosh-orbit-ring" />
    <circle cx="230" cy="79" r="28" fill="#180e0c" stroke="#b4532a" strokeWidth="1.4" />
    <line x1="230" y1="20" x2="230" y2="138" stroke="rgba(180, 83, 42, 0.25)" strokeWidth="1" strokeDasharray="3 3" />
    <line x1="90" y1="79" x2="370" y2="79" stroke="rgba(180, 83, 42, 0.25)" strokeWidth="1" strokeDasharray="3 3" />

    {/* Glitching Macroblock Slices (Simulated P-frame corruption) */}
    <rect x="110" y="32" width="75" height="14" fill="rgba(180, 83, 42, 0.45)" className="datamosh-block d-blk-1" />
    <rect x="250" y="44" width="90" height="16" fill="rgba(44, 181, 212, 0.35)" className="datamosh-block d-blk-2" />
    <rect x="140" y="68" width="120" height="22" fill="rgba(22, 40, 58, 0.85)" stroke="#b4532a" strokeWidth="1" className="datamosh-block d-blk-3" />
    <rect x="270" y="96" width="85" height="18" fill="rgba(180, 83, 42, 0.4)" className="datamosh-block d-blk-4" />
    <rect x="95" y="112" width="110" height="12" fill="rgba(44, 181, 212, 0.3)" className="datamosh-block d-blk-5" />

    {/* Horizontal Signal Scanlines */}
    <line x1="60" y1="48" x2="400" y2="48" stroke="#ef4444" strokeWidth="1" className="datamosh-scanline s-1" />
    <line x1="80" y1="84" x2="420" y2="84" stroke="#f59e0b" strokeWidth="1.2" className="datamosh-scanline s-2" />
    <line x1="40" y1="120" x2="380" y2="120" stroke="#2cb5d4" strokeWidth="1" className="datamosh-scanline s-3" />

    {/* Central Editorial Warning Callout Box */}
    <rect x="92" y="44" width="280" height="64" fill="#0c121d" stroke="#b4532a" strokeWidth="1.4" rx="2" className="datamosh-warning-box" />
    <text x="104" y="64" fill="#f59e0b" fontSize="9.5" fontWeight="700" fontFamily="'JetBrains Mono', ui-monospace, monospace" className="datamosh-text-blink">
      [!] SIGNAL DEGRADED // INSUFFICIENT DATA
    </text>
    <text x="104" y="80" fill="#e2f1ff" fontSize="8.5" fontFamily="'JetBrains Mono', ui-monospace, monospace">
      EPHEMERIS VOID: SGP4 SYNTHESIS INHIBITED
    </text>
    <text x="104" y="95" fill="#94a3b8" fontSize="8" fontFamily="'JetBrains Mono', ui-monospace, monospace">
      NORAD 38774 · CCSDS OMM BROUWER RECORD INCOMPLETE
    </text>

    {/* Corrupted Hex Telemetry Stream Lines */}
    <text x="64" y="24" fill="#647890" fontSize="8.5" fontFamily="'JetBrains Mono', ui-monospace, monospace">
      ERR: 0x4E_NO_OMM // NULL_VECTOR [FRAME_CORRUPT]
    </text>
    <text x="238" y="142" fill="#b4532a" fontSize="8.5" fontFamily="'JetBrains Mono', ui-monospace, monospace">
      CARRIER_LOST // SEARCHING PASS...
    </text>
  </g>
);

interface SpacecraftCadProps {
  index: number;
  isDataVoid?: boolean;
}

const SpacecraftCadSchematic: React.FC<SpacecraftCadProps> = ({ index, isDataVoid }) => {
  if (isDataVoid || index === 3) {
    return <DatamoshCadSvg />;
  }
  switch (index) {
    case 1:
      return <IssCadSvg />;
    case 2:
      return <CosmosCadSvg />;
    case 0:
    default:
      return <StarlinkCadSvg />;
  }
};

export interface ArchitecturalDossierExplorerProps {
  onSelectSatellite?: (specimen: DossierSpecimen) => void;
}

export const ArchitecturalDossierExplorer: React.FC<ArchitecturalDossierExplorerProps> = ({
  onSelectSatellite,
}) => {
  const [activeIdx, setActiveIdx] = useState<number>(0);
  const [isTransitioning, setIsTransitioning] = useState<boolean>(false);
  const transitionTimerRef = useRef<number | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    return () => {
      if (transitionTimerRef.current !== null) {
        window.clearTimeout(transitionTimerRef.current);
      }
    };
  }, []);

  const handleSelect = useCallback(
    (index: number) => {
      if (index === activeIdx) return;
      setIsTransitioning(true);
      setActiveIdx(index);
      if (onSelectSatellite) {
        onSelectSatellite(DOSSIER_SPECIMENS[index]);
      }
      if (transitionTimerRef.current !== null) {
        window.clearTimeout(transitionTimerRef.current);
      }
      transitionTimerRef.current = window.setTimeout(() => {
        setIsTransitioning(false);
        transitionTimerRef.current = null;
      }, 150);
    },
    [activeIdx, onSelectSatellite]
  );

  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      const nextIdx = (currentIndex + 1) % DOSSIER_SPECIMENS.length;
      handleSelect(nextIdx);
      const nextBtn = document.getElementById(`specimen-tab-${DOSSIER_SPECIMENS[nextIdx].id}`);
      nextBtn?.focus();
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      const prevIdx = (currentIndex - 1 + DOSSIER_SPECIMENS.length) % DOSSIER_SPECIMENS.length;
      handleSelect(prevIdx);
      const prevBtn = document.getElementById(`specimen-tab-${DOSSIER_SPECIMENS[prevIdx].id}`);
      prevBtn?.focus();
    }
  };

  const activeSpecimen = DOSSIER_SPECIMENS[activeIdx];

  const handleViewDetails = () => {
    navigate(`/satellite/${activeSpecimen.norad}`);
  };

  return (
    <div className="sec03-stage-right" id="sec03StageWidget" aria-label="Architectural satellite dossier specimen explorer">
      {/* Top Catalogue Specimen Switcher */}
      <div className="dossier-catalogue-bar">
        <div
          role="tablist"
          aria-label="Catalogue specimen selector"
          className="dossier-specimen-tabs"
        >
          {DOSSIER_SPECIMENS.map((specimen, index) => {
            const isActive = activeIdx === index;
            return (
              <button
                key={specimen.id}
                id={`specimen-tab-${specimen.id}`}
                role="tab"
                type="button"
                aria-selected={isActive}
                aria-controls={`specimen-panel-${specimen.id}`}
                tabIndex={isActive ? 0 : -1}
                className={`specimen-pill target-tab-btn ${isActive ? 'active' : ''}`}
                onClick={() => handleSelect(index)}
                onKeyDown={(e) => handleKeyDown(e, index)}
              >
                {specimen.tabLabel}
              </button>
            );
          })}
        </div>
      </div>

      {/* Exploded Stage Composition */}
      <div className="sec03-exploded-stage">
        {/* FOREGROUND PLANE: Left-Overlapping SATELLITE DOSSIER Card */}
        <div className="dossier-floating-card" id="dossierCard">
          <div key={activeSpecimen.id} className="section-panel-enter">
            <div className="dossier-header">
              <span>SATELLITE DOSSIER</span>
              <span className="dossier-live-dot" id="dossierDot" aria-hidden="true" />
            </div>
            <div className="dossier-row">
              <span className="dossier-label">NORAD ID</span>
              <span className="dossier-val" id="dosNorad">{activeSpecimen.norad}</span>
            </div>
            <div className="dossier-row">
              <span className="dossier-label">NAME</span>
              <span className="dossier-val" id="dosName">{activeSpecimen.name}</span>
            </div>
            <div className="dossier-row">
              <span className="dossier-label">REGIME</span>
              <span className="dossier-val cyan" id="dosRegime">{activeSpecimen.regime}</span>
            </div>
            <div className="dossier-row">
              <span className="dossier-label">INCLINATION</span>
              <span className="dossier-val" id="dosInc">{activeSpecimen.inc}</span>
            </div>
            <div className="dossier-row">
              <span className="dossier-label">PERIOD</span>
              <span className="dossier-val" id="dosPeriod">{activeSpecimen.period}</span>
            </div>

            {/* Satellite Story Summary Badge */}
            <div className="dossier-story-badge" id="dosStoryBox">
              <strong>{activeSpecimen.storyTitle}</strong>
              {activeSpecimen.storyDesc}
            </div>
          </div>

          <button
            type="button"
            className="dossier-btn"
            id="btnViewDetails"
            onClick={handleViewDetails}
            aria-label={`View full dossier details for ${activeSpecimen.name} (NORAD ${activeSpecimen.norad})`}
          >
            VIEW DETAILS &rarr;
          </button>
        </div>

        {/* BACKGROUND PLANE: Pure CAD Blueprint & Orbital Telemetry Specimen Sheet */}
        <div
          className="dossier-blueprint-sheet"
          role="tabpanel"
          id={`specimen-panel-${activeSpecimen.id}`}
          aria-labelledby={`specimen-tab-${activeSpecimen.id}`}
        >
          <div className={`specimen-content-wrapper ${isTransitioning ? 'fading' : ''}`}>
            {/* Header Strip */}
            <div className="sheet-top-meta">
              <span id="sheetTitleMeta">
                <strong>{activeSpecimen.sheetMetaPrefix}{activeSpecimen.sheetMetaDesignator}</strong>
                {activeSpecimen.sheetMetaSuffix}
              </span>
              <span className="sheet-status-pill" id="sheetStatusPill">
                {activeSpecimen.statusPill}
              </span>
            </div>

            {/* Zone 1: Crisp Orthographic CAD Spacecraft Schematic */}
            <div className="sheet-cad-zone">
              <svg
                className="cad-schematic-svg"
                viewBox="0 0 460 158"
                preserveAspectRatio="xMidYMid meet"
                id="cadSchematicSvg"
                aria-label={`CAD blueprint orthographic drawing of ${activeSpecimen.name}`}
              >
                {/* Blueprint Crosshairs & Protractor Ring */}
                <circle cx="165" cy="79" r="58" fill="none" stroke="rgba(44, 181, 212, 0.16)" strokeWidth="1" strokeDasharray="3 3" />
                <circle cx="165" cy="79" r="42" fill="none" stroke="rgba(44, 181, 212, 0.1)" strokeWidth="1" />
                <line x1="0" y1="79" x2="460" y2="79" stroke="rgba(44, 181, 212, 0.12)" strokeWidth="1" strokeDasharray="4 4" />
                <line x1="165" y1="0" x2="165" y2="158" stroke="rgba(44, 181, 212, 0.12)" strokeWidth="1" strokeDasharray="4 4" />

                {/* Exploded Leader Line from Floating Dossier Card on Left */}
                <polyline points="0,48 52,48 76,66" fill="none" stroke="rgba(44, 181, 212, 0.55)" strokeWidth="1" strokeDasharray="2 2" />
                <circle cx="76" cy="66" r="2.5" fill="#2cb5d4" />

                {/* Dynamic Spacecraft Orthographic CAD Group (Swapped per Satellite) */}
                <g id="cadSpacecraftGroup">
                  <SpacecraftCadSchematic index={activeIdx} isDataVoid={activeSpecimen.isDataVoid} />
                </g>
              </svg>

              {/* Top-Right Telemetry Box */}
              <div className="cad-telemetry-box" aria-label="Current spacecraft telemetry">
                <div className="t-row"><span>ALT</span><span className="t-val" id="boxAlt">{activeSpecimen.alt}</span></div>
                <div className="t-row"><span>B* DRAG</span><span className="t-val" id="boxDrag">{activeSpecimen.drag}</span></div>
                <div className="t-row"><span>MANEUVER</span><span className="t-val" id="boxBurn">{activeSpecimen.burn}</span></div>
                <div className="t-row"><span>90% CI</span><span className="t-val" id="boxCi">{activeSpecimen.ci}</span></div>
              </div>
            </div>

            {/* Zone 2: 90-Day Orbital History (a_mean), Pinned Maneuver Markers & 90% Conformal Fan */}
            <div className="sheet-history-zone">
              <div className="history-zone-header">
                <span id="historyHeaderTitle">90-DAY MEAN SEMI-MAJOR AXIS (a_mean) &amp; SPLIT-CONFORMAL FORECAST</span>
                <span className="burn-pill" id="historyBurnBadge">{activeSpecimen.burnBadge}</span>
              </div>

              <div className="history-plot-box">
                <svg
                  className="history-plot-svg"
                  viewBox="0 0 460 82"
                  preserveAspectRatio="none"
                  id="sec03HistorySvg"
                  aria-label={`Orbital semi-major axis history and conformal forecast for ${activeSpecimen.name}`}
                >
                  {/* Horizontal Reference Grid */}
                  <line x1="0" y1="20" x2="460" y2="20" stroke="rgba(44, 181, 212, 0.08)" strokeWidth="1" />
                  <line x1="0" y1="41" x2="460" y2="41" stroke="rgba(44, 181, 212, 0.08)" strokeWidth="1" />
                  <line x1="0" y1="62" x2="460" y2="62" stroke="rgba(44, 181, 212, 0.08)" strokeWidth="1" />

                  {/* Y-Axis Altitude Labels */}
                  <text id="yAxisTop" x="6" y="16" fill="#556982" fontSize="9.5" fontFamily="'JetBrains Mono', ui-monospace, monospace">
                    {activeSpecimen.yTop}
                  </text>
                  <text id="yAxisBot" x="6" y="76" fill="#556982" fontSize="9.5" fontFamily="'JetBrains Mono', ui-monospace, monospace">
                    {activeSpecimen.yBot}
                  </text>

                  {/* 7-Day 90% Split-Conformal Forecast Envelope (x = 365..460) */}
                  <polygon id="svgForecastFan" points={activeSpecimen.forecastFan} fill="rgba(44, 181, 212, 0.16)" />
                  <line x1="365" y1="0" x2="365" y2="82" stroke="rgba(44, 181, 212, 0.45)" strokeWidth="1" strokeDasharray="2 2" />
                  <text x="370" y="12" fill="#2cb5d4" fontSize="9.5" fontFamily="'JetBrains Mono', ui-monospace, monospace">7D 90% CI</text>

                  {/* Detected Maneuver Vertical Markers */}
                  {activeSpecimen.b1 && (
                    <g>
                      <line
                        id="svgBurnLine1"
                        x1={activeSpecimen.b1.x}
                        y1="0"
                        x2={activeSpecimen.b1.x}
                        y2="82"
                        stroke="rgba(234, 179, 8, 0.65)"
                        strokeWidth="1"
                        strokeDasharray="3 2"
                      />
                      <text
                        id="svgBurnText1"
                        x={activeSpecimen.b1.x + 4}
                        y="12"
                        fill="#eab308"
                        fontSize="9.5"
                        fontFamily="'JetBrains Mono', ui-monospace, monospace"
                      >
                        {activeSpecimen.b1.label}
                      </text>
                      <circle
                        id="svgBurnDot1"
                        cx={activeSpecimen.b1.dotX}
                        cy={activeSpecimen.b1.dotY}
                        r="2.8"
                        fill="#060b13"
                        stroke="#eab308"
                        strokeWidth="1.5"
                      />
                    </g>
                  )}

                  {activeSpecimen.b2 && (
                    <g>
                      <line
                        id="svgBurnLine2"
                        x1={activeSpecimen.b2.x}
                        y1="0"
                        x2={activeSpecimen.b2.x}
                        y2="82"
                        stroke="rgba(234, 179, 8, 0.65)"
                        strokeWidth="1"
                        strokeDasharray="3 2"
                      />
                      <text
                        id="svgBurnText2"
                        x={activeSpecimen.b2.x + 4}
                        y="12"
                        fill="#eab308"
                        fontSize="9.5"
                        fontFamily="'JetBrains Mono', ui-monospace, monospace"
                      >
                        {activeSpecimen.b2.label}
                      </text>
                      <circle
                        id="svgBurnDot2"
                        cx={activeSpecimen.b2.dotX}
                        cy={activeSpecimen.b2.dotY}
                        r="2.8"
                        fill="#060b13"
                        stroke="#eab308"
                        strokeWidth="1.5"
                      />
                    </g>
                  )}

                  {/* Mean Semi-Major Axis Polyline */}
                  <polyline
                    id="svgHistoryCurve"
                    fill="none"
                    stroke="#2cb5d4"
                    strokeWidth="1.8"
                    points={activeSpecimen.curve}
                  />

                  {/* Forecast Median Trajectory */}
                  <polyline
                    id="svgForecastLine"
                    fill="none"
                    stroke="#2cb5d4"
                    strokeWidth="1.4"
                    strokeDasharray="3 3"
                    points={activeSpecimen.forecastLine}
                  />

                  {/* Current Observation Point (Now Dot) */}
                  <circle
                    id="svgNowDot"
                    cx="365"
                    cy={activeSpecimen.nowY}
                    r="3"
                    fill="#e2f1ff"
                    stroke="#2cb5d4"
                    strokeWidth="1.5"
                  />
                </svg>
              </div>
            </div>

            {/* Zone 3: Verified Space-Track GP / TLE Ephemeris Footer */}
            <div className="sheet-tle-strip">
              <span className="tle-mono" id="tleLineText" title={activeSpecimen.tle}>
                {activeSpecimen.tle}
              </span>
              <span
                className={`coverage-mono ${activeSpecimen.isDataVoid ? 'data-void' : ''}`}
                id="coverageMonoText"
              >
                {activeSpecimen.cov}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
