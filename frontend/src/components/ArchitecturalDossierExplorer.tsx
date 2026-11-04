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
    {/* Plan View */}
    <rect x="78" y="34" width="118" height="38" fill="rgba(44, 181, 212, 0.1)" stroke="#2cb5d4" strokeWidth="1.2" />
    <line x1="98" y1="34" x2="98" y2="72" stroke="rgba(44, 181, 212, 0.4)" strokeWidth="0.8" />
    <line x1="118" y1="34" x2="118" y2="72" stroke="rgba(44, 181, 212, 0.4)" strokeWidth="0.8" />
    <line x1="138" y1="34" x2="138" y2="72" stroke="rgba(44, 181, 212, 0.4)" strokeWidth="0.8" />
    <line x1="158" y1="34" x2="158" y2="72" stroke="rgba(44, 181, 212, 0.4)" strokeWidth="0.8" />
    <line x1="178" y1="34" x2="178" y2="72" stroke="rgba(44, 181, 212, 0.4)" strokeWidth="0.8" />
    <line x1="78" y1="47" x2="196" y2="47" stroke="rgba(44, 181, 212, 0.3)" strokeWidth="0.8" />
    <line x1="78" y1="60" x2="196" y2="60" stroke="rgba(44, 181, 212, 0.3)" strokeWidth="0.8" />
    <line x1="196" y1="44" x2="210" y2="49" stroke="#e2f1ff" strokeWidth="1.2" />
    <line x1="196" y1="62" x2="210" y2="57" stroke="#e2f1ff" strokeWidth="1.2" />
    <rect x="210" y="38" width="44" height="30" fill="#0d1b2e" stroke="#e2f1ff" strokeWidth="1.4" />
    <rect x="215" y="42" width="15" height="22" fill="none" stroke="rgba(226, 241, 255, 0.5)" strokeWidth="0.9" />
    <rect x="234" y="42" width="15" height="22" fill="none" stroke="rgba(44, 181, 212, 0.7)" strokeWidth="0.9" />
    <polygon points="254,49 278,41 278,65 254,57" fill="rgba(44, 181, 212, 0.18)" stroke="rgba(44, 181, 212, 0.65)" strokeWidth="0.9" strokeDasharray="2 2" />
    <text x="260" y="37" fill="#2cb5d4" fontSize="7.5" fontFamily="'JetBrains Mono', ui-monospace, monospace">KR-ION PLUME</text>
    {/* Side Elevation */}
    <line x1="78" y1="108" x2="210" y2="108" stroke="#2cb5d4" strokeWidth="2" />
    <rect x="210" y="103" width="44" height="9" fill="#0d1b2e" stroke="#e2f1ff" strokeWidth="1.2" />
    <polygon points="218,112 204,138 232,138" fill="rgba(44, 181, 212, 0.12)" stroke="rgba(44, 181, 212, 0.45)" strokeWidth="0.8" strokeDasharray="2 2" />
    <polygon points="242,112 228,138 256,138" fill="rgba(44, 181, 212, 0.12)" stroke="rgba(44, 181, 212, 0.45)" strokeWidth="0.8" strokeDasharray="2 2" />
    <line x1="78" y1="22" x2="254" y2="22" stroke="#647890" strokeWidth="0.8" />
    <line x1="78" y1="18" x2="78" y2="26" stroke="#647890" strokeWidth="0.8" />
    <line x1="254" y1="18" x2="254" y2="26" stroke="#647890" strokeWidth="0.8" />
    <text x="132" y="19" fill="#94a3b8" fontSize="7.5" fontFamily="'JetBrains Mono', ui-monospace, monospace">ARRAY SPAN: 8.10m</text>
    <text x="14" y="111" fill="#647890" fontSize="7.5" fontFamily="'JetBrains Mono', ui-monospace, monospace">SIDE ELEV</text>
    <text x="14" y="42" fill="#647890" fontSize="7.5" fontFamily="'JetBrains Mono', ui-monospace, monospace">PLAN VIEW</text>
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
    {/* 4 Pairs of Solar Array Wings */}
    <rect x="80" y="28" width="18" height="44" fill="rgba(44, 181, 212, 0.12)" stroke="#2cb5d4" strokeWidth="1.1" />
    <rect x="80" y="86" width="18" height="44" fill="rgba(44, 181, 212, 0.12)" stroke="#2cb5d4" strokeWidth="1.1" />
    <rect x="104" y="28" width="18" height="44" fill="rgba(44, 181, 212, 0.12)" stroke="#2cb5d4" strokeWidth="1.1" />
    <rect x="104" y="86" width="18" height="44" fill="rgba(44, 181, 212, 0.12)" stroke="#2cb5d4" strokeWidth="1.1" />
    <rect x="218" y="28" width="18" height="44" fill="rgba(44, 181, 212, 0.12)" stroke="#2cb5d4" strokeWidth="1.1" />
    <rect x="218" y="86" width="18" height="44" fill="rgba(44, 181, 212, 0.12)" stroke="#2cb5d4" strokeWidth="1.1" />
    <rect x="242" y="28" width="18" height="44" fill="rgba(44, 181, 212, 0.12)" stroke="#2cb5d4" strokeWidth="1.1" />
    <rect x="242" y="86" width="18" height="44" fill="rgba(44, 181, 212, 0.12)" stroke="#2cb5d4" strokeWidth="1.1" />
    {/* Central Pressurized Module Stack (Zarya / Zvezda / Destiny / Harmony) */}
    <rect x="156" y="42" width="18" height="76" fill="#0d1b2e" stroke="#e2f1ff" strokeWidth="1.4" />
    <rect x="138" y="64" width="54" height="14" fill="#0d1b2e" stroke="#e2f1ff" strokeWidth="1.2" />
    {/* Progress Aft Reboost Thruster Vector */}
    <polygon points="165,118 155,142 175,142" fill="rgba(234, 179, 8, 0.22)" stroke="#eab308" strokeWidth="1" strokeDasharray="2 2" />
    <text x="182" y="138" fill="#eab308" fontSize="7.5" fontFamily="'JetBrains Mono', ui-monospace, monospace">PROGRESS REBOOST ΔV</text>
    <line x1="72" y1="18" x2="268" y2="18" stroke="#647890" strokeWidth="0.8" />
    <text x="128" y="15" fill="#94a3b8" fontSize="7.5" fontFamily="'JetBrains Mono', ui-monospace, monospace">TRUSS SPAN: 109.0m</text>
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
    {/* Forward Optical Boresight Cone */}
    <polygon points="156,42 142,16 188,16 174,42" fill="rgba(44, 181, 212, 0.14)" stroke="rgba(44, 181, 212, 0.55)" strokeWidth="0.9" strokeDasharray="2 2" />
    <text x="195" y="25" fill="#2cb5d4" fontSize="7.5" fontFamily="'JetBrains Mono', ui-monospace, monospace">OPTICAL BORESIGHT</text>
    {/* Co-Orbital Rendezvous Vector Callout */}
    <text x="95" y="132" fill="#eab308" fontSize="7.5" fontFamily="'JetBrains Mono', ui-monospace, monospace">CO-ORBITAL PHASING PLANE: 97.3° SSO</text>
  </g>
);

