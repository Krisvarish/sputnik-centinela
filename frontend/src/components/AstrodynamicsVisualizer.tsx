import React, { useEffect, useRef } from 'react';
import {
  SW,
  SH,
  MOSH_DURATION,
  ASTRODYNAMICS_GLOBE_FALLBACK,
  ASTRODYNAMICS_SAT_FALLBACK,
} from './astrodynamicsAssets';
import {
  renderSec02StepToCtx,
  renderSec02Datamosh,
} from './astrodynamicsRenderer';
import './AstrodynamicsVisualizer.css';

export interface AstrodynamicsVisualizerProps {
  activeStep: 1 | 2 | 3;
  onStepChange?: (step: 1 | 2 | 3) => void;
  className?: string;
}

export const getSceneDescription = (step: number): string => {
  switch (step) {
    case 1:
      return 'Scene 1: Satellite observation pass, Svalbard and Goldstone ground radar tracking coverage cones, osculating wave vs Brouwer-Lyddane mean, and authentic unmeasured data gap.';
    case 2:
      return 'Scene 2: True 3D orbital propagation, solid Earth globe occlusion, Keplerian equal-area swept sector, and J2 secular nodal regression.';
    case 3:
      return 'Scene 3: Trajectory analysis, J2 physics baseline, machine-learned residual maneuver detection with perigee delta-V burn node, and 90% inductive split-conformal prediction corridor.';
    default:
      return 'Astrodynamics simulation scene.';
  }
};

