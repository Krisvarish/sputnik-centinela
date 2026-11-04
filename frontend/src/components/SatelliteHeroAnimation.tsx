import React, { useEffect, useRef, useState } from 'react';
import {
  HERO_ANIM_PAD_SRC,
  HERO_ANIM_ROCKET_SRC,
  HERO_ANIM_HERO_LIMB_SRC,
  HERO_ANIM_HERO_SAT_SRC,
  HERO_ANIM_HERO_XRAY_SRC,
  HERO_ANIM_CENTINELA_GLOBE_SRC,
} from './heroAnimationAssets';
import './SatelliteHeroAnimation.css';

const W = 250;
const H = 250;

const PAL = {
  abyss: '#070d17',
  navy: '#0b1423',
  gridLine: 'rgba(57, 189, 212, 0.075)',
  cyan: '#39bdd4',
  cyanBright: '#7dd3fc',
  iceWhite: '#dcf8ff',
  amber: '#f59e0b',
  amberBright: '#fbbf24',
  slate: '#475569',
  slateDark: '#1e293b',
  white: '#e2f1ff',
  pureWhite: '#ffffff',
  sky: '#0c1131',
  periwinkle: '#8b99e0',
  sparkOrange: '#d96b43',
  sparkGold: '#ffe885',
};

// Mode B Launch & Staging Timings
const T_IGNITE = 0.8;
const T_LIFTOFF = 2.0;
const T_S1_MECO = 6.1;
const T_S1_SEP = 6.3;
const T_S2_IGNITE = 6.6;
const T_LES_SEP = 7.3;
const T_S2_SECO = 8.6;
const T_S2_SEP = 8.8;
const T_S3_IGNITE = 9.1;
const T_FAIR_SEP = 10.4;
const T_S3_SEP = 11.4;
const T_ORBIT_SHIFT = 14.5;
const T_ORBIT_LOCK = 17.0;