interface SpacecraftCadProps {
  index: number;
}

const SpacecraftCadSchematic: React.FC<SpacecraftCadProps> = ({ index }) => {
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
        <span>PUBLIC CATALOGUE SPECIMEN // CLICK TO INSPECT</span>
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
                  <SpacecraftCadSchematic index={activeIdx} />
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
                  <text id="yAxisTop" x="6" y="16" fill="#556982" fontSize="7" fontFamily="'JetBrains Mono', ui-monospace, monospace">
                    {activeSpecimen.yTop}
                  </text>
                  <text id="yAxisBot" x="6" y="76" fill="#556982" fontSize="7" fontFamily="'JetBrains Mono', ui-monospace, monospace">
                    {activeSpecimen.yBot}
                  </text>

                  {/* 7-Day 90% Split-Conformal Forecast Envelope (x = 365..460) */}
                  <polygon id="svgForecastFan" points={activeSpecimen.forecastFan} fill="rgba(44, 181, 212, 0.16)" />
                  <line x1="365" y1="0" x2="365" y2="82" stroke="rgba(44, 181, 212, 0.45)" strokeWidth="1" strokeDasharray="2 2" />
                  <text x="370" y="11" fill="#2cb5d4" fontSize="7.5" fontFamily="'JetBrains Mono', ui-monospace, monospace">7D 90% CI</text>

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
                        y="11"
                        fill="#eab308"
                        fontSize="7.5"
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
                        y="11"
                        fill="#eab308"
                        fontSize="7.5"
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
              <span className="coverage-mono" id="coverageMonoText">
                {activeSpecimen.cov}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
