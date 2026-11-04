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
import { ScrollProgressIndicator } from '../components/ScrollProgressIndicator';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { SatelliteHeroAnimation } from '../components/SatelliteHeroAnimation';
import { AstrodynamicsVisualizer } from '../components/AstrodynamicsVisualizer';
import { ArchitecturalDossierExplorer } from '../components/ArchitecturalDossierExplorer';
import { CustomSatelliteCommissioningBlueprint } from '../components/CustomSatelliteCommissioningBlueprint';
import { useAuth } from '../context/AuthContext';
import { useLenisScroll } from '../hooks/useLenisScroll';
import { useGSAP } from '@gsap/react';
import { api } from '../services/api';
import { CatalogStats } from '../types/models';
import './HomePage.css';

gsap.registerPlugin(ScrollTrigger, useGSAP);

const getAssetUrl = (assetPath: string) => `${import.meta.env.BASE_URL}${assetPath.replace(/^\//, '')}`;

export const HomePage: React.FC = () => {
  const { user } = useAuth();
  const [stats, setStats] = useState<CatalogStats | null>(null);
  const [activeStep, setActiveStep] = useState<number>(1);
  const navigate = useNavigate();
  const pageContainerRef = useRef<HTMLDivElement>(null);
  const heroSatRef = useRef<HTMLDivElement>(null);

  // Initialize coordinated Lenis smooth scroll synchronized with GSAP ScrollTrigger
  const lenisRef = useLenisScroll(true);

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

  // Coordinated GSAP ScrollTrigger orchestration with @gsap/react lifecycle management
  useGSAP(
    () => {
      const mm = gsap.matchMedia();

      mm.add('(prefers-reduced-motion: no-preference)', () => {
        // =====================================================================
        // SECTION 01 — HERO CHOREOGRAPHY (Initial Load)
        // =====================================================================
        // Staggered entrance for hero typography, CTA actions, and metrics
        gsap.from('.hero-stagger-item', {
          y: 20,
          opacity: 0,
          duration: 0.75,
          stagger: 0.08,
          ease: 'power2.out',
        });

        // Hero satellite outer wrapper entrance & subtle scroll drift
        if (heroSatRef.current) {
          gsap.from(heroSatRef.current, {
            y: 16,
            opacity: 0,
            duration: 0.85,
            ease: 'power2.out',
            delay: 0.15,
          });

          gsap.to(heroSatRef.current, {
            y: 24,
            ease: 'none',
            scrollTrigger: {
              trigger: '#hero-chapter',
              start: 'top top',
              end: 'bottom top',
              scrub: 0.6,
            },
          });
        }

        // =====================================================================
        // SECTION 02 — SCIENCE IN PRACTICE (METHODOLOGY)
        // Never hide content with permanent opacity 0; trigger entrance smoothly on enter
        // =====================================================================
        ScrollTrigger.create({
          trigger: '#science-chapter',
          start: 'top 85%',
          once: true,
          onEnter: () => {
            gsap.fromTo(
              '#science-chapter .science-reveal-group',
              { y: 16, opacity: 0.5 },
              { y: 0, opacity: 1, duration: 0.6, stagger: 0.06, ease: 'power2.out' }
            );
            gsap.fromTo(
              '#science-chapter .science-step-card',
              { y: 16, opacity: 0.5 },
              { y: 0, opacity: 1, duration: 0.6, stagger: 0.08, delay: 0.08, ease: 'power2.out' }
            );
          },
        });

        // =====================================================================
        // SECTION 03 — EXPLORE & ANALYSE (DOSSIER EXPLORER)
        // =====================================================================
        ScrollTrigger.create({
          trigger: '#public-chapter',
          start: 'top 85%',
          once: true,
          onEnter: () => {
            gsap.fromTo(
              '#public-chapter .sec03-reveal-group',
              { y: 16, opacity: 0.5 },
              { y: 0, opacity: 1, duration: 0.6, stagger: 0.06, ease: 'power2.out' }
            );
            gsap.fromTo(
              '#public-chapter .public-chapter-visual',
              { y: 18, opacity: 0.5 },
              { y: 0, opacity: 1, duration: 0.7, delay: 0.1, ease: 'power2.out' }
            );
          },
        });

        // Subtle bounded depth shift to outer specimen composition only
        gsap.to('#public-chapter .public-chapter-visual', {
          y: -12,
          ease: 'none',
          scrollTrigger: {
            trigger: '#public-chapter',
            start: 'top bottom',
            end: 'bottom top',
            scrub: 0.6,
          },
        });

        // =====================================================================
        // SECTION 04 — MY SATELLITES (COMMISSIONING BLUEPRINT)
        // =====================================================================
        ScrollTrigger.create({
          trigger: '#private-chapter',
          start: 'top 85%',
          once: true,
          onEnter: () => {
            gsap.fromTo(
              '#private-chapter .sec04-reveal-group',
              { y: 16, opacity: 0.5 },
              { y: 0, opacity: 1, duration: 0.6, stagger: 0.06, ease: 'power2.out' }
            );
            gsap.fromTo(
              '#private-chapter .sec04-white-card',
              { y: 18, opacity: 0.5 },
              { y: 0, opacity: 1, duration: 0.7, delay: 0.1, ease: 'power2.out' }
            );
          },
        });

        // Subtle bounded depth shift to outer commissioning visual only
        gsap.to('#private-chapter .private-chapter-visual', {
          y: -10,
          ease: 'none',
          scrollTrigger: {
            trigger: '#private-chapter',
            start: 'top bottom',
            end: 'bottom top',
            scrub: 0.6,
          },
        });

        // =====================================================================
        // SECTION 05 — OPERATIONS TEASER
        // =====================================================================
        ScrollTrigger.create({
          trigger: '#operations-chapter',
          start: 'top 88%',
          once: true,
          onEnter: () => {
            gsap.fromTo(
              '#operations-chapter .operations-card',
              { y: 16, opacity: 0.5 },
              { y: 0, opacity: 1, duration: 0.6, ease: 'power2.out' }
            );
          },
        });
      });

      return () => mm.revert();
    },
    { scope: pageContainerRef }
  );

  const scrollToScience = () => {
    if (lenisRef.current) {
      lenisRef.current.scrollTo('#science-chapter', { offset: -76 });
    } else {
      const el = document.getElementById('science-chapter');
      if (el) {
        const top = el.getBoundingClientRect().top + window.scrollY - 76;
        window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
      }
    }
  };

  return (
    <div ref={pageContainerRef} className="homepage-wrapper">
      {/* Header with dark theme over cinematic hero */}
      <PublicHeader theme="dark" />

      {/* Understated Top Scroll Progress Indicator with interactive chapter segments */}
      <ScrollProgressIndicator
        onNavigateChapter={(id) => {
          if (lenisRef.current) {
            lenisRef.current.scrollTo('#' + id, { offset: -76 });
          } else {
            const el = document.getElementById(id);
            if (el) {
              const top = el.getBoundingClientRect().top + window.scrollY - 76;
              window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
            }
          }
        }}
      />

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
              <span className="eyebrow-cross mono">+</span>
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
          <span className="cue-label mono">SCIENCE IN PRACTICE</span>
          <ChevronDown size={14} className="cue-icon" />
        </div>
      </section>

      {/* =========================================================================
          CHAPTER 02 — SCIENCE IN PRACTICE (Warm Paper Natural Flow)
          ========================================================================= */}
      <section id="science-chapter" className="science-chapter-section" aria-label="Science in Practice">
        <div className="section-container">
          {/* Chapter Rule & Kicker */}
          <div className="chapter-kicker-row science-reveal-group">
            <span className="chapter-kicker-tag mono">+ SCIENCE IN PRACTICE</span>
            <span className="chapter-kicker-line" />
            <span className="chapter-kicker-meta mono">WGS-72 // BROUWER-LYDDANE MEAN</span>
          </div>

          {/* Section Heading */}
          <div className="science-heading-block">
            <h2 className="science-headline font-editorial science-reveal-group">
              From observations to insight.
            </h2>
            <p className="science-lead-text science-reveal-group">
              We combine multi-source orbital data, high-fidelity propagation, and statistical learning to detect maneuvers, estimate trajectories, and quantify uncertainty.
            </p>
            <div className="science-action-row science-reveal-group">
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
      <section id="public-chapter" className="public-chapter-section" aria-label="Explore & Analyse">
        <div className="section-container">
          {/* Chapter Rule */}
          <div className="chapter-kicker-row kicker-dark sec03-reveal-group">
            <span className="chapter-kicker-tag mono">+ EXPLORE &amp; ANALYSE</span>
            <span className="chapter-kicker-line line-dark" />
            <span className="chapter-kicker-meta mono">OPEN SATELLITE DOSSIERS</span>
          </div>

          <div className="public-chapter-grid">
            {/* Left: Text, Action & Capability Pillars */}
            <div className="public-chapter-text">
              <h2 className="chapter-headline font-editorial sec03-reveal-group">
                Explore &amp; Analyse
              </h2>
              <h3 className="chapter-sub-headline font-editorial sec03-reveal-group">
                Discover satellites. Explore their stories.
              </h3>
              <p className="chapter-lead-text sec03-reveal-group">
                Search the public catalogue, inspect orbital histories, view forecasts, and explore detected maneuvers. No account required.
              </p>

              <div className="chapter-actions-row sec03-reveal-group">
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
              <div className="sec03-left-pillars sec03-reveal-group" aria-label="Platform capability summary">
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
      <section id="private-chapter" className="private-chapter-section" aria-label="My Satellites">
        <div className="section-container">
          {/* Chapter Rule */}
          <div className="chapter-kicker-row sec04-reveal-group">
            <span className="chapter-kicker-tag mono">+ MY SATELLITES</span>
            <span className="chapter-kicker-line" />
            <span className="chapter-kicker-meta mono">AUTHENTICATED OPERATIONS</span>
          </div>

          <div className="private-chapter-grid">
            {/* Left: Text & Action */}
            <div className="private-chapter-text">
              <h2 className="chapter-headline font-editorial sec04-reveal-group">
                My Satellites
              </h2>
              <h3 className="chapter-sub-headline font-editorial sec04-reveal-group">
                Your fleet. Deeper intelligence.
              </h3>
              <p className="chapter-lead-text sec04-reveal-group">
                Sign in to monitor your spacecraft, manage your fleet, analyse events, and access private data operations.
              </p>

              <div className="chapter-actions-row sec04-reveal-group">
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
            <div className="operations-tag mono">+ BUILT FOR REAL-WORLD OPERATIONS</div>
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