function clamp01(v: number) {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(a: number, b: number, t: number) {
  const p = clamp01((t - a) / (b - a));
  return p * p * (3 - 2 * p);
}

function easeOutCubic(a: number, b: number, t: number) {
  const p = clamp01((t - a) / (b - a));
  return 1 - Math.pow(1 - p, 3);
}

function easeInQuad(a: number, b: number, t: number) {
  const p = clamp01((t - a) / (b - a));
  return p * p;
}

function pxRect(
  targetCtx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string
) {
  targetCtx.fillStyle = color;
  targetCtx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

const moshBlocks = Array.from({ length: 95 }, (_, i) => ({
  bx: ((i * 29) % 30) * 8,
  by: ((i * 19) % 30) * 8,
  bw: i % 3 === 0 ? 24 : i % 2 === 0 ? 16 : 8,
  bh: i % 4 === 0 ? 16 : 8,
  vx: ((i * 37) % 64) - 32,
  vy: ((i * 23) % 44) - 22,
  threshold: (i % 10) / 10.0,
  asciiChar: ['0', '1', '#', '@', 'Δ', 'V', '+', ':', '=', '%'][i % 10],
}));

const stars = Array.from({ length: 68 }, (_, i) => ({
  x: (i * 47 + 13) % W,
  y: (i * 83 + 7) % H,
  size: i % 13 === 0 ? 2 : 1,
  speed: 0.25 + (i % 5) * 0.12,
  phase: i * 1.1,
}));

export interface SatelliteHeroAnimationProps {
  className?: string;
  initialMode?: 'centinela' | 'launch';
}

export const SatelliteHeroAnimation: React.FC<SatelliteHeroAnimationProps> = ({
  className = '',
  initialMode,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageTextRef = useRef<HTMLSpanElement>(null);
  const dotRef = useRef<HTMLSpanElement>(null);
  const hudLatRef = useRef<HTMLSpanElement>(null);
  const hudLonRef = useRef<HTMLSpanElement>(null);
  const hudAltRef = useRef<HTMLSpanElement>(null);

  const [isReducedMotion, setIsReducedMotion] = useState(false);
  const [isPlayingMotion, setIsPlayingMotion] = useState(true);

  // Animation time and state refs
  const simTimeRef = useRef(
    typeof window !== 'undefined' && window.location.search.includes('simTime=')
      ? parseFloat(new URLSearchParams(window.location.search).get('simTime') || '0')
      : 0
  );
  const lastTsRef = useRef<number | null>(null);
  const animFrameIdRef = useRef<number | null>(null);
  const isVisibleRef = useRef(true);

  // Image assets
  const imagesRef = useRef<{
    pad: HTMLImageElement;
    rocket: HTMLImageElement;
    limb: HTMLImageElement;
    sat: HTMLImageElement;
    xray: HTMLImageElement;
    globe: HTMLImageElement;
    loaded: boolean;
  }>({
    pad: new Image(),
    rocket: new Image(),
    limb: new Image(),
    sat: new Image(),
    xray: new Image(),
    globe: new Image(),
    loaded: false,
  });

  // Offscreen canvas buffers for P-frame Datamosh
  const bufARef = useRef<HTMLCanvasElement | null>(null);
  const bufBRef = useRef<HTMLCanvasElement | null>(null);

  // Check prefers-reduced-motion
  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (mediaQuery.matches) {
      setIsReducedMotion(true);
      setIsPlayingMotion(false);
    }
    const handler = (e: MediaQueryListEvent) => {
      setIsReducedMotion(e.matches);
      if (e.matches) setIsPlayingMotion(false);
    };
    mediaQuery.addEventListener?.('change', handler);
    return () => mediaQuery.removeEventListener?.('change', handler);
  }, []);


  // Main rendering engine
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;

    // Create offscreen buffers
    if (!bufARef.current) {
      const bA = document.createElement('canvas');
      bA.width = W;
      bA.height = H;
      bufARef.current = bA;
    }
    if (!bufBRef.current) {
      const bB = document.createElement('canvas');
      bB.width = W;
      bB.height = H;
      bufBRef.current = bB;
    }

    const ctxA = bufARef.current.getContext('2d')!;
    ctxA.imageSmoothingEnabled = false;
    const ctxB = bufBRef.current.getContext('2d')!;
    ctxB.imageSmoothingEnabled = false;

    // Load assets
    const imgs = imagesRef.current;
    let loadedCount = 0;
    const featheredLimbCanvas = document.createElement('canvas');
    featheredLimbCanvas.width = W;
    featheredLimbCanvas.height = H;
    let limbFeathered = false;

    const prepareFeatheredLimb = () => {
      const flCtx = featheredLimbCanvas.getContext('2d');
      if (!flCtx) return;
      flCtx.clearRect(0, 0, W, H);
      flCtx.drawImage(imgs.limb, 0, 0);

      // Softly dissolve the bottom edge (y: 200 -> 250) into deep space
      flCtx.globalCompositeOperation = 'destination-out';
      const bGrad = flCtx.createLinearGradient(0, 195, 0, 250);
      bGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
      bGrad.addColorStop(1, 'rgba(0, 0, 0, 1)');
      flCtx.fillStyle = bGrad;
      flCtx.fillRect(0, 195, W, 55);

      // Softly dissolve the left edge (x: 28 -> 0) into deep space
      const lGrad = flCtx.createLinearGradient(28, 0, 0, 0);
      lGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
      lGrad.addColorStop(1, 'rgba(0, 0, 0, 1)');
      flCtx.fillStyle = lGrad;
      flCtx.fillRect(0, 0, 28, H);

      flCtx.globalCompositeOperation = 'source-over';
      limbFeathered = true;
    };

    const checkLoaded = () => {
      loadedCount++;
      if (loadedCount >= 6) {
        prepareFeatheredLimb();
        imgs.loaded = true;
      }
    };

    imgs.pad.onload = checkLoaded;
    imgs.pad.onerror = checkLoaded;
    imgs.pad.src = HERO_ANIM_PAD_SRC;

    imgs.rocket.onload = checkLoaded;
    imgs.rocket.onerror = checkLoaded;
    imgs.rocket.src = HERO_ANIM_ROCKET_SRC;

    imgs.limb.onload = checkLoaded;
    imgs.limb.onerror = checkLoaded;
    imgs.limb.src = HERO_ANIM_HERO_LIMB_SRC;

    imgs.sat.onload = checkLoaded;
    imgs.sat.onerror = checkLoaded;
    imgs.sat.src = HERO_ANIM_HERO_SAT_SRC;

    imgs.xray.onload = checkLoaded;
    imgs.xray.onerror = checkLoaded;
    imgs.xray.src = HERO_ANIM_HERO_XRAY_SRC;

    imgs.globe.onload = checkLoaded;
    imgs.globe.onerror = checkLoaded;
    imgs.globe.src = HERO_ANIM_CENTINELA_GLOBE_SRC;

    // Fast DOM updater for status indicator without React re-render overhead
    const setTelemetryText = (text: string, dotColor = '#39bdd4') => {
      if (stageTextRef.current && stageTextRef.current.textContent !== text) {
        stageTextRef.current.textContent = text;
      }
      if (dotRef.current) {
        dotRef.current.style.backgroundColor = dotColor;
        dotRef.current.style.boxShadow = `0 0 6px ${dotColor}`;
      }
    };

    // Render Background Blueprint Grid (Transparent Canvas)
    const renderBlueprintGrid = (targetCtx: CanvasRenderingContext2D, t: number) => {
      targetCtx.clearRect(0, 0, W, H);

      for (let i = 0; i < 48; i++) {
        const s = stars[i];
        const blink = Math.sin(t * 3.2 + s.phase);
        if (blink > -0.25) {
          pxRect(targetCtx, s.x, s.y, s.size, s.size, blink > 0.65 ? PAL.white : PAL.slate);
        }
      }
      if (Math.sin(t * 4.5) > -0.2) {
        pxRect(targetCtx, 196, 38, 2, 2, PAL.pureWhite);
        pxRect(targetCtx, 194, 38, 6, 1, PAL.cyanBright);
        pxRect(targetCtx, 196, 36, 1, 6, PAL.cyanBright);
      }
    };

    // Act 1: Reconnaissance Satellite & Holographic X-Ray Scan
    const renderAct1SatelliteScan = (targetCtx: CanvasRenderingContext2D, t: number) => {
      renderBlueprintGrid(targetCtx, t);

      // Background Blueprint Orbital Trajectory Arcs
      targetCtx.strokeStyle = 'rgba(57, 189, 212, 0.26)';
      targetCtx.lineWidth = 1;
      targetCtx.beginPath();
      targetCtx.arc(185, 205, 165, Math.PI * 0.92, Math.PI * 1.68);
      targetCtx.stroke();

      targetCtx.strokeStyle = 'rgba(57, 189, 212, 0.15)';
      targetCtx.beginPath();
      targetCtx.arc(165, 225, 138, Math.PI * 0.88, Math.PI * 1.74);
      targetCtx.stroke();

      // Data packets racing along orbital arc
      for (let p = 0; p < 3; p++) {
        const ang = Math.PI * (0.95 + (((t * 0.22 + p * 0.33) % 0.72)));
        const px = 185 + Math.cos(ang) * 165;
        const py = 205 + Math.sin(ang) * 165;
        pxRect(targetCtx, px - 1, py - 1, 2, 2, PAL.cyanBright);
      }

      // Lower-Left Curved Cyan Earth Limb (feathered into deep navy background)
      targetCtx.drawImage(limbFeathered ? featheredLimbCanvas : imgs.limb, 0, 0);

      for (let i = 0; i < 12; i++) {
        const ang = -0.68 + (i / 12) * 0.58 + Math.sin(t * 2 + i) * 0.02;
        const lx = Math.round(-31.8 + Math.cos(ang) * 207.2);
        const ly = Math.round(346.9 + Math.sin(ang) * 207.2);
        if (lx >= 0 && lx < W && ly >= 0 && ly < H && (i + Math.floor(t * 8)) % 3 === 0) {
          pxRect(targetCtx, lx, ly, 2, 1, PAL.pureWhite);
        }
      }

      // Standalone Pixel-Art Reconnaissance Satellite floating in Zero-G
      const satX = Math.round(11 + Math.sin(t * 1.35) * 3);
      const satY = Math.round(20 + Math.cos(t * 1.75) * 2.5);
      const satW = 233;
      const satH = 192;

      targetCtx.drawImage(imgs.sat, satX, satY);

      // Holographic X-Ray Scan Slice
      const scanPeriod = 3.2;
      const scanPhase = (t % scanPeriod) / scanPeriod;
      const bandH = 26;
      const sliceTop = Math.round(-bandH + scanPhase * (satH + bandH * 2));

      if (sliceTop + bandH > 0 && sliceTop < satH) {
        const sy = Math.max(0, sliceTop);
        const sh = Math.min(satH - sy, sliceTop + bandH - sy);
        if (sh > 0) {
          targetCtx.drawImage(imgs.xray, 0, sy, satW, sh, satX, satY + sy, satW, sh);

          const leadY = satY + sliceTop + bandH;
          if (leadY >= satY && leadY <= satY + satH) {
            pxRect(targetCtx, satX + 8, leadY, satW - 16, 1, 'rgba(125, 211, 252, 0.55)');
          }
        }
      }

      // Cold-Gas RCS Attitude Micro-Thruster Puffs
      const rcsCycle = t % 2.4;
      if (rcsCycle > 0.2 && rcsCycle < 0.55) {
        const ux = satX + 166;
        const uy = satY + 40;
        pxRect(targetCtx, ux, uy - 3, 2, 2, PAL.pureWhite);
        pxRect(targetCtx, ux + 2, uy - 6, 3, 2, PAL.cyanBright);
        pxRect(targetCtx, ux + 5, uy - 8, 2, 1, PAL.cyan);
      } else if (rcsCycle > 1.3 && rcsCycle < 1.65) {
        const lx = satX + 58;
        const ly = satY + 136;
        pxRect(targetCtx, lx - 3, ly + 2, 2, 2, PAL.pureWhite);
        pxRect(targetCtx, lx - 6, ly + 4, 3, 2, PAL.cyanBright);
      }

      // Engineering Callouts in Negative Space
      targetCtx.strokeStyle = 'rgba(57, 189, 212, 0.5)';
      targetCtx.beginPath();
      targetCtx.moveTo(satX + 162, satY + 46);
      targetCtx.lineTo(satX + 176, satY + 32);
      targetCtx.lineTo(satX + 218, satY + 32);
      targetCtx.stroke();
      pxRect(targetCtx, satX + 161, satY + 45, 2, 2, PAL.cyanBright);
      targetCtx.fillStyle = PAL.cyanBright;
      targetCtx.font = '6px monospace';
      targetCtx.fillText('BUS // LOCK', satX + 178, satY + 29);

      targetCtx.strokeStyle = 'rgba(57, 189, 212, 0.5)';
      targetCtx.beginPath();
      targetCtx.arc(226, 224, 6, 0, Math.PI * 2);
      targetCtx.stroke();
      pxRect(targetCtx, 224, 224, 5, 1, PAL.cyan);
      pxRect(targetCtx, 226, 222, 1, 5, PAL.cyan);
      targetCtx.fillStyle = 'rgba(125, 211, 252, 0.75)';
      targetCtx.fillText('σ = 0.012 KM', 168, 226);

      // Orbital structural inclination annotation in clean left negative space
      pxRect(targetCtx, 16, 118, 1, 6, 'rgba(57, 189, 212, 0.5)');
      targetCtx.fillStyle = 'rgba(125, 211, 252, 0.8)';
      targetCtx.font = '6px monospace';
      targetCtx.fillText('LEO // INC 51.6°', 21, 123);
    };

    // Helper to render primary reconnaissance satellite SAT-445
    const drawMainSatelliteCraft = (
      targetCtx: CanvasRenderingContext2D,
      satPos: { x: number; y: number; z: number },
      t: number,
      maneuverActive: boolean,
      isBackground: boolean
    ) => {
      const satScale = 0.22 + 0.045 * satPos.z;
      const sw = Math.round(233 * satScale);
      const sh = Math.round(192 * satScale);
      const sx = Math.round(satPos.x - sw / 2);
      const sy = Math.round(satPos.y - sh / 2);

      targetCtx.drawImage(imgs.sat, 0, 0, 233, 192, sx, sy, sw, sh);

      const bCol = maneuverActive ? PAL.amberBright : PAL.cyanBright;

      // Perfectly symmetrical outer targeting reticle bounding box with protective padding
      const pad = 4;
      const arm = 5;
      const bx0 = sx - pad;
      const by0 = sy - pad;
      const bx1 = sx + sw + pad - 1;
      const by1 = sy + sh + pad - 1;

      // Spacecraft telemetry label with contrast backing (drawn first so reticle corners are never occluded)
      const satLabel = maneuverActive ? 'ΔV MANEUVER // +0.04 KM/S' : 'SAT-445 // 90% CONFORMAL';
      targetCtx.font = '6px monospace';
      targetCtx.textBaseline = 'top';
      const labelW = targetCtx.measureText(satLabel).width;
      const labelX = Math.max(6, Math.min(W - 6 - labelW, Math.round(satPos.x - labelW / 2)));
      
      let labelY = by0 - 10;
      if (labelY < 7) {
        labelY = by1 + 5;
      }
      labelY = Math.max(6, Math.min(H - 12, labelY));

      // Dark aerospace contrast backing pill positioned cleanly outside reticle frame
      pxRect(targetCtx, labelX - 2, labelY - 1, Math.round(labelW + 4), 8, 'rgba(7, 13, 23, 0.78)');

      targetCtx.fillStyle = isBackground ? 'rgba(125, 211, 252, 0.75)' : bCol;
      targetCtx.fillText(satLabel, labelX, labelY);

      // Crisp corner targeting reticle brackets: ┌ ┐ └ ┘
      // Top-Left ┌
      pxRect(targetCtx, bx0, by0, arm, 1, bCol);
      pxRect(targetCtx, bx0, by0, 1, arm, bCol);
      // Top-Right ┐
      pxRect(targetCtx, bx1 - arm + 1, by0, arm, 1, bCol);
      pxRect(targetCtx, bx1, by0, 1, arm, bCol);
      // Bottom-Left └
      pxRect(targetCtx, bx0, by1, arm, 1, bCol);
      pxRect(targetCtx, bx0, by1 - arm + 1, 1, arm, bCol);
      // Bottom-Right ┘
      pxRect(targetCtx, bx1 - arm + 1, by1, arm, 1, bCol);
      pxRect(targetCtx, bx1, by1 - arm + 1, 1, arm, bCol);

      if (maneuverActive) {
        pxRect(targetCtx, Math.round(satPos.x - 2), Math.round(satPos.y - 2), 4, 4, PAL.amberBright);
        pxRect(targetCtx, Math.round(satPos.x - 1), Math.round(satPos.y - 1), 2, 2, PAL.pureWhite);

        // Symmetrical attitude thruster pulses on both sides of spacecraft bus
        const pulse = Math.sin(t * 18);
        if (pulse > 0.2) {
          pxRect(targetCtx, Math.round(sx + 2), Math.round(sy + sh / 2), 2, 1, PAL.amberBright);
          pxRect(targetCtx, Math.round(sx + sw - 4), Math.round(sy + sh / 2), 2, 1, PAL.amberBright);
        }
      }
    };

    // Helper to render secondary fleet satellite FLEET-02 (SSO orbit)
    const drawFleetSatellite02 = (
      targetCtx: CanvasRenderingContext2D,
      x: number,
      y: number,
      z: number,
      isBackground: boolean,
      suppressTag = false
    ) => {
      // Solar array wings (solar cell blue with cyan cell divisions)
      pxRect(targetCtx, x - 7, y - 1, 4, 2, isBackground ? '#1e3a5f' : '#2563eb');
      pxRect(targetCtx, x - 5, y - 1, 1, 2, isBackground ? '#38bdf8' : PAL.cyanBright);
      pxRect(targetCtx, x + 3, y - 1, 4, 2, isBackground ? '#1e3a5f' : '#2563eb');
      pxRect(targetCtx, x + 5, y - 1, 1, 2, isBackground ? '#38bdf8' : PAL.cyanBright);

      // Central avionics bus (dark slate frame with cyan/white core)
      pxRect(targetCtx, x - 2, y - 2, 4, 4, isBackground ? '#0f172a' : PAL.slateDark);
      pxRect(targetCtx, x - 1, y - 1, 2, 2, isBackground ? PAL.cyan : PAL.cyanBright);
      pxRect(targetCtx, x, y, 1, 1, PAL.pureWhite);

      // Callout tag when in near-field foreground and unsuppressed
      if (!isBackground && !suppressTag) {
        pxRect(targetCtx, x + 7, y - 2, 27, 6, 'rgba(7, 13, 23, 0.75)');
        targetCtx.fillStyle = 'rgba(125, 211, 252, 0.9)';
        targetCtx.font = '5px monospace';
        targetCtx.textBaseline = 'top';
        targetCtx.fillText('FLEET-02', x + 8, y - 1);
      }
    };

    // Act 3: Whole-Earth Orbital Surveillance & Conformal Prediction (with depth sorting)
    const renderAct3OrbitalGlobe = (targetCtx: CanvasRenderingContext2D, t: number) => {
      renderBlueprintGrid(targetCtx, t);

      const earthCX = 125;
      const earthCY = 128;
      const earthSize = 104;
      const earthRadius = earthSize / 2;

      // 3D Polar Sun-Synchronous Orbit (SSO) for secondary fleet satellite
      const ssoRadius = 72;
      const ssoPlaneAngle = 0.52; // Orbital plane longitude
      const ssoIncTilt = 0.16;   // Polar axis tilt (~9.2 degrees)
      const cosInc = Math.cos(ssoIncTilt);
      const sinInc = Math.sin(ssoIncTilt);
      const sinPlane = Math.sin(ssoPlaneAngle);
      const cosPlane = Math.cos(ssoPlaneAngle);

      const projectSSO = (ang: number) => {
        const u = ssoRadius * Math.sin(ang);
        const v = -ssoRadius * Math.cos(ang);
        const x3d = u * sinPlane;
        const y3d = v * cosInc - u * cosPlane * sinInc;
        const z3d = v * sinInc + u * cosPlane * cosInc;
        return {
          x: earthCX + x3d,
          y: earthCY + y3d,
          z: z3d,
        };
      };

      const ssoTheta = -t * 0.75 + 1.2;
      const ssoPos = projectSSO(ssoTheta);
      const ssoDistToEarth = Math.hypot(ssoPos.x - earthCX, ssoPos.y - earthCY);

      // Main prograde orbit for primary SAT-445 (calibrated to guarantee full viewport reticle clearance)
      const orbitA = 98;
      const orbitB = 54;
      const orbitTilt = -0.40;
      const cosT = Math.cos(orbitTilt);
      const sinT = Math.sin(orbitTilt);

      const satTheta = t * 0.9;
      const maneuverActive = Math.sin(t * 1.4) > 0.35;

      const projectOrbit = (rA: number, rB: number, ang: number) => {
        const rx = rA * Math.cos(ang);
        const ry = rB * Math.sin(ang);
        return {
          x: earthCX + rx * cosT - ry * sinT,
          y: earthCY + rx * sinT + ry * cosT,
          z: Math.sin(ang),
        };
      };

      const satPos = projectOrbit(orbitA, orbitB, satTheta);
      const satDistToEarth = Math.hypot(satPos.x - earthCX, satPos.y - earthCY);

      // ======================================================================
      // PASS 1: BACKGROUND (BEHIND EARTH, z < 0)
      // ======================================================================

      // Back half of SSO polar orbit (behind Earth)
      for (let i = 0; i < 120; i += 2) {
        const a = (i / 120) * Math.PI * 2;
        const pt = projectSSO(a);
        if (pt.z < 0) {
          pxRect(targetCtx, pt.x, pt.y, 1, 1, 'rgba(57, 189, 212, 0.18)');
        }
      }

      // Back half of main orbit
      for (let i = 0; i < 140; i++) {
        const ang = (i / 140) * Math.PI * 2;
        if (Math.sin(ang) >= 0) continue;
        const pt = projectOrbit(orbitA, orbitB, ang);
        if (i % 2 === 0) pxRect(targetCtx, pt.x, pt.y, 1, 1, 'rgba(57, 189, 212, 0.20)');
      }

      // FLEET-02 small satellite if on far side of Earth (z < 0)
      // Drawn before Earth so when passing behind the globe, Earth naturally occludes it
      if (ssoPos.z < 0) {
        if (ssoDistToEarth >= earthRadius + 6) {
          drawFleetSatellite02(targetCtx, Math.round(ssoPos.x), Math.round(ssoPos.y), ssoPos.z, true, false);
        } else {
          // Eclipsed behind Earth's globe
          drawFleetSatellite02(targetCtx, Math.round(ssoPos.x), Math.round(ssoPos.y), ssoPos.z, true, true);
        }
      }

      // Main SAT-445 satellite if on far side of Earth (z < 0)
      // Drawn before Earth: if behind Earth disk, Earth naturally covers it
      if (satPos.z < 0) {
        if (satDistToEarth >= earthRadius + 14) {
          drawMainSatelliteCraft(targetCtx, satPos, t, maneuverActive, true);
        } else {
          // Spacecraft is partially or fully eclipsed behind the planetary disk
          // Draw sprite only: Earth in Pass 2 occludes it naturally without ghost brackets
          const satScale = 0.22 + 0.045 * satPos.z;
          const sw = Math.round(233 * satScale);
          const sh = Math.round(192 * satScale);
          const sx = Math.round(satPos.x - sw / 2);
          const sy = Math.round(satPos.y - sh / 2);
          targetCtx.drawImage(imgs.sat, 0, 0, 233, 192, sx, sy, sw, sh);
        }
      }

      // ======================================================================
      // PASS 2: EARTH GLOBE & STRUCTURAL RETICLES
      // ======================================================================
      targetCtx.drawImage(
        imgs.globe,
        0,
        0,
        132,
        132,
        Math.round(earthCX - earthSize / 2),
        Math.round(earthCY - earthSize / 2),
        earthSize,
        earthSize
      );

      // Subsatellite point (SSP) targeting crosshairs at globe center
      pxRect(targetCtx, earthCX - 3, earthCY, 7, 1, 'rgba(57, 189, 212, 0.35)');
      pxRect(targetCtx, earthCX, earthCY - 3, 1, 7, 'rgba(57, 189, 212, 0.35)');

      // Equatorial and Polar reference reticle tick marks
      pxRect(targetCtx, earthCX - 54, earthCY, 3, 1, 'rgba(57, 189, 212, 0.4)');
      pxRect(targetCtx, earthCX + 51, earthCY, 3, 1, 'rgba(57, 189, 212, 0.4)');
      pxRect(targetCtx, earthCX, earthCY - 54, 1, 3, 'rgba(57, 189, 212, 0.4)');
      pxRect(targetCtx, earthCX, earthCY + 51, 1, 3, 'rgba(57, 189, 212, 0.4)');

      // ======================================================================
      // PASS 3: FOREGROUND (IN FRONT OF EARTH, z >= 0)
      // ======================================================================

      // Front half of SSO polar orbit (in front of Earth)
      for (let i = 0; i < 120; i += 2) {
        const a = (i / 120) * Math.PI * 2;
        const pt = projectSSO(a);
        if (pt.z >= 0) {
          pxRect(targetCtx, pt.x, pt.y, 1, 1, 'rgba(57, 189, 212, 0.38)');
        }
      }

      // FLEET-02 small satellite if on near side of Earth (z >= 0)
      if (ssoPos.z >= 0) {
        drawFleetSatellite02(targetCtx, Math.round(ssoPos.x), Math.round(ssoPos.y), ssoPos.z, false, false);
      }

      // Front half of main orbit + prediction cone & maneuver deviation
      for (let i = 0; i < 160; i++) {
        const ang = (i / 160) * Math.PI * 2;
        const pt = projectOrbit(orbitA, orbitB, ang);
        if (pt.z < 0) continue; // back half already drawn in Pass 1

        const aheadDiff = ((ang - satTheta) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
        const behindDiff = ((satTheta - ang) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);

        // Uncertainty cone spreading ahead of spacecraft
        if (aheadDiff > 0.05 && aheadDiff < 1.35) {
          const spread = 2 + (aheadDiff / 1.35) * 8;
          const ptOuter = projectOrbit(orbitA + spread, orbitB + spread * 0.6, ang);
          const ptInner = projectOrbit(orbitA - spread, orbitB - spread * 0.6, ang);
          pxRect(targetCtx, ptOuter.x, ptOuter.y, 1, 1, 'rgba(57, 189, 212, 0.45)');
          pxRect(targetCtx, ptInner.x, ptInner.y, 1, 1, 'rgba(57, 189, 212, 0.45)');

          // Conformal maneuver deviation envelope (symmetrical golden bounds on both sides)
          if (maneuverActive && i % 2 === 0) {
            const dev = aheadDiff * 7.5;
            const ptManOuter = projectOrbit(orbitA + dev, orbitB + dev * 0.5, ang);
            const ptManInner = projectOrbit(orbitA - dev, orbitB - dev * 0.5, ang);
            pxRect(targetCtx, ptManOuter.x, ptManOuter.y, 2, 1, PAL.amberBright);
            pxRect(targetCtx, ptManInner.x, ptManInner.y, 2, 1, PAL.amberBright);
          }
        }

        // Ephemeris telemetry trail behind spacecraft
        if (behindDiff > 0 && behindDiff < 1.1) {
          if (maneuverActive && behindDiff < 0.45) {
            // Active thruster exhaust sparkle particles behind satellite during maneuver burn
            pxRect(targetCtx, pt.x, pt.y, 2, 2, PAL.amberBright);
            if (i % 2 === 0) {
              pxRect(targetCtx, pt.x + (i % 3 - 1), pt.y + (i % 2), 1, 1, PAL.sparkGold);
            }
          } else {
            pxRect(
              targetCtx,
              pt.x,
              pt.y,
              behindDiff < 0.35 ? 2 : 1,
              behindDiff < 0.35 ? 2 : 1,
              PAL.cyanBright
            );
          }
        } else if (i % 2 === 0) {
          pxRect(targetCtx, pt.x, pt.y, 1, 1, PAL.cyan);
        }
      }

      // Main SAT-445 satellite if on near side of Earth (z >= 0)
      if (satPos.z >= 0) {
        // Scanning telemetry beam shining down to Earth surface
        const dxE = earthCX - satPos.x;
        const dyE = earthCY - satPos.y;
        const distE = Math.max(1, Math.hypot(dxE, dyE));
        for (let step = 12; step < distE - earthSize * 0.42; step += 5) {
          if ((step + Math.floor(t * 30)) % 10 < 5) {
            const bx = satPos.x + (dxE / distE) * step;
            const by = satPos.y + (dyE / distE) * step;
            pxRect(targetCtx, bx, by, 1, 1, PAL.cyanBright);
          }
        }

        drawMainSatelliteCraft(targetCtx, satPos, t, maneuverActive, false);
      }
    };

    // Datamosh P-Frame Macroblock Transition Engine
    const renderDatamoshTransition = (
      outCtx: CanvasRenderingContext2D,
      fromCanvas: HTMLCanvasElement,
      toCanvas: HTMLCanvasElement,
      moshProg: number,
      t: number
    ) => {
      outCtx.clearRect(0, 0, W, H);
      outCtx.drawImage(fromCanvas, 0, 0);
      const intensity = Math.sin(moshProg * Math.PI);

      for (let i = 0; i < moshBlocks.length; i++) {
        const blk = moshBlocks[i];
        const showIncoming = moshProg > blk.threshold;
        const srcCanvas = showIncoming ? toCanvas : fromCanvas;

        const shiftX = Math.round(blk.vx * intensity * (showIncoming ? 1 - moshProg : moshProg));
        const shiftY = Math.round(blk.vy * intensity * 0.7);

        const sx = Math.max(0, Math.min(W - blk.bw, blk.bx));
        const sy = Math.max(0, Math.min(H - blk.bh, blk.by));
        const dx = sx + shiftX;
        const dy = sy + shiftY;

        outCtx.drawImage(srcCanvas, sx, sy, blk.bw, blk.bh, dx, dy, blk.bw, blk.bh);

        if (intensity > 0.35 && (i + Math.floor(t * 25)) % 5 === 0) {
          pxRect(outCtx, dx, dy, blk.bw, 1, i % 2 === 0 ? PAL.cyanBright : PAL.amberBright);
          if (i % 3 === 0) {
            outCtx.fillStyle = PAL.cyanBright;
            outCtx.font = '7px monospace';
            outCtx.fillText(
              blk.asciiChar + '0x' + (i % 16).toString(16).toUpperCase(),
              dx + 2,
              dy + 7
            );
          }
        }
      }

      for (let s = 0; s < 6; s++) {
        const sliceY = 18 + Math.floor((s * 37 + t * 180) % (H - 36));
        const sliceH = 3 + (s % 3) * 3;
        const tearX = Math.round(Math.sin(t * 40 + s) * 18 * intensity);
        outCtx.drawImage(
          moshProg > 0.5 ? toCanvas : fromCanvas,
          0,
          sliceY,
          W,
          sliceH,
          tearX,
          sliceY,
          W,
          sliceH
        );
      }
    };

    // Mode B: Full Launch & Staging Progression
    const renderLaunchMode = (time: number) => {
      ctx.clearRect(0, 0, W, H);
      const padScrollProg = easeInQuad(T_LIFTOFF + 0.35, 6.0, time);
      const padY = Math.round(padScrollProg * 290);
      const centerShift = smoothstep(T_LIFTOFF + 0.3, 5.8, time);
      const shakeX =
        time >= T_IGNITE && time < T_S1_MECO && Math.floor(time * 50) % 2 === 0 ? 1 : 0;
      const vehX = Math.round(130 - centerShift * 12) + shakeX;
      const initialRise = easeInQuad(T_LIFTOFF, 3.8, time) * 18;
      const spaceSettle = smoothstep(3.4, 6.0, time) * 43;
      const vehY = Math.round(31 - initialRise + spaceSettle);

      for (let i = 0; i < 45; i++) {
        const s = stars[i];
        const sy = Math.floor(((s.y + (padY + time * 30) * s.speed) % H + H) % H);
        pxRect(ctx, s.x, sy, s.size, s.size, PAL.periwinkle);
      }

      if (padY < H) ctx.drawImage(imgs.pad, 0, padY);

      const dtS1 = Math.max(0, time - T_S1_SEP);
      const s1X = Math.round(vehX - 10 * dtS1);
      const s1Y = Math.round(vehY + 68 + 18 * dtS1 + 42 * dtS1 * dtS1);
      if (s1Y < H + 20) {
        if (time < T_S1_MECO) {
          pxRect(ctx, s1X + 4, s1Y + 38, 6, 16, PAL.sparkOrange);
          pxRect(ctx, s1X + 5, s1Y + 38, 4, 10, PAL.pureWhite);
        }
        ctx.drawImage(imgs.rocket, 0, 68, 14, 38, s1X, s1Y, 14, 38);
      }

      const dtS2 = Math.max(0, time - T_S2_SEP);
      const s2X = Math.round(vehX + 11 * dtS2);
      const s2Y = Math.round(vehY + 42 + 16 * dtS2 + 40 * dtS2 * dtS2);
      if (s2Y < H + 20) {
        if (time >= T_S2_IGNITE && time < T_S2_SECO) {
          pxRect(ctx, s2X + 4, s2Y + 26, 6, 14, PAL.sparkOrange);
          pxRect(ctx, s2X + 5, s2Y + 26, 4, 9, PAL.pureWhite);
        }
        ctx.drawImage(imgs.rocket, 0, 42, 14, 26, s2X, s2Y, 14, 26);
      }

      const dtS3 = Math.max(0, time - T_S3_SEP);
      const s3X = Math.round(vehX - 14 * dtS3);
      const s3Y = Math.round(vehY + 28 + 16 * dtS3 + 38 * dtS3 * dtS3);
      if (s3Y < H + 20) {
        if (time >= T_S3_IGNITE && time < T_FAIR_SEP + 0.15) {
          pxRect(ctx, s3X + 5, s3Y + 14, 4, 12, PAL.sparkGold);
        }
        ctx.drawImage(imgs.rocket, 0, 28, 14, 14, s3X, s3Y, 14, 14);
      }

      if (time >= T_FAIR_SEP && time < T_S3_SEP) {
        pxRect(ctx, vehX + 3, vehY + 13, 8, 15, PAL.periwinkle);
      } else if (time >= T_S3_SEP) {
        const orbitShiftProg = smoothstep(T_ORBIT_SHIFT, T_ORBIT_LOCK, time);
        if (orbitShiftProg > 0.05) {
          renderAct3OrbitalGlobe(ctx, time);
        } else {
          const zoom = easeOutCubic(T_S3_SEP, T_S3_SEP + 1.2, time);
          const sw = Math.round(233 * (0.12 + 0.72 * zoom));
          const sh = Math.round(192 * (0.12 + 0.72 * zoom));
          ctx.drawImage(
            imgs.sat,
            0,
            0,
            233,
            192,
            Math.round(125 - sw / 2),
            Math.round(115 - sh / 2),
            sw,
            sh
          );
        }
      }

      const dtFair = Math.max(0, time - T_FAIR_SEP);
      const fairSplitX = Math.round(22 * dtFair + 16 * dtFair * dtFair);
      const fairY = vehY + 11 + Math.round(8 * dtFair + 22 * dtFair * dtFair);
      if (fairY < H + 20 && vehX - fairSplitX > -25) {
        ctx.drawImage(imgs.rocket, 0, 11, 7, 17, vehX - fairSplitX, fairY, 7, 17);
        ctx.drawImage(imgs.rocket, 7, 11, 7, 17, vehX + 7 + fairSplitX, fairY, 7, 17);
      }

      const dtLes = Math.max(0, time - T_LES_SEP);
      const lesX = Math.round(vehX - 22 * dtLes - 18 * dtLes * dtLes);
      const lesY = Math.round(vehY - 45 * dtLes - 55 * dtLes * dtLes);
      if (lesY > -20) {
        ctx.drawImage(imgs.rocket, 0, 0, 14, 11, lesX, lesY, 14, 11);
      }
    };

    // Main animation loop
    const render = (ts: number) => {
      if (!isVisibleRef.current) {
        lastTsRef.current = null;
        animFrameIdRef.current = requestAnimationFrame(render);
        return;
      }

      if (!lastTsRef.current) lastTsRef.current = ts;
      const dt = Math.min((ts - lastTsRef.current) / 1000, 0.05);
      lastTsRef.current = ts;

      if (isPlayingMotion) {
        simTimeRef.current += dt;
      }

      const time = simTimeRef.current;

      if (!imgs.loaded) {
        ctx.clearRect(0, 0, W, H);
        animFrameIdRef.current = requestAnimationFrame(render);
        return;
      }

      ctx.clearRect(0, 0, W, H);

      // Update real-time simulated telemetry coordinates
      const lat = (28.6 + Math.sin(time * 0.45) * 14.2).toFixed(1);
      const lon = (77.2 + (time * 2.8) % 180).toFixed(1);
      const alt = Math.round(532 + Math.cos(time * 0.7) * 6);
      if (hudLatRef.current) hudLatRef.current.textContent = `${lat}°`;
      if (hudLonRef.current) hudLonRef.current.textContent = `${lon}°`;
      if (hudAltRef.current) hudAltRef.current.textContent = `${alt} KM`;

      // Mode A (Centinela Autonomous Sequence)
      const cycleT = time % 15.2;

      if (cycleT < 4.8) {
        setTelemetryText('SATELLITE', '#39bdd4');
        renderAct1SatelliteScan(ctx, time);
      } else if (cycleT < 6.2) {
        setTelemetryText('CCSDS CROSSLINK // EPHEMERIS SYNC', '#f59e0b');
        const moshP = (cycleT - 4.8) / 1.4;
        if (bufARef.current && bufBRef.current) {
          renderAct1SatelliteScan(ctxA, time);
          renderAct3OrbitalGlobe(ctxB, time);
          renderDatamoshTransition(ctx, bufARef.current, bufBRef.current, moshP, time);
        }
      } else if (cycleT < 13.8) {
        const maneuverNow = Math.sin(time * 1.4) > 0.35;
        setTelemetryText(
          maneuverNow ? 'ΔV MANEUVER RESIDUAL DETECTED' : 'LEO / GEO CONFORMAL ORBITAL TRACKING',
          maneuverNow ? '#f59e0b' : '#39bdd4'
        );
        renderAct3OrbitalGlobe(ctx, time);
      } else {
        setTelemetryText('CARRIER REACQUISITION // SYNC', '#7dd3fc');
        const moshBackP = (cycleT - 13.8) / 1.4;
        if (bufARef.current && bufBRef.current) {
          renderAct3OrbitalGlobe(ctxA, time);
          renderAct1SatelliteScan(ctxB, time);
          renderDatamoshTransition(ctx, bufARef.current, bufBRef.current, moshBackP, time);
        }
      }

      animFrameIdRef.current = requestAnimationFrame(render);
    };

    animFrameIdRef.current = requestAnimationFrame(render);

    // Pause when component is scrolled out of viewport
    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined' && containerRef.current) {
      observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            isVisibleRef.current = entry.isIntersecting;
          }
        },
        { threshold: 0.1 }
      );
      observer.observe(containerRef.current);
    }

    // Pause when browser tab is hidden
    const onVisibilityChange = () => {
      isVisibleRef.current = document.visibilityState === 'visible';
      if (!isVisibleRef.current) {
        lastTsRef.current = null;
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      if (animFrameIdRef.current) {
        cancelAnimationFrame(animFrameIdRef.current);
      }
      if (observer) {
        observer.disconnect();
      }
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [isPlayingMotion]);

  return (
    <div
      ref={containerRef}
      className={`sat-hero-anim ${className}`}
      role="region"
      aria-label="Sputnik Centinela satellite reconnaissance, telemetry crosslink transfer, and orbital tracking simulation"
    >
      <canvas
        ref={canvasRef}
        className="sat-hero-anim__canvas"
        width={W}
        height={H}
        aria-label="Sputnik Centinela satellite reconnaissance, telemetry crosslink transfer, and orbital tracking simulation"
      />

      {/* Top-Left Live Status Pill */}
      <div className="sat-hero-anim__pill" aria-live="polite">
        <span ref={dotRef} className="sat-hero-anim__dot" aria-hidden="true" />
        <span ref={stageTextRef} className="sat-hero-anim__stage-text">
          SATELLITE
        </span>
      </div>

      {/* Top-Right Real-time Coordinates HUD */}
      <div className="sat-hero-anim__coords" aria-hidden="true">
        <div className="sat-hero-anim__coord-row">
          <span>LAT</span>
          <span ref={hudLatRef} className="sat-hero-anim__coord-val">28.6°</span>
        </div>
        <div className="sat-hero-anim__coord-row">
          <span>LON</span>
          <span ref={hudLonRef} className="sat-hero-anim__coord-val">77.2°</span>
        </div>
        <div className="sat-hero-anim__coord-row">
          <span>ALT</span>
          <span ref={hudAltRef} className="sat-hero-anim__coord-val">532 KM</span>
        </div>
        <div className="sat-hero-anim__coord-reticle">
          <span>+ 01</span>
        </div>
      </div>

      {/* Accessible Reduced Motion Play Toggle */}
      {isReducedMotion && (
        <button
          type="button"
          className="sat-hero-anim__motion-toggle"
          onClick={() => setIsPlayingMotion((prev) => !prev)}
          aria-label={isPlayingMotion ? 'Pause simulation animation' : 'Play simulation animation'}
        >
          {isPlayingMotion ? '⏸ Pause Simulation' : '▶ Play Simulation'}
        </button>
      )}
    </div>
  );
};
