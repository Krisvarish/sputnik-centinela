import React, { useEffect, useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import {
  Play,
  ArrowRight,
  Compass,
  ShieldAlert,
  Activity,
  Layers,
  Orbit,
} from 'lucide-react';
import { PublicHeader } from '../components/PublicHeader';
import { PublicFooter } from '../components/PublicFooter';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { useLenisScroll } from '../hooks/useLenisScroll';
import { api } from '../services/api';
import { CatalogMeta, CatalogStats, TleValidationResult } from '../types/models';
import { formatModelName } from '../types/normalizedSatellite';
import './SciencePage.css';

gsap.registerPlugin(ScrollTrigger, useGSAP);

const RE_KM = 6378.135;

const TLE_PRESETS = [
  {
    label: 'ISS (LEO)',
    name: 'ISS (ZARYA)',
    line1: '1 25544U 98067A   26276.51236111  .00016717  00000+0  10270-3 0  9009',
    line2: '2 25544  51.6415 161.8344 0004128  45.1234  89.5678 15.49876543445564',
  },
  {
    label: 'GPS BIIR-2 (MEO)',
    name: 'GPS BIIR-2',
    line1: '1 24876U 97035A   26276.50000000 -.00000045  00000+0  00000+0 0  9997',
    line2: '2 24876  55.4120 214.5000 0041200  95.1000 265.2000  2.00563100201005',
  },
  {
    label: 'ABS 2 (GEO)',
    name: 'ABS 2',
    line1: '1 39508U 14006A   26276.50000000 -.00000120  00000+0  00000+0 0  9996',
    line2: '2 39508   0.0368  84.1200 0002400 120.0000 240.0000  1.00270200 46208',
  },
];

const PIPELINE_STEPS = [
  {
    idx: '01',
    title: 'GP / OMM Ingestion',
    detail: 'Public Space-Track & CelesTrak GP element sets normalized to CCSDS 502.0-B-2 OMM.',
  },
  {
    idx: '02',
    title: 'Physical Daily Series',
    detail: 'Clean daily semi-major axis (km) & inclination (deg) per regime, never pooled z-scores.',
  },
  {
    idx: '03',
    title: 'Gated Physics Baselines',
    detail: 'Persistence by default; ts30 robust trend ships only with 99% cluster-bootstrap CI > 0.',
  },
  {
    idx: '04',
    title: 'Selective ML Residual',
    detail: 'Gradient-boosted correction gated strictly to LEO altitude +7d (F10.7, Ap, B*, slopes).',
  },
  {
    idx: '05',
    title: 'Split-Conformal Bounds',
    detail: 'Distribution-free 90% intervals calibrated on held-out trajectories per (regime, target, horizon).',
  },
  {
    idx: '06',
    title: 'Maneuvers & SGP4/SDP4',
    detail: 'Persistent-step burn detector (Δv) paired with live WGS-72 TEME/ITRF state propagation.',
  },
];

const SECTIONS = [
  { id: 'sec-purpose', label: '01 Purpose & Pipeline' },
  { id: 'sec-physics', label: '02 Astrodynamics & SGP4' },
  { id: 'sec-forecasting', label: '03 Gated Forecasting' },
  { id: 'sec-conformal', label: '04 Conformal & Maneuvers' },
  { id: 'sec-benchmarks', label: '05 Benchmarks' },
  { id: 'sec-validator', label: '06 TLE Validator' },
];

interface MarginNoteRow {
  label: string;
  expr: React.ReactNode;
  dividerAbove?: boolean;
}

const MarginNote: React.FC<{ caption: string; label: string; rows: MarginNoteRow[] }> = ({
  caption,
  label,
  rows,
}) => (
  <aside className="margin-note" aria-label={label}>
    <div className="margin-note-caption mono">{caption}</div>
    <dl className="margin-note-list">
      {rows.map((row) => (
        <div
          key={row.label}
          className={`margin-note-row ${row.dividerAbove ? 'margin-note-row-section' : ''}`}
        >
          <dt className="margin-note-term">{row.label}</dt>
          <dd className="margin-note-expr mono">{row.expr}</dd>
        </div>
      ))}
    </dl>
  </aside>
);

export const SciencePage: React.FC = () => {
  const [meta, setMeta] = useState<CatalogMeta | null>(null);
  const [stats, setStats] = useState<CatalogStats | null>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const lenisRef = useLenisScroll(true);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.utils.toArray<HTMLElement>('.monograph-section').forEach((section) => {
          ScrollTrigger.create({
            trigger: section,
            start: 'top 86%',
            once: true,
            onEnter: () => {
              gsap.fromTo(
                section,
                { y: 14, opacity: 0.65 },
                { y: 0, opacity: 1, duration: 0.55, ease: 'power2.out', clearProps: 'transform' }
              );
            },
          });
        });
      });
    },
    { scope: pageRef }
  );

  // TLE Validator State (verified valid ISS checksum by default)
  const [tleName, setTleName] = useState(TLE_PRESETS[0].name);
  const [tleLine1, setTleLine1] = useState(TLE_PRESETS[0].line1);
  const [tleLine2, setTleLine2] = useState(TLE_PRESETS[0].line2);
  const [tleResult, setTleResult] = useState<TleValidationResult | null>(null);
  const [isValidating, setIsValidating] = useState(false);

  useEffect(() => {
    let isMounted = true;
    Promise.allSettled([api.fetchMeta(), api.fetchStats()]).then(([metaRes, statsRes]) => {
      if (!isMounted) return;
      if (metaRes.status === 'fulfilled') setMeta(metaRes.value);
      if (statsRes.status === 'fulfilled') setStats(statsRes.value);
    });
    return () => {
      isMounted = false;
    };
  }, []);

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (lenisRef.current) {
      lenisRef.current.scrollTo(el, { offset: -96 });
    } else {
      const top = el.getBoundingClientRect().top + window.scrollY - 96;
      window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
    }
  };

  const applyPreset = (preset: (typeof TLE_PRESETS)[number]) => {
    setTleName(preset.name);
    setTleLine1(preset.line1);
    setTleLine2(preset.line2);
    setTleResult(null);
  };

  const handleValidateTle = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsValidating(true);
    try {
      const res = await api.validateTle(tleLine1.trim(), tleLine2.trim(), tleName.trim());
      setTleResult(res);
    } catch (err: any) {
      setTleResult({
        valid: false,
        error: err?.message || 'TLE validation error',
      });
    } finally {
      setIsValidating(false);
    }
  };

  const evalData = meta?.evaluation || stats?.evaluation;
  const leoSkill7 = evalData?.leo_altitude_skill_vs_persistence?.['+7d'] || '41% [10, 61]';
  const leoSkill14 = evalData?.leo_altitude_skill_vs_persistence?.['+14d'] || '58% [35, 73]';
  const leoSkill30 = evalData?.leo_altitude_skill_vs_persistence?.['+30d'] || '68% [45, 79]';
  const leoMlNote =
    evalData?.leo_altitude_ml_7d ||
    'MAE 0.204 -> 0.148 km (28% reduction vs the trend baseline, 95% CI 11-38%)';
  const geoInc7 = evalData?.geo_inclination_skill_vs_persistence?.['+7d'] || '47% [-1, 83]';
  const geoInc14 = evalData?.geo_inclination_skill_vs_persistence?.['+14d'] || '62% [24, 89]';
  const geoInc30 = evalData?.geo_inclination_skill_vs_persistence?.['+30d'] || '72% [38, 91]';
  const recallText =
    evalData?.event_recall_injected ||
    '100% from 0.25 m/s (all regimes); 95% on GEO at 0.1 m/s; none detectable at 0.05 m/s';
  const splitDesc =
    evalData?.split ||
    '404 satellites; family-aware satellite groups 60/15/10/15 plus a time split (test = last ~120 origin days, 31-day embargo); numbers from fresh split (seed 1).';
  const limitationsText =
    meta?.limitations ||
    stats?.limitations ||
    'Forecasts come from public element sets (TLE/GP), which are noisy and updated irregularly. A maneuver inside the forecast window degrades the forecast. Intervals are approximate 90% conformal intervals. Burns below roughly 0.1-0.25 m/s are not detectable. Not for operational or safety-critical use.';

  const errorList = tleResult
    ? [
        ...(tleResult.error ? [tleResult.error] : []),
        ...(tleResult.errors || []),
      ]
    : [];

  const derivedPerigeeKm =
    tleResult?.a_km !== undefined && tleResult?.ecc !== undefined
      ? tleResult.a_km * (1 - tleResult.ecc) - RE_KM
      : null;
  const derivedApogeeKm =
    tleResult?.a_km !== undefined && tleResult?.ecc !== undefined
      ? tleResult.a_km * (1 + tleResult.ecc) - RE_KM
      : null;
  const derivedPeriodMin =
    tleResult?.mean_motion_rev_day && tleResult.mean_motion_rev_day > 0
      ? 1440 / tleResult.mean_motion_rev_day
      : null;

  return (
    <div ref={pageRef} className="science-page-wrapper">
      <PublicHeader />

      <main className="science-main page-route-enter" role="main">
        <div className="science-container">
          {/* Editorial Header */}
          <header className="science-header">
            <span className="section-kicker mono">SCIENTIFIC MONOGRAPH · METHODOLOGY</span>
            <h1 className="science-title font-editorial">
              How Sputnik Centinela Works
            </h1>
            <p className="science-subtitle">
              Sputnik Centinela is an orbital intelligence and maneuver-surveillance platform built from public Space-Track General Perturbations (GP/OMM) element sets. It monitors {stats?.total_satellites ?? 445} spacecraft across LEO, MEO, and GEO, detects persistent orbit-change maneuvers, calibrates +1 to +30 day forecasts with 90% conformal bounds, and propagates live WGS-72 SGP4/SDP4 state vectors.
            </p>

            {/* Live Catalog & Model Ledger */}
            <div className="science-ledger mono">
              <div className="sl-cell">
                <span className="sl-k">TRACKED FLEET</span>
                <span className="sl-v font-editorial">{stats?.total_satellites ?? 445}</span>
                <span className="sl-sub">
                  {stats?.regimes
                    ? `${stats.regimes.LEO ?? 256} LEO · ${stats.regimes.MEO ?? 64} MEO · ${stats.regimes.GEO ?? 125} GEO`
                    : 'LEO · MEO · GEO regimes'}
                </span>
              </div>
              <div className="sl-cell">
                <span className="sl-k">OBSERVED MANEUVERS</span>
                <span className="sl-v font-editorial">{stats?.total_events ?? 340}</span>
                <span className="sl-sub">Across {stats?.satellites_with_events ?? 101} active spacecraft</span>
              </div>
              <div className="sl-cell">
                <span className="sl-k">INTERVAL TARGET</span>
                <span className="sl-v font-editorial">90%</span>
                <span className="sl-sub">Inductive split-conformal</span>
              </div>
              <div className="sl-cell">
                <span className="sl-k">PIPELINE RELEASE</span>
                <span className="sl-v font-editorial">v3.1</span>
                <span className="sl-sub">{formatModelName(stats?.model_version || meta?.model_version)}</span>
              </div>
            </div>

            {/* Minimal Chapter Jump Strip */}
            <nav className="science-jump-nav mono" aria-label="Methodology sections">
              {SECTIONS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className="science-jump-pill"
                  onClick={() => scrollToSection(s.id)}
                >
                  {s.label}
                </button>
              ))}
            </nav>
          </header>

          {/* 01: Platform Purpose & Pipeline */}
          <section id="sec-purpose" className="monograph-section">
            <div className="monograph-section-head">
              <span className="section-index mono">01 · PURPOSE &amp; ARCHITECTURE</span>
              <h2 className="monograph-heading font-editorial">
                Built for Empirical Honesty Over Black-Box Forecasts
              </h2>
            </div>

            <div className="monograph-body">
              <p>
                Most orbital dashboards either display raw Two-Line Elements without uncertainty or apply black-box deep learning indiscriminately across unrelated orbital regimes. In Sputnik Centinela, earlier pooled neural experiments standardized all satellites together, burying GEO station-keeping changes beneath LEO drag variance and producing errors 300 to 3000× worse than simple persistence.
              </p>
              <p>
                Version 3 solves this by operating strictly in <strong>physical units (kilometers and degrees) per orbital regime</strong>, gating every trend and machine-learning model behind strict out-of-sample skill tests, and separating normal maneuver burns from prediction baselines.
              </p>

              <div className="pipeline-grid" aria-label="Six-stage forecasting and surveillance pipeline">
                {PIPELINE_STEPS.map((step) => (
                  <div key={step.idx} className="pipeline-step-card">
                    <span className="ps-idx mono">{step.idx}</span>
                    <h3 className="ps-title font-editorial">{step.title}</h3>
                    <p className="ps-desc">{step.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* 02: Astrodynamics & SGP4/SDP4 */}
          <section id="sec-physics" className="monograph-section">
            <div className="monograph-section-head">
              <span className="section-index mono">02 · ASTRODYNAMICS &amp; PROPAGATION</span>
              <h2 className="monograph-heading font-editorial">
                Brouwer Mean Elements &amp; Live SGP4/SDP4 State Vectors
              </h2>
            </div>

            <div className="monograph-two-col">
              <div className="monograph-body">
                <p>
                  Sputnik Centinela adopts the Brouwer (1959) artificial satellite theory with standard <strong>WGS-72 ellipsoidal constants</strong>. Mean motion (<em>n</em>), eccentricity (<em>e</em>), and inclination (<em>i</em>) from CCSDS 502.0-B-2 Orbit Mean-Elements Messages (OMM) are mapped into secular semi-major axis (<em>a</em>) and altitude without injecting short-periodic oscillation noise.
                </p>
                <p>
                  For real-time 3D visualization and spacecraft dossiers, the backend runs full <strong>SGP4</strong> (near-Earth) and automatically branches to <strong>SDP4</strong> deep-space perturbation theory whenever the orbital period meets or exceeds <strong>225 minutes</strong> (MEO and GEO). Positions are transformed from True Equator Mean Equinox (TEME) to Earth-fixed ITRF via IAU-82 Greenwich Mean Sidereal Time and projected to geodetic latitude, longitude, and altitude using Bowring’s closed-form solution.
                </p>
                <p>
                  When archival JSON records only preserve Brouwer mean (<em>a</em>, <em>i</em>) without full GP angular elements, <code>synthesize_omm_from_elements</code> promotes them to deterministic Keplerian propagation, while genuinely sparse or unsupported records trigger the authentic datamosh fallback instead of fabricated telemetry.
                </p>
              </div>

              <MarginNote
                caption="WGS-72 CONSTANTS &amp; BRANCHING"
                label="WGS-72 and SGP4 Constants"
                rows={[
                  {
                    label: 'Earth Gravitational Parameter',
                    expr: 'μ = 398,600.8 km³/s²',
                  },
                  {
                    label: 'WGS-72 Equatorial Radius',
                    expr: 'R_E = 6,378.135 km',
                  },
                  {
                    label: 'Oblateness Zonal Harmonic',
                    expr: 'J₂ = 1.082616 × 10⁻³',
                  },
                  {
                    label: 'Brouwer Secular Semi-Major Axis',
                    expr: 'a = (μ / n²)^(1/3) · [1 − (J₂/2)(R_E/p)²(1 − 3/2 sin²i)√(1−e²)]',
                  },
                  {
                    label: 'Propagation Theory Selection',
                    expr: 'T < 225 min → SGP4 Near-Earth  ·  T ≥ 225 min → SDP4 Deep-Space',
                    dividerAbove: true,
                  },
                  {
                    label: 'Inertial to Earth-Fixed Frame',
                    expr: 'TEME → ITRF via R_z(θ_GMST, IAU-82) + ω_E × r',
                  },
                ]}
              />
            </div>
          </section>

          {/* 03: Gated Forecasting */}
          <section id="sec-forecasting" className="monograph-section">
            <div className="monograph-section-head">
              <span className="section-index mono">03 · GATED PHYSICS &amp; SELECTIVE ML</span>
              <h2 className="monograph-heading font-editorial">
                Persistence by Default; ML Only Where Earned
              </h2>
            </div>

            <div className="monograph-body">
              <p>
                Every forecast target (<em>a</em>, <em>i</em>, <em>e</em><sub>x</sub>, <em>e</em><sub>y</sub>) across all four horizons (+1, +7, +14, +30 days) begins with persistence. A physics baseline (specifically a 30-day Theil-Sen robust linear trend, <code>ts30</code>) replaces persistence <strong>only</strong> if its validation skill achieves a <strong>99% satellite-cluster-bootstrap confidence interval strictly above zero</strong> across at least 12 validation satellites. The +1d horizon remains persistence by policy.
              </p>

              <div className="gate-cards-row">
                <div className="gate-info-card">
                  <div className="gc-head mono">
                    <Layers size={15} />
                    <span>GATE 1 · PHYSICS BASELINES</span>
                  </div>
                  <p>
                    Only two domains beat persistence cleanly: <strong>LEO altitude (+7d, +14d, +30d)</strong> via drag-driven <code>ts30</code> trend, and <strong>GEO inclination (+7d, +14d, +30d)</strong> via secular lunisolar drift. GEO altitude, LEO inclination, and all MEO targets ship as persistence.
                  </p>
                </div>

                <div className="gate-info-card">
                  <div className="gc-head mono">
                    <Orbit size={15} />
                    <span>GATE 2 · ML RESIDUAL (ml_leo_a_h7)</span>
                  </div>
                  <p>
                    A gradient-boosted regressor corrects the <code>ts30</code> baseline residual using recent slopes, ballistic drag term <em>B</em>*, and trailing observed solar/geomagnetic indices (<em>F</em><sub>10.7</sub>, <em>A</em><sub>p</sub>). It passed validation, held-out confirmation, and fresh-split checks <strong>only for LEO altitude at +7d</strong> (<code>ship_ml: true</code>); +14d and +30d were gated off (<code>ship_ml: false</code>).
                  </p>
                </div>
              </div>

              <div className="honesty-note mono">
                <strong>Leakage Prevention:</strong> Satellites are grouped by family (all <code>STARLINK</code> spacecraft in the same split) and separated chronologically by a <strong>31-day temporal embargo</strong> so no constellation leakage inflates skill scores.
              </div>
            </div>
          </section>

          {/* 04: Split-Conformal & Maneuver Detection */}
          <section id="sec-conformal" className="monograph-section">
            <div className="monograph-section-head">
              <span className="section-index mono">04 · UNCERTAINTY &amp; EVENT DETECTION</span>
              <h2 className="monograph-heading font-editorial">
                Distribution-Free 90% Intervals &amp; Persistent-Step Maneuvers
              </h2>
            </div>

            <div className="monograph-two-col">
              <div className="monograph-body">
                <p>
                  Standard Gaussian error bars under-predict orbital spread during solar storms or unannounced station-keeping. Sputnik Centinela applies <strong>inductive split-conformal calibration</strong> per <code>(regime, target, horizon)</code> on held-out calibration satellites targeting 1 − α = 0.90 marginal coverage.
                </p>
                <p>
                  Critically, the ML-corrected LEO +7d cell is calibrated on the <em>baseline’s</em> residuals rather than ML residuals (calibrating on ML residuals under-covered at <code>0.74</code>). Measured test coverage spans <strong>0.85 to 0.93</strong> on LEO altitude, <strong>0.83 to 0.97</strong> on GEO altitude, and <strong>0.85 to 0.90</strong> on GEO inclination.
                </p>
                <p>
                  Separately, the maneuver detector treats burns as normal operational events rather than "anomalies." It flags persistent step changes in <em>a</em> or <em>i</em> beyond a robust satellite-specific drift+noise model, rejects single-epoch TLE spikes, and estimates Δv.
                </p>
              </div>

              <MarginNote
                caption="SPLIT-CONFORMAL &amp; BURN RECALL"
                label="Split-conformal and maneuver equations"
                rows={[
                  {
                    label: 'Held-Out Absolute Residual',
                    expr: 'Rᵢ = | yᵢ − ŷᵢ |',
                  },
                  {
                    label: 'Finite-Sample 90% Quantile',
                    expr: 'q̂₀.₉₀ = Quantile₀.₉₀·(1 + 1/n) [ Rᵢ ]',
                  },
                  {
                    label: 'Prediction Interval Band',
                    expr: 'C(x) = [ ŷ − q̂₀.₉₀ ,  ŷ + q̂₀.₉₀ ]',
                  },
                  {
                    label: 'Injected Maneuver Burn Recall',
                    expr: recallText,
                    dividerAbove: true,
                  },
                ]}
              />
            </div>
          </section>

          {/* 05: Empirical Benchmarks & Limitations */}
          <section id="sec-benchmarks" className="monograph-section">
            <div className="monograph-section-head">
              <span className="section-index mono">05 · EMPIRICAL BENCHMARKS &amp; LIMITS</span>
              <h2 className="monograph-heading font-editorial">
                Measured Held-Out Performance &amp; Operational Boundaries
              </h2>
            </div>

            <div className="monograph-body">
              <p className="benchmark-split-caption mono text-muted">
                Evaluation Protocol: {splitDesc}
              </p>

              <div className="metrics-summary-table-card">
                <table className="science-table mono">
                  <thead>
                    <tr>
                      <th scope="col">Domain / Regime</th>
                      <th scope="col">Horizon</th>
                      <th scope="col">Skill vs. Persistence</th>
                      <th scope="col">Outcome &amp; Shipped Model</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>LEO Altitude (a_km)</td>
                      <td>+7 Days</td>
                      <td className="text-cyan">{leoSkill7}</td>
                      <td>ts30 + ML Residual ({leoMlNote})</td>
                    </tr>
                    <tr>
                      <td>LEO Altitude (a_km)</td>
                      <td>+14 Days</td>
                      <td className="text-cyan">{leoSkill14}</td>
                      <td>30-Day Robust Trend Baseline (ts30)</td>
                    </tr>
                    <tr>
                      <td>LEO Altitude (a_km)</td>
                      <td>+30 Days</td>
                      <td className="text-cyan">{leoSkill30}</td>
                      <td>30-Day Robust Trend Baseline (ts30)</td>
                    </tr>
                    <tr>
                      <td>GEO Inclination (inc_deg)</td>
                      <td>+7 / +14 / +30d</td>
                      <td className="text-cyan">{geoInc7} → {geoInc14} → {geoInc30}</td>
                      <td>Secular Lunisolar Drift Baseline (ts30; +1d persistence)</td>
                    </tr>
                    <tr>
                      <td>GEO Altitude (a_km)</td>
                      <td>All Horizons</td>
                      <td className="text-muted">0% (Tie)</td>
                      <td>Persistence Preserved (Station-keeping holds orbit)</td>
                    </tr>
                    <tr>
                      <td>MEO &amp; LEO Inclination</td>
                      <td>All Horizons</td>
                      <td className="text-muted">0% (Tie)</td>
                      <td>Persistence Preserved (Nothing beat persistence)</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div className="limitations-grid">
                <div className="limitation-item">
                  <div className="lim-head mono">
                    <ShieldAlert size={15} />
                    <span>TLE NOISE &amp; IRREGULAR CADENCE</span>
                  </div>
                  <p>
                    Public GP element sets are fitted approximations updated irregularly. Maneuvers below ~0.10 m/s (GEO) or ~0.25 m/s (LEO) fall beneath the observational noise floor.
                  </p>
                </div>

                <div className="limitation-item">
                  <div className="lim-head mono">
                    <Activity size={15} />
                    <span>MANEUVERS &amp; FLIGHT SAFETY</span>
                  </div>
                  <p>
                    {limitationsText}
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* 06: Interactive TLE Validator */}
          <section id="sec-validator" className="monograph-section">
            <div className="monograph-section-head">
              <span className="section-index mono">06 · VERIFICATION TOOL</span>
              <h2 className="monograph-heading font-editorial">
                Interactive WGS-72 TLE Element Validator
              </h2>
            </div>

            <div className="monograph-body">
              <div className="tle-presets-bar mono">
                <span className="text-muted">LOAD VERIFIED SAMPLE:</span>
                <div className="tle-preset-pills">
                  {TLE_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      className={`tle-preset-pill ${tleName === preset.name ? 'active' : ''}`}
                      onClick={() => applyPreset(preset)}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <form className="tle-validator-form" onSubmit={handleValidateTle}>
                <div className="form-group">
                  <label className="form-label mono" htmlFor="tle-name-input">
                    SPACECRAFT IDENTIFIER
                  </label>
                  <input
                    id="tle-name-input"
                    type="text"
                    className="form-input mono"
                    value={tleName}
                    onChange={(e) => setTleName(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label mono" htmlFor="tle-line1-input">
                    TLE LINE 1 (69 CHARS, MOD-10 CHECKSUM)
                  </label>
                  <input
                    id="tle-line1-input"
                    type="text"
                    className="form-input mono"
                    value={tleLine1}
                    onChange={(e) => setTleLine1(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label mono" htmlFor="tle-line2-input">
                    TLE LINE 2 (69 CHARS, MOD-10 CHECKSUM)
                  </label>
                  <input
                    id="tle-line2-input"
                    type="text"
                    className="form-input mono"
                    value={tleLine2}
                    onChange={(e) => setTleLine2(e.target.value)}
                  />
                </div>

                <div className="tle-submit-row">
                  <Button
                    variant="primary"
                    size="md"
                    type="submit"
                    isLoading={isValidating}
                    icon={<Play size={14} />}
                  >
                    Parse &amp; Validate TLE
                  </Button>
                  <Link to="/catalog" className="science-catalog-link mono">
                    Explore tracked spacecraft <ArrowRight size={13} />
                  </Link>
                </div>
              </form>

              {tleResult && (
                <div className="tle-result-card mono" role="region" aria-label="TLE Parse Results">
                  <div className="result-header">
                    <span className="result-tag">
                      <Compass size={14} /> WGS-72 PARSER OUTPUT
                    </span>
                    <Badge variant={tleResult.valid ? 'ok' : 'danger'}>
                      {tleResult.valid ? 'PARSED SUCCESSFULLY' : 'INVALID TLE'}
                    </Badge>
                  </div>

                  {tleResult.valid ? (
                    <>
                      <div className="tle-elements-grid">
                        <div className="tle-item">
                          <span className="k">NORAD ID</span>
                          <span className="v">{tleResult.norad_id ?? '—'}</span>
                        </div>
                        <div className="tle-item">
                          <span className="k">REGIME</span>
                          <span className="v text-cyan">{tleResult.regime ?? '—'}</span>
                        </div>
                        <div className="tle-item">
                          <span className="k">SEMI-MAJOR AXIS (a)</span>
                          <span className="v">
                            {tleResult.a_km !== undefined ? `${tleResult.a_km.toFixed(2)} km` : '—'}
                          </span>
                        </div>
                        <div className="tle-item">
                          <span className="k">MEAN ALTITUDE</span>
                          <span className="v">
                            {tleResult.alt_km !== undefined ? `${tleResult.alt_km.toFixed(2)} km` : '—'}
                          </span>
                        </div>
                        <div className="tle-item">
                          <span className="k">PERIGEE / APOGEE</span>
                          <span className="v">
                            {derivedPerigeeKm !== null && derivedApogeeKm !== null
                              ? `${derivedPerigeeKm.toFixed(1)} / ${derivedApogeeKm.toFixed(1)} km`
                              : '—'}
                          </span>
                        </div>
                        <div className="tle-item">
                          <span className="k">ORBITAL PERIOD</span>
                          <span className="v">
                            {derivedPeriodMin !== null ? `${derivedPeriodMin.toFixed(2)} min` : '—'}
                          </span>
                        </div>
                        <div className="tle-item">
                          <span className="k">INCLINATION</span>
                          <span className="v">
                            {tleResult.inc_deg !== undefined ? `${tleResult.inc_deg.toFixed(4)}°` : '—'}
                          </span>
                        </div>
                        <div className="tle-item">
                          <span className="k">ECCENTRICITY</span>
                          <span className="v">
                            {tleResult.ecc !== undefined ? tleResult.ecc.toFixed(6) : '—'}
                          </span>
                        </div>
                      </div>
                      {tleResult.notes && tleResult.notes.length > 0 && (
                        <div className="tle-notes-strip text-muted">
                          {tleResult.notes.join(' · ')}
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="tle-errors-list">
                      {errorList.length > 0 ? (
                        errorList.map((err, i) => (
                          <div key={i} className="error-item text-danger">
                            • {err}
                          </div>
                        ))
                      ) : (
                        <div className="error-item text-danger">
                          • Unable to parse TLE input. Check 69-character line length and checksum digits.
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>
        </div>
      </main>

      <PublicFooter />
    </div>
  );
};