export const AstrodynamicsVisualizer: React.FC<AstrodynamicsVisualizerProps> = ({
  activeStep,
  onStepChange,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const bufFromRef = useRef<HTMLCanvasElement | null>(null);
  const bufToRef = useRef<HTMLCanvasElement | null>(null);
  const animFrameRef = useRef<number | null>(null);

  const imagesRef = useRef<{
    globe: HTMLImageElement;
    sat: HTMLImageElement;
    loaded: boolean;
  } | null>(null);

  const stateRef = useRef<{
    currentStep: number;
    prevStep: number;
    moshTimer: number;
    simTime: number;
    lastTs: number | null;
    isVisible: boolean;
    prefersReducedMotion: boolean;
  }>({
    currentStep: activeStep,
    prevStep: activeStep,
    moshTimer: 1.0,
    simTime: 0,
    lastTs: null,
    isVisible: true,
    prefersReducedMotion: false,
  });

  // Respond to activeStep prop changes
  useEffect(() => {
    const s = stateRef.current;
    if (s.currentStep !== activeStep) {
      if (s.prefersReducedMotion) {
        s.prevStep = activeStep;
        s.currentStep = activeStep;
        s.moshTimer = 1.0;
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext('2d');
        const imgs = imagesRef.current;
        if (ctx && imgs) {
          renderSec02StepToCtx(ctx, activeStep, s.simTime || 1.5, imgs.globe, imgs.sat);
        }
      } else {
        s.prevStep = s.currentStep;
        s.currentStep = activeStep;
        s.moshTimer = 0.0;
        // If currently offscreen, immediately render target step so screenshot/viewport is never stale
        if (!s.isVisible) {
          s.moshTimer = 1.0;
          const canvas = canvasRef.current;
          const ctx = canvas?.getContext('2d');
          const imgs = imagesRef.current;
          if (ctx && imgs) {
            renderSec02StepToCtx(ctx, activeStep, s.simTime || 1.5, imgs.globe, imgs.sat);
          }
        }
      }
    }
  }, [activeStep]);

  // Main rendering engine lifecycle
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;

    // Allocate offscreen buffers once
    if (!bufFromRef.current) {
      const bFrom = document.createElement('canvas');
      bFrom.width = SW;
      bFrom.height = SH;
      bufFromRef.current = bFrom;
    }
    if (!bufToRef.current) {
      const bTo = document.createElement('canvas');
      bTo.width = SW;
      bTo.height = SH;
      bufToRef.current = bTo;
    }

    const bFrom = bufFromRef.current;
    const bTo = bufToRef.current;
    const ctxFrom = bFrom.getContext('2d');
    const ctxTo = bTo.getContext('2d');
    if (!ctxFrom || !ctxTo) return;
    ctxFrom.imageSmoothingEnabled = false;
    ctxTo.imageSmoothingEnabled = false;

    // Query reduced motion preference
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    stateRef.current.prefersReducedMotion = mediaQuery.matches;

    const handleMotionChange = (e: MediaQueryListEvent) => {
      stateRef.current.prefersReducedMotion = e.matches;
      if (e.matches) {
        stateRef.current.moshTimer = 1.0;
      }
    };
    mediaQuery.addEventListener('change', handleMotionChange);

    // Setup asset images with fallback
    if (!imagesRef.current) {
      const globe = new Image();
      const sat = new Image();

      let loadedCount = 0;
      const onAssetLoad = () => {
        loadedCount++;
        if (loadedCount >= 2 && imagesRef.current) {
          imagesRef.current.loaded = true;
          const cvs = canvasRef.current;
          const c = cvs?.getContext('2d');
          if (c) {
            renderSec02StepToCtx(
              c,
              stateRef.current.currentStep,
              stateRef.current.simTime || 1.5,
              imagesRef.current.globe,
              imagesRef.current.sat
            );
          }
        }
      };

      globe.onload = onAssetLoad;
      globe.onerror = () => {
        globe.src = ASTRODYNAMICS_GLOBE_FALLBACK;
      };

      sat.onload = onAssetLoad;
      sat.onerror = () => {
        sat.src = ASTRODYNAMICS_SAT_FALLBACK;
      };

      const getAssetUrl = (assetPath: string) =>
        `${import.meta.env.BASE_URL}${assetPath.replace(/^\//, '')}`;
      globe.src = getAssetUrl('assets/astrodynamics_globe.png');
      sat.src = getAssetUrl('assets/astrodynamics_sat.png');

      imagesRef.current = { globe, sat, loaded: false };
    }

    // Visibility Listener
    const handleVisibilityChange = () => {
      stateRef.current.isVisible = !document.hidden;
      if (!document.hidden) {
        stateRef.current.lastTs = null;
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    // Intersection Observer to pause rendering when offscreen
    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined' && containerRef.current) {
      observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            const wasVisible = stateRef.current.isVisible;
            stateRef.current.isVisible = entry.isIntersecting;
            if (entry.isIntersecting) {
              stateRef.current.lastTs = null;
              if (!wasVisible) {
                const cvs = canvasRef.current;
                const c = cvs?.getContext('2d');
                const imgs = imagesRef.current;
                if (c && imgs) {
                  renderSec02StepToCtx(
                    c,
                    stateRef.current.currentStep,
                    stateRef.current.simTime || 1.5,
                    imgs.globe,
                    imgs.sat
                  );
                }
              }
            }
          }
        },
        { rootMargin: '300px', threshold: 0.01 }
      );
      observer.observe(containerRef.current);
    }

    let isRunning = true;

    const renderLoop = (ts: number) => {
      if (!isRunning) return;

      const s = stateRef.current;
      const imgs = imagesRef.current;

      if (!s.isVisible) {
        s.lastTs = null;
        animFrameRef.current = requestAnimationFrame(renderLoop);
        return;
      }

      if (!s.lastTs) s.lastTs = ts;
      const dt = Math.min((ts - s.lastTs) / 1000, 0.05);
      s.lastTs = ts;

      if (s.prefersReducedMotion) {
        // Render static frame (fixed snapshot time)
        const staticT = 1.5;
        if (imgs) {
          renderSec02StepToCtx(ctx, s.currentStep, staticT, imgs.globe, imgs.sat);
        }
        animFrameRef.current = requestAnimationFrame(renderLoop);
        return;
      }

      s.simTime += dt;

      if (imgs) {
        if (s.moshTimer < 1.0) {
          s.moshTimer = Math.min(1.0, s.moshTimer + dt / MOSH_DURATION);
          renderSec02StepToCtx(ctxFrom, s.prevStep, s.simTime, imgs.globe, imgs.sat);
          renderSec02StepToCtx(ctxTo, s.currentStep, s.simTime, imgs.globe, imgs.sat);
          renderSec02Datamosh(ctx, bFrom, bTo, s.moshTimer, s.simTime);
        } else {
          renderSec02StepToCtx(ctx, s.currentStep, s.simTime, imgs.globe, imgs.sat);
        }
      }

      animFrameRef.current = requestAnimationFrame(renderLoop);
    };

    animFrameRef.current = requestAnimationFrame(renderLoop);

    return () => {
      isRunning = false;
      if (animFrameRef.current !== null) {
        cancelAnimationFrame(animFrameRef.current);
      }
      mediaQuery.removeEventListener('change', handleMotionChange);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (observer) observer.disconnect();
    };
  }, []);

  const handleCanvasClick = () => {
    if (onStepChange) {
      const nextStep = ((activeStep % 3) + 1) as 1 | 2 | 3;
      onStepChange(nextStep);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLCanvasElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleCanvasClick();
    }
  };

  return (
    <div
      ref={containerRef}
      className={`astrodynamics-stage-container ${className}`}
      role="region"
      aria-label="Astrodynamics Visualizer"
    >
      <div className="astrodynamics-canvas-inner">
        <canvas
          ref={canvasRef}
          className="astrodynamics-pixel-canvas"
          width={SW}
          height={SH}
          onClick={handleCanvasClick}
          onKeyDown={handleKeyDown}
          tabIndex={0}
          role="img"
          aria-label={getSceneDescription(activeStep)}
          title="Click to cycle astrodynamics scenes"
        />
      </div>
      <div className="astrodynamics-sr-only" aria-live="polite">
        {getSceneDescription(activeStep)}
      </div>
    </div>
  );
};
