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
import { SatelliteHeroAnimation } from '../components/SatelliteHeroAnimation';
import { AstrodynamicsVisualizer } from '../components/AstrodynamicsVisualizer';
import { ArchitecturalDossierExplorer } from '../components/ArchitecturalDossierExplorer';
import { CustomSatelliteCommissioningBlueprint } from '../components/CustomSatelliteCommissioningBlueprint';
import { useAuth } from '../context/AuthContext';
import { useLenisScroll } from '../hooks/useLenisScroll';
import { api } from '../services/api';
import { CatalogStats } from '../types/models';
import './HomePage.css';

gsap.registerPlugin(ScrollTrigger);

const getAssetUrl = (assetPath: string) => `${import.meta.env.BASE_URL}${assetPath.replace(/^\//, '')}`;

export const HomePage: React.FC = () => {
  const { user } = useAuth();
  const [stats, setStats] = useState<CatalogStats | null>(null);
  const [activeStep, setActiveStep] = useState<number>(1);
  const navigate = useNavigate();
  const pageContainerRef = useRef<HTMLDivElement>(null);
  const heroSatRef = useRef<HTMLDivElement>(null);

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
              {/* Animated Satellite Reconnaissance, Datamosh & Orbital Tracking Component */}
              <SatelliteHeroAnimation />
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

          {/* Natural Flow 2-Column Section: 3 Steps + Interactive Astrodynamics Visualizer */}
          <div className="science-flow-grid">
            {/* Left Column: Natural Flow Steps (No pinning) */}
            <div className="science-steps-col" role="region" aria-label="Methodology stages">
              {/* Step 1: Observation */}
              <div
                className={`science-step-card ${activeStep === 1 ? 'is-active' : ''}`}
                onClick={() => setActiveStep(1)}
                onMouseEnter={() => setActiveStep(1)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setActiveStep(1);
                  }
                }}
                role="button"
                tabIndex={0}
                aria-pressed={activeStep === 1}
                aria-label="Stage 1: Observation. Continuous TLE, sensor data and public sources."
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
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setActiveStep(2);
                  }
                }}
                role="button"
                tabIndex={0}
                aria-pressed={activeStep === 2}
                aria-label="Stage 2: Propagation. Physics-based analytical orbital models."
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
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setActiveStep(3);
                  }
                }}
                role="button"
                tabIndex={0}
                aria-pressed={activeStep === 3}
                aria-label="Stage 3: Analysis. Residual learning and maneuver detection."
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

            {/* Right Column: Interactive Astrodynamics Visualizer */}
            <div className="science-diagram-col">
              <div className="earth-orbits-stage">
                <AstrodynamicsVisualizer
                  activeStep={activeStep as 1 | 2 | 3}
                  onStepChange={(step) => setActiveStep(step)}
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
            {/* Left: Text, Action & Capability Pillars */}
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

              {/* 3-Column Capability Spec Strip */}
              <div className="sec03-left-pillars" aria-label="Platform capability summary">
                <div>
                  <div className="sec03-pillar-num mono">01 // CATALOGUE</div>
                  <div className="sec03-pillar-title font-editorial">{stats?.total_satellites ?? 445} Dossiers</div>
                  <div className="sec03-pillar-sub">Verified LEO, MEO &amp; GEO ephemeris archives.</div>
                </div>
                <div>
                  <div className="sec03-pillar-num mono">02 // TELEMETRY</div>
                  <div className="sec03-pillar-title font-editorial">{stats?.satellites_with_events ?? 101} Maneuvers</div>
                  <div className="sec03-pillar-sub">Automated &Delta;V burn detection &amp; drift logs.</div>
                </div>
                <div>
                  <div className="sec03-pillar-num mono">03 // UNCERTAINTY</div>
                  <div className="sec03-pillar-title font-editorial">90% Coverage</div>
                  <div className="sec03-pillar-sub">7-day split-conformal trajectory bands.</div>
                </div>
              </div>
            </div>

            {/* Right: Architectural Dossier Specimen Explorer */}
            <div className="public-chapter-visual">
              <ArchitecturalDossierExplorer />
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
                  onClick={() => navigate(user ? '/workspace' : '/signin')}
                  icon={<Lock size={16} />}
                >
                  {user ? 'Open Mission Workspace' : 'Sign In to Workspace'}
                </Button>
              </div>
            </div>

            {/* Right: Single White Archival Card with Custom Satellite Commissioning Blueprint + DATA SOURCES */}
            <div className="private-chapter-visual">
              <div className="sec04-white-card">
                <CustomSatelliteCommissioningBlueprint />

                {/* Reference Data Sources Footer */}
                <div className="sec04-datasources-footer mono">
                  <span className="ds-eyebrow">DATA SOURCES</span>
                  <div className="ds-grid">
                    <div className="ds-item">
                      <span className="ds-bullet">•</span>
                      <span>Public TLE archives</span>
                    </div>
                    <div className="ds-item">
                      <span className="ds-bullet">•</span>
                      <span>Space-track data</span>
                    </div>
                    <div className="ds-item">
                      <span className="ds-bullet">•</span>
                      <span>Open orbital datasets</span>
                    </div>
                    <div className="ds-item">
                      <span className="ds-bullet">•</span>
                      <span>Research-grade models</span>
                    </div>
                  </div>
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
