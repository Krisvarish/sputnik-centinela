import React, { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Compass,
  ArrowRight,
  Lock,
  ChevronDown,
  CheckCircle2,
  Database,
  Layers,
  Shield,
  FileText,
  AlertCircle,
  ExternalLink,
} from 'lucide-react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { PublicHeader } from '../components/PublicHeader';
import { PublicFooter } from '../components/PublicFooter';
import { ChapterProgressRail } from '../components/ChapterProgressRail';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { useLenisScroll } from '../hooks/useLenisScroll';
import { api } from '../services/api';
import { CatalogStats } from '../types/models';
import './HomePage.css';

gsap.registerPlugin(ScrollTrigger);

const getAssetUrl = (assetPath: string) => `${import.meta.env.BASE_URL}${assetPath.replace(/^\//, '')}`;

export const HomePage: React.FC = () => {
  const [stats, setStats] = useState<CatalogStats | null>(null);
  const [activeStep, setActiveStep] = useState<number>(1);
  const navigate = useNavigate();
  const pageContainerRef = useRef<HTMLDivElement>(null);
  const heroSatRef = useRef<HTMLDivElement>(null);
  const heroOrbitRef = useRef<SVGSVGElement>(null);

  // Initialize Lenis smooth scroll synchronized with ScrollTrigger
  useLenisScroll(true);

  // Fetch live stats for verified metrics strip
  useEffect(() => {
    let isMounted = true;
    api
      .fetchStats()
      .then((data) => {
        if (isMounted) setStats(data);
      })
      .catch((err) => {
        console.warn('Failed to load catalog stats:', err);
      });
    return () => {
      isMounted = false;
    };
  }, []);

  // GSAP Orchestration with clean teardown
  useEffect(() => {
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    const ctx = gsap.context(() => {
      // 1. Hero text stagger reveal
      gsap.from('.hero-stagger-item', {
        y: 28,
        opacity: 0,
        duration: 0.65,
        stagger: 0.12,
        ease: 'power2.out',
      });

      // 2. Hero satellite subtle settle and bounded scroll drift
      if (heroSatRef.current) {
        gsap.from(heroSatRef.current, {
          scale: 0.94,
          y: 20,
          opacity: 0,
          duration: 0.9,
          ease: 'power2.out',
          delay: 0.2,
        });

        gsap.to(heroSatRef.current, {
          y: 35,
          rotation: -0.8,
          scrollTrigger: {
            trigger: '#hero-chapter',
            start: 'top top',
            end: 'bottom top',
            scrub: 1.2,
          },
        });
      }

      // 3. Hero orbit path stroke draw
      const orbitPath = document.querySelector('.hero-orbit-draw');
      if (orbitPath) {
        const length = (orbitPath as SVGPathElement).getTotalLength?.() || 800;
        gsap.fromTo(
          orbitPath,
          { strokeDasharray: length, strokeDashoffset: length },
          {
            strokeDashoffset: 0,
            duration: 1.4,
            ease: 'power1.inOut',
            delay: 0.4,
          }
        );
      }

      // 4. Chapter Wipes (clip-path reveal on scroll)
      const wipePanels = document.querySelectorAll('.chapter-wipe-panel');
      wipePanels.forEach((panel) => {
        gsap.fromTo(
          panel,
          { clipPath: 'inset(12% 0% 0% 0%)', opacity: 0.7 },
          {
            clipPath: 'inset(0% 0% 0% 0%)',
            opacity: 1,
            duration: 0.8,
            ease: 'power2.out',
            scrollTrigger: {
              trigger: panel,
              start: 'top 85%',
              end: 'top 35%',
              scrub: 0.8,
            },
          }
        );
      });
    }, pageContainerRef);

    return () => ctx.revert();
  }, []);

  const scrollToScience = () => {
    const el = document.getElementById('science-chapter');
    if (el) {
      const top = el.getBoundingClientRect().top + window.scrollY - 76;
      window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
    }
  };

  return (
    <div ref={pageContainerRef} className="homepage-wrapper">
      {/* Chapter Progress Rail */}
      <ChapterProgressRail />

      {/* Header with dark theme over cinematic hero */}
      <PublicHeader theme="dark" />

      {/* =========================================================================
          CHAPTER 01 — EARTH ORBITAL ARCHIVE (Cinematic Navy Hero)
          ========================================================================= */}
      <section id="hero-chapter" className="cinematic-hero-section" aria-label="Earth Orbital Archive">
        {/* Subtle grid and orbital coordinates */}
        <div className="hero-cosmic-backdrop" aria-hidden="true">
          <div className="deep-space-stars" />
          <div className="orbital-grid-lines" />
        </div>

        <div className="hero-content-container">
          {/* Left Column: Editorial Content */}
          <div className="hero-editorial-col">
            {/* Eyebrow */}
            <div className="hero-eyebrow-strip hero-stagger-item">
              <span className="eyebrow-cross mono">+ 01</span>
              <span className="eyebrow-label mono">EARTH ORBITAL ARCHIVE</span>
              <span className="hero-regimes-faint mono">LEO // GEO</span>
            </div>

            {/* Headline */}
            <h1 className="hero-editorial-headline font-editorial hero-stagger-item">
              Understand<br />
              what moves<br />
              above us.
            </h1>

            {/* Subtitle */}
            <p className="hero-narrative-lead hero-stagger-item">
              Precision trajectory forecasting and maneuver intelligence. Sputnik Centinela combines high-quality orbital data with physics-based prediction and machine-learned residual estimation to deliver rigorous, interpretable satellite intelligence.
            </p>

            {/* Actions */}
            <div className="hero-cta-group hero-stagger-item">
              <Button
                variant="primary"
                size="lg"
                onClick={() => navigate('/catalog')}
                icon={<ArrowRight size={18} />}
                className="hero-btn-explore"
              >
                Explore Public Catalogue
              </Button>

              <Button
                variant="outline"
                size="lg"
                onClick={() => navigate('/workspace')}
                icon={<Lock size={16} />}
                className="hero-btn-workspace"
              >
                Sign In to Workspace
              </Button>
            </div>

            {/* Verified Metrics Strip */}
            <div className="hero-verified-strip hero-stagger-item">
              <div className="strip-item">
                <span className="strip-number font-editorial">{stats?.total_satellites ?? 445}</span>
                <span className="strip-label">Spacecraft in catalogue</span>
              </div>

              <div className="strip-item">
                <span className="strip-number font-editorial">{stats?.satellites_with_events ?? 101}</span>
                <span className="strip-label">Detected maneuvers</span>
              </div>

              <div className="strip-item">
                <span className="strip-number font-editorial">90%</span>
                <span className="strip-label">
                  Conformal coverage*
                  <small className="strip-footnote">* Calibrated evaluation set. See methodology.</small>
                </span>
              </div>
            </div>
          </div>

          {/* Right Column: Realistic Satellite Artwork & Orbital Telemetry */}
          <div className="hero-spacecraft-col" ref={heroSatRef}>
            <div className="satellite-visual-stage">
              {/* Satellite Image Asset from approved concept board */}
              <img
                src={getAssetUrl('assets/hero_satellite_orbit.png')}
                alt="Representative satellite in Low Earth Orbit with solar panels deployed above Earth horizon"
                className="hero-satellite-img"
              />

              {/* Dynamic Orbital Line SVG Overlay */}
              <svg
                ref={heroOrbitRef}
                className="hero-orbit-svg"
                viewBox="0 0 600 500"
                fill="none"
                aria-hidden="true"
              >
                {/* LEO Arc */}
                <path
                  d="M 50 180 C 180 80, 420 100, 560 280"
                  stroke="rgba(57, 189, 213, 0.45)"
                  strokeWidth="1.5"
                  strokeDasharray="4 4"
                  className="hero-orbit-draw"
                />
                {/* GEO Ellipse */}
                <ellipse
                  cx="320"
                  cy="260"
                  rx="260"
                  ry="170"
                  stroke="rgba(110, 135, 147, 0.3)"
                  strokeWidth="1"
                  strokeDasharray="8 6"
                />
              </svg>

              {/* Precise Telemetry Callout Box */}
              <div className="hero-telemetry-hud mono" aria-hidden="true">
                <div className="hud-coord-row">
                  <span className="hud-label">LAT</span>
                  <span className="hud-val">28.6°</span>
                </div>
                <div className="hud-coord-row">
                  <span className="hud-label">LON</span>
                  <span className="hud-val">77.2°</span>
                </div>
                <div className="hud-coord-row">
                  <span className="hud-label">ALT</span>
                  <span className="hud-val">532 KM</span>
                </div>
                <div className="hud-target-reticle">+</div>
              </div>
            </div>
          </div>
        </div>

        {/* Scroll cue leading into Section 2 */}
        <div
          className="hero-scroll-cue"
          onClick={scrollToScience}
          role="button"
          tabIndex={0}
          aria-label="Scroll to Science in Practice chapter"
        >
          <span className="cue-label mono">02 // SCIENCE IN PRACTICE</span>
          <ChevronDown size={14} className="cue-icon" />
        </div>
      </section>

      {/* =========================================================================
          CHAPTER 02 — SCIENCE IN PRACTICE (Warm Paper Natural Flow)
          ========================================================================= */}
      <section id="science-chapter" className="science-chapter-section" aria-label="Science in Practice">
        <div className="section-container">
          {/* Chapter Rule & Kicker */}
          <div className="chapter-kicker-row">
            <span className="chapter-kicker-tag mono">+ 02 SCIENCE IN PRACTICE</span>
            <span className="chapter-kicker-line" />
            <span className="chapter-kicker-meta mono">WGS-72 // BROUWER-LYDDANE MEAN</span>
          </div>

          {/* Section Heading */}
          <div className="science-heading-block">
            <h2 className="science-headline font-editorial">
              From observations to insight.
            </h2>
            <p className="science-lead-text">
              We combine multi-source orbital data, high-fidelity propagation, and statistical learning to detect maneuvers, estimate trajectories, and quantify uncertainty.
            </p>
            <div className="science-action-row">
              <Button
                variant="outline"
                size="md"
                onClick={() => navigate('/science')}
                icon={<ArrowRight size={16} />}
              >
                Our Methodology
              </Button>
            </div>
          </div>

          {/* Natural Flow 2-Column Section: 3 Steps + Orbital Earth Schematic */}
          <div className="science-flow-grid">
            {/* Left Column: Natural Flow Steps (No pinning) */}
            <div className="science-steps-col">
              {/* Step 1: Observation */}
              <div
                className={`science-step-card ${activeStep === 1 ? 'is-active' : ''}`}
                onClick={() => setActiveStep(1)}
                onMouseEnter={() => setActiveStep(1)}
              >
                <div className="step-tag mono">
                  <span className="step-num">1</span>
                  <span className="step-title">OBSERVATION</span>
                </div>
                <h3 className="step-heading font-editorial">
                  Continuous TLE, sensor data &amp; public sources
                </h3>
                <p className="step-prose">
                  Ingestion of verified Two-Line Elements (TLE) and Space-Track General Perturbations (GP) ephemerides. Raw osculating state vectors are converted into Brouwer-Lyddane mean orbital elements while strictly preserving unmeasured observation spans as authentic gaps.
                </p>
              </div>

              {/* Step 2: Propagation */}
              <div
                className={`science-step-card ${activeStep === 2 ? 'is-active' : ''}`}
                onClick={() => setActiveStep(2)}
                onMouseEnter={() => setActiveStep(2)}
              >
                <div className="step-tag mono">
                  <span className="step-num">2</span>
                  <span className="step-title">PROPAGATION</span>
                </div>
                <h3 className="step-heading font-editorial">
                  Physics-based analytical orbital models
                </h3>
                <p className="step-prose">
                  Calculates Keplerian mean motion and models Earth oblateness (J2) secular nodal precession. This analytical baseline serves as the invariant ground truth against which unexpected station-keeping and orbit-raising maneuvers are detected.
                </p>
              </div>

              {/* Step 3: Analysis */}
              <div
                className={`science-step-card ${activeStep === 3 ? 'is-active' : ''}`}
                onClick={() => setActiveStep(3)}
                onMouseEnter={() => setActiveStep(3)}
              >
                <div className="step-tag mono">
                  <span className="step-num">3</span>
                  <span className="step-title">ANALYSIS</span>
                </div>
                <h3 className="step-heading font-editorial">
                  Residual learning &amp; maneuver detection
                </h3>
                <p className="step-prose">
                  Inductive split-conformal prediction intervals guarantee 90% finite-sample marginal coverage. Machine learning residual corrections are deployed strictly where they demonstrate verified empirical skill over physics baselines.
                </p>
              </div>
            </div>

            {/* Right Column: Earth & Orbits Schematic */}
            <div className="science-diagram-col">
              <div className="earth-orbits-stage">
                <img
                  src={getAssetUrl('assets/science_earth_orbits.png')}
                  alt="Earth globe with three tilted orbital ellipses illustrating Observation, Propagation, and Analysis"
                  className="earth-orbits-img"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================================
          CHAPTER 03 — EXPLORE & ANALYSE (Deep Aerospace Navy Public Chapter)
          ========================================================================= */}
      <section id="public-chapter" className="chapter-wipe-panel public-chapter-section" aria-label="Explore & Analyse">
        <div className="section-container">
          {/* Chapter Rule */}
          <div className="chapter-kicker-row kicker-dark">
            <span className="chapter-kicker-tag mono">+ 03 EXPLORE &amp; ANALYSE</span>
            <span className="chapter-kicker-line line-dark" />
            <span className="chapter-kicker-meta mono">OPEN SATELLITE DOSSIERS</span>
          </div>

          <div className="public-chapter-grid">
            {/* Left: Text & Action */}
            <div className="public-chapter-text">
              <h2 className="chapter-headline font-editorial">
                Explore &amp; Analyse
              </h2>
              <h3 className="chapter-sub-headline font-editorial">
                Discover satellites. Explore their stories.
              </h3>
              <p className="chapter-lead-text">
                Search the public catalogue, inspect orbital histories, view forecasts, and explore detected maneuvers. No account required.
              </p>

              <div className="chapter-actions-row">
                <Button
                  variant="primary"
                  size="lg"
                  onClick={() => navigate('/catalog')}
                  icon={<ArrowRight size={18} />}
                  className="btn-open-catalog"
                >
                  Open Public Catalogue
                </Button>
              </div>
            </div>

            {/* Right: Satellite Dossier Card Overlay */}
            <div className="public-chapter-visual">
              <div className="dossier-card-overlay">
                <div className="dossier-badge mono">SATELLITE DOSSIER</div>
                <div className="dossier-field-row mono">
                  <span className="df-label">NORAD ID</span>
                  <span className="df-val">48274</span>
                </div>
                <div className="dossier-field-row mono">
                  <span className="df-label">NAME</span>
                  <span className="df-val">STARLINK-31527</span>
                </div>
                <div className="dossier-field-row mono">
                  <span className="df-label">REGIME</span>
                  <span className="df-val text-cyan">LEO</span>
                </div>
                <div className="dossier-field-row mono">
                  <span className="df-label">INCLINATION</span>
                  <span className="df-val">53.2°</span>
                </div>
                <div className="dossier-field-row mono">
                  <span className="df-label">PERIOD</span>
                  <span className="df-val">95.1 min</span>
                </div>
                <button
                  className="dossier-view-link mono"
                  onClick={() => navigate('/catalog')}
                >
                  VIEW DETAILS &rarr;
                </button>
              </div>

              {/* Background satellite visual */}
              <img
                src={getAssetUrl('assets/public_panel_satellite.png')}
                alt="Satellite in orbit over space"
                className="public-panel-satellite-img"
              />
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================================
          CHAPTER 04 — MY SATELLITES (Warm Archival Workspace Chapter)
          ========================================================================= */}
      <section id="private-chapter" className="chapter-wipe-panel private-chapter-section" aria-label="My Satellites">
        <div className="section-container">
          {/* Chapter Rule */}
          <div className="chapter-kicker-row">
            <span className="chapter-kicker-tag mono">+ 04 MY SATELLITES</span>
            <span className="chapter-kicker-line" />
            <span className="chapter-kicker-meta mono">AUTHENTICATED OPERATIONS</span>
          </div>

          <div className="private-chapter-grid">
            {/* Left: Text & Action */}
            <div className="private-chapter-text">
              <h2 className="chapter-headline font-editorial">
                My Satellites
              </h2>
              <h3 className="chapter-sub-headline font-editorial">
                Your fleet. Deeper intelligence.
              </h3>
              <p className="chapter-lead-text">
                Sign in to monitor your spacecraft, manage your fleet, analyse events, and access private data operations.
              </p>

              <div className="chapter-actions-row">
                <Button
                  variant="primary"
                  size="lg"
                  onClick={() => navigate('/workspace')}
                  icon={<Lock size={16} />}
                >
                  Sign In to Workspace
                </Button>
              </div>
            </div>

            {/* Right: Ground Station Antennas Illustration & Data Source Callouts */}
            <div className="private-chapter-visual">
              <div className="ground-station-card">
                <img
                  src={getAssetUrl('assets/ground_station_dishes.png')}
                  alt="Deep-space communication dish ground station antennas"
                  className="ground-station-img"
                />

                <div className="data-sources-callout mono">
                  <span className="sources-title">DATA SOURCES</span>
                  <ul className="sources-list">
                    <li>• Public TLE archives</li>
                    <li>• Space-track data</li>
                    <li>• Open orbital datasets</li>
                    <li>• Research-grade models</li>
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================================
          CHAPTER 05 — BUILT FOR REAL-WORLD OPERATIONS (Methodology Teaser)
          ========================================================================= */}
      <section id="operations-chapter" className="operations-teaser-section" aria-label="Built for Real-World Operations">
        <div className="section-container">
          <div className="operations-card">
            <div className="operations-tag mono">+ 05 BUILT FOR REAL-WORLD OPERATIONS</div>
            <h3 className="operations-headline font-editorial">
              Transparent science. Practical insights.
            </h3>
            <p className="operations-lead">
              Every forecast horizon is backed by inductive split-conformal calibration with 90% finite-sample marginal coverage guarantees. We clearly report observation gaps, model limitations, and baseline benchmarks.
            </p>
            <div className="operations-btn-row">
              <Button
                variant="outline"
                size="md"
                onClick={() => navigate('/science')}
                icon={<FileText size={16} />}
              >
                Read Scientific Monograph
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================================
          FOOTER
          ========================================================================= */}
      <PublicFooter />
    </div>
  );
};
