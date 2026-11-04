import React, { useEffect, useRef, useState, useCallback } from 'react';
import './CustomSatelliteCommissioningBlueprint.css';

export interface CustomSatelliteBlueprintProps {
  initialAltitudeKm?: number;
  initialInclinationDeg?: number;
  onParametersChange?: (params: { altitudeKm: number; inclinationDeg: number; periodMin: number }) => void;
}

// Logical Canvas Dimensions
const FW = 400;
const FH = 290;

// Earth Constants for Keplerian Two-Body Circular Orbit
const R_EARTH_KM = 6378.137;
const MU_EARTH = 398600.4418; // km^3 / s^2

const calculatePeriodMin = (altKm: number): string => {
  const a = R_EARTH_KM + altKm;
  const periodSec = 2 * Math.PI * Math.sqrt(Math.pow(a, 3) / MU_EARTH);
  return (periodSec / 60).toFixed(1);
};

export const CustomSatelliteCommissioningBlueprint: React.FC<CustomSatelliteBlueprintProps> = ({
  initialAltitudeKm = 680,
  initialInclinationDeg = 94.0,
  onParametersChange,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Synchronized parameter states
  const [altKm, setAltKm] = useState<number>(initialAltitudeKm);
  const [incDeg, setIncDeg] = useState<string>(initialInclinationDeg.toFixed(1));
  const [periodMin, setPeriodMin] = useState<string>(calculatePeriodMin(initialAltitudeKm));
  const [isTuning, setIsTuning] = useState<boolean>(false);

  // Animation & Rendering State Ref
  const animStateRef = useRef({
    simTime: 1.5,
    lastTime: 0,
    curAltNorm: (initialAltitudeKm - 450) / 320,
    targetAltNorm: (initialAltitudeKm - 450) / 320,
    curTilt: (97.6 - initialInclinationDeg) / 32 - 0.5,
    targetTilt: (97.6 - initialInclinationDeg) / 32 - 0.5,
    customTiltTarget: (97.6 - initialInclinationDeg) / 32 - 0.5,
    customAltNormTarget: (initialAltitudeKm - 450) / 320,
    userHoverActive: false,
    globeLoaded: false,
    globeImg: null as HTMLImageElement | null,
    isVisible: true,
  });

  // Load Archival Globe Image Asset
  useEffect(() => {
    const globe = new Image();
    globe.crossOrigin = 'anonymous';
    globe.src = `${import.meta.env.BASE_URL}assets/archival_globe.png`;
    globe.onload = () => {
      animStateRef.current.globeLoaded = true;
      animStateRef.current.globeImg = globe;
    };
    globe.onerror = () => {
      console.warn('Archival globe image failed to load, falling back to vector rendering');
      animStateRef.current.globeLoaded = false;
    };
  }, []);

  // IntersectionObserver to pause rendering when offscreen
  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        animStateRef.current.isVisible = entry.isIntersecting;
      },
      { threshold: 0.1 }
    );

    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  // Draw Ground Station Dish
  const drawMiniGroundDish = (ctx: CanvasRenderingContext2D, dx: number, dy: number, angle: number) => {
    ctx.save();
    ctx.translate(dx, dy);

    // Mast Base & Pivot Structure
    ctx.fillStyle = '#16283a';
    ctx.beginPath();
    ctx.moveTo(-10, 8);
    ctx.lineTo(10, 8);
    ctx.lineTo(4, 0);
    ctx.lineTo(-4, 0);
    ctx.closePath();
    ctx.fill();

    ctx.fillRect(-2, -5, 4, 6);

    // Dish Parabola
    ctx.rotate(angle);
    ctx.strokeStyle = '#16283a';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, -5, 12, Math.PI * 0.78, Math.PI * 0.22, true);
    ctx.stroke();

    // Dish Feed Horn & Support Struts
    ctx.strokeStyle = '#148ea6';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-6, -9);
    ctx.lineTo(0, -17);
    ctx.lineTo(6, -9);
    ctx.stroke();

    ctx.fillStyle = '#148ea6';
    ctx.fillRect(-2, -18, 4, 3);

    ctx.restore();
  };

  // Draw Orbiting Custom Satellite Sprite
  const drawOrbitingCustomSat = (ctx: CanvasRenderingContext2D, sx: number, sy: number, angle: number) => {
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(angle + Math.PI / 2);

    // Left Solar Wing
    ctx.fillStyle = '#148ea6';
    ctx.fillRect(-13, -3, 8, 6);
    ctx.strokeStyle = '#16283a';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(-13, -3, 8, 6);

    // Right Solar Wing
    ctx.fillRect(5, -3, 8, 6);
    ctx.strokeRect(5, -3, 8, 6);

    // Solar Wing Cell Lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(-9, -3);
    ctx.lineTo(-9, 3);
    ctx.moveTo(9, -3);
    ctx.lineTo(9, 3);
    ctx.stroke();

    // Central Spacecraft Bus Core
    ctx.fillStyle = '#faf8f3';
    ctx.fillRect(-4, -4, 8, 8);
    ctx.strokeStyle = '#16283a';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(-4, -4, 8, 8);

    // Optical Lens / Core Center
    ctx.fillStyle = '#b4532a';
    ctx.beginPath();
    ctx.arc(0, 0, 1.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  };

  // Main Blueprint Render Function
  const renderFrame = useCallback(
    (ctx: CanvasRenderingContext2D, t: number) => {
      const state = animStateRef.current;
      const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      // Smooth Easing toward Target Parameters
      const easeSpeed = prefersReducedMotion ? 1.0 : 0.08;

      if (state.userHoverActive) {
        state.targetAltNorm = state.customAltNormTarget;
        state.targetTilt = state.customTiltTarget;
      } else if (!prefersReducedMotion) {
        state.targetAltNorm = 0.52 + Math.sin(t * 0.8) * 0.22;
        state.targetTilt = Math.sin(t * 0.6) * 0.28;
      }

      state.curAltNorm += (state.targetAltNorm - state.curAltNorm) * easeSpeed;
      state.curTilt += (state.targetTilt - state.curTilt) * easeSpeed;

      const currentAltKm = Math.round(450 + state.curAltNorm * 320);
      const currentIncDeg = (97.6 - (state.curTilt + 0.5) * 32).toFixed(1);
      const currentPeriodMin = calculatePeriodMin(currentAltKm);

      // Clear Canvas to warm archival paper tone
      ctx.fillStyle = '#f0eade';
      ctx.fillRect(0, 0, FW, FH);

      // Blueprint 20px Grid
      ctx.strokeStyle = 'rgba(30, 63, 90, 0.055)';
      ctx.lineWidth = 1;
      for (let x = 20; x < FW; x += 20) {
        ctx.beginPath();
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, FH);
        ctx.stroke();
      }
      for (let y = 20; y < FH; y += 20) {
        ctx.beginPath();
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(FW, y + 0.5);
        ctx.stroke();
      }

      // Dark Archival Top Header Bar
      ctx.fillStyle = '#16283a';
      ctx.fillRect(0, 0, FW, 22);
      ctx.fillStyle = '#2cb5d4';
      ctx.fillRect(10, 8, 5, 5);
      ctx.font = '600 7.5px "JetBrains Mono", monospace';
      ctx.fillStyle = '#f0eade';
      ctx.textAlign = 'left';
      ctx.fillText('CUSTOM SPACECRAFT COMMISSIONING // LOCAL PREVIEW', 21, 14);
      ctx.fillStyle = '#2cb5d4';
      ctx.textAlign = 'right';
      ctx.fillText(state.userHoverActive ? '● INTERACTIVE TUNE' : '● SIMULATED ORBIT', FW - 10, 14);

      // Vertical Blueprint Divider between Left & Right zones
      ctx.strokeStyle = 'rgba(22, 40, 58, 0.16)';
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(176.5, 26);
      ctx.lineTo(176.5, FH - 38);
      ctx.stroke();
      ctx.setLineDash([]);

      // ========================================================================
      // LEFT ZONE (x = 10..170): CUSTOM SPACECRAFT CAD SCHEMATIC & SPECS
      // ========================================================================
      ctx.font = '600 7.5px "JetBrains Mono", monospace';
      ctx.fillStyle = '#16283a';
      ctx.textAlign = 'left';
      ctx.fillText('01. CUSTOM BUS BLUEPRINT', 12, 36);

      // Blueprint CAD Box for Custom Satellite
      const bx = 12,
        by = 42,
        bw = 154,
        bh = 96;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = 'rgba(22, 40, 58, 0.22)';
      ctx.lineWidth = 1;
      ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);

      // Breathing Exploded View Motion
      const explodeGap = prefersReducedMotion ? 2.5 : 2.5 + Math.sin(t * 1.8) * 2.0;
      const scx = bx + 77,
        scy = by + 48;

      // Dimension Span Line
      ctx.strokeStyle = 'rgba(22, 40, 58, 0.4)';
      ctx.beginPath();
      ctx.moveTo(scx - 58, by + 13);
      ctx.lineTo(scx + 58, by + 13);
      ctx.moveTo(scx - 58, by + 10);
      ctx.lineTo(scx - 58, by + 16);
      ctx.moveTo(scx + 58, by + 10);
      ctx.lineTo(scx + 58, by + 16);
      ctx.stroke();

      ctx.font = '500 6.5px "JetBrains Mono", monospace';
      ctx.fillStyle = '#5c6b7a';
      ctx.textAlign = 'center';
      ctx.fillText('CUSTOM SPAN: 3.40m', scx, by + 10);

      // Solar Array Wings
      const wingW = 38,
        wingH = 22;
      const leftWingX = Math.round(scx - 16 - explodeGap - wingW);
      const rightWingX = Math.round(scx + 16 + explodeGap);
      const wingY = Math.round(scy - wingH / 2);

      [leftWingX, rightWingX].forEach((wx) => {
        ctx.fillStyle = 'rgba(20, 142, 166, 0.16)';
        ctx.fillRect(wx, wingY, wingW, wingH);
        ctx.strokeStyle = '#148ea6';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(wx + 0.5, wingY + 0.5, wingW - 1, wingH - 1);

        // Cell string grid lines
        ctx.strokeStyle = 'rgba(20, 142, 166, 0.45)';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(wx + 13, wingY);
        ctx.lineTo(wx + 13, wingY + wingH);
        ctx.moveTo(wx + 26, wingY);
        ctx.lineTo(wx + 26, wingY + wingH);
        ctx.moveTo(wx, wingY + 11);
        ctx.lineTo(wx + wingW, wingY + 11);
        ctx.stroke();
      });

      // Exploded Yoke Struts
      ctx.strokeStyle = '#16283a';
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 2]);
      ctx.beginPath();
      ctx.moveTo(leftWingX + wingW, scy);
      ctx.lineTo(scx - 16, scy);
      ctx.moveTo(scx + 16, scy);
      ctx.lineTo(rightWingX, scy);
      ctx.stroke();
      ctx.setLineDash([]);

      // Central Spacecraft Bus (12U / ESPA Modular Core)
      ctx.fillStyle = '#faf8f3';
      ctx.fillRect(scx - 16, scy - 15, 32, 30);
      ctx.strokeStyle = '#16283a';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(scx - 15.5, scy - 14.5, 31, 29);

      // Internal Payload Optics / Avionics Core inside Bus
      ctx.fillStyle = 'rgba(180, 83, 42, 0.16)';
      ctx.fillRect(scx - 11, scy - 10, 22, 20);
      ctx.strokeStyle = '#b4532a';
      ctx.lineWidth = 1;
      ctx.strokeRect(scx - 10.5, scy - 9.5, 21, 19);
      ctx.beginPath();
      ctx.arc(scx, scy, 5, 0, Math.PI * 2);
      ctx.stroke();

      // Nadir Payload Sensor & Aft Thruster Module
      ctx.fillStyle = '#16283a';
      ctx.fillRect(scx - 5, scy + 15, 10, 4);
      // Thruster Plume Cone
      ctx.fillStyle = 'rgba(20, 142, 166, 0.22)';
      ctx.beginPath();
      ctx.moveTo(scx - 4, scy + 19);
      ctx.lineTo(scx - 9, scy + 32);
      ctx.lineTo(scx + 9, scy + 32);
      ctx.lineTo(scx + 4, scy + 19);
      ctx.closePath();
      ctx.fill();

      // Labels inside CAD Box
      ctx.font = '600 6.5px "JetBrains Mono", monospace';
      ctx.fillStyle = '#b4532a';
      ctx.textAlign = 'left';
      ctx.fillText('PAYLOAD BAY', bx + 5, by + bh - 6);
      ctx.fillStyle = '#148ea6';
      ctx.textAlign = 'right';
      ctx.fillText('ΔV THRUSTER', bx + bw - 5, by + bh - 6);

      // 02. Parameters section
      const py = 152;
      ctx.font = '600 7.5px "JetBrains Mono", monospace';
      ctx.fillStyle = '#16283a';
      ctx.textAlign = 'left';
      ctx.fillText('02. ORBIT DESIGN PARAMETERS', 12, py);

      const altNorm = Math.max(0.06, Math.min(0.98, state.curAltNorm));
      const incNorm = Math.max(0.06, Math.min(0.98, (parseFloat(currentIncDeg) - 50) / 48));
      const periodNorm = Math.max(0.06, Math.min(0.98, (parseFloat(currentPeriodMin) - 93.0) / 7.2));

      const paramRows = [
        { label: 'ALTITUDE (a_0)', val: `${currentAltKm} KM`, norm: altNorm, color: '#148ea6' },
        { label: 'INCLINATION', val: `${currentIncDeg}°`, norm: incNorm, color: '#16283a' },
        { label: 'ORBIT PERIOD', val: `${currentPeriodMin}M`, norm: periodNorm, color: '#b4532a' },
      ];

      paramRows.forEach((pr, idx) => {
        const ry = py + 14 + idx * 26;
        ctx.font = '600 7px "JetBrains Mono", monospace';
        ctx.fillStyle = '#5c6b7a';
        ctx.textAlign = 'left';
        ctx.fillText(pr.label, 12, ry);
        ctx.fillStyle = pr.color;
        ctx.textAlign = 'right';
        ctx.fillText(pr.val, 166, ry);

        // Bar track
        ctx.fillStyle = 'rgba(22, 40, 58, 0.1)';
        ctx.fillRect(12, ry + 4, 154, 6);
        // Active bar fill
        const fillW = Math.round(154 * pr.norm);
        ctx.fillStyle = pr.color;
        ctx.fillRect(12, ry + 4, fillW, 6);
        // Vernier caliper thumb tick
        ctx.fillStyle = '#16283a';
        ctx.fillRect(12 + fillW - 1, ry + 2, 2, 10);
      });

      // Bridge Arrow
      ctx.fillStyle = '#148ea6';
      ctx.beginPath();
      ctx.moveTo(172, 130);
      ctx.lineTo(182, 130);
      ctx.lineTo(179, 127);
      ctx.moveTo(182, 130);
      ctx.lineTo(179, 133);
      ctx.strokeStyle = '#148ea6';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // ========================================================================
      // RIGHT ZONE (x = 188..390): LIVE ORBIT & TELEMETRY LOCK
      // ========================================================================
      ctx.font = '600 7.5px "JetBrains Mono", monospace';
      ctx.fillStyle = '#16283a';
      ctx.textAlign = 'left';
      ctx.fillText('03. ORBIT GEOMETRY & GROUND LINK', 188, 36);

      const gx = 286,
        gy = 128,
        gRadius = 46;
      const orbitRx = Math.round(78 + state.curAltNorm * 22);
      const orbitRy = Math.round(28 + state.curAltNorm * 10);

      // Satellite position along user-defined orbit
      const satAngle = prefersReducedMotion ? 1.5 : t * 0.75;
      const ct = Math.cos(state.curTilt),
        st = Math.sin(state.curTilt);
      const lx3 = orbitRx * Math.cos(satAngle);
      const ly3 = orbitRy * Math.sin(satAngle);
      const sx = gx + (lx3 * ct - ly3 * st);
      const sy = gy + (lx3 * st + ly3 * ct);
      const depthZ = Math.sin(satAngle);
      const distFromEarthCenter = Math.hypot(sx - gx, sy - gy);
      const occluded = depthZ < 0 && distFromEarthCenter < gRadius - 1;

      // Ground-Station Dish at (356, 222)
      const dishX = 356,
        dishY = 222;
      const aimAngle = Math.atan2(sy - dishY, sx - dishX) + Math.PI / 2;

      // PASS 1: Back Half of Orbit & Rear Satellite / Link (Behind Earth)
      ctx.save();
      ctx.translate(gx, gy);
      ctx.rotate(state.curTilt);
      // Illustrative Uncertainty Corridor (Back Half)
      ctx.strokeStyle = 'rgba(20, 142, 166, 0.14)';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.ellipse(0, 0, orbitRx, orbitRy, 0, Math.PI, Math.PI * 2);
      ctx.stroke();
      // Nominal Track (Back Half)
      ctx.strokeStyle = 'rgba(22, 40, 58, 0.28)';
      ctx.lineWidth = 1.1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.ellipse(0, 0, orbitRx, orbitRy, 0, Math.PI, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // If satellite is BEHIND Earth (depthZ < 0), draw telemetry line, satellite and tag BEHIND Earth
      if (depthZ < 0) {
        ctx.save();
        ctx.strokeStyle = 'rgba(20, 142, 166, 0.45)';
        ctx.lineWidth = 1.1;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(dishX, dishY - 6);
        ctx.lineTo(sx, sy);
        ctx.stroke();
        ctx.restore();

        drawOrbitingCustomSat(ctx, sx, sy, satAngle);

        const tagText = 'DESIGN-PREVIEW-01';
        ctx.font = '600 6.5px "JetBrains Mono", monospace';
        const textWidth = ctx.measureText(tagText).width;
        const tagW = Math.ceil(textWidth) + 8;
        const tagH = 12;
        const tagX = Math.min(FW - tagW - 6, Math.max(186, Math.round(sx + 10)));
        const tagY = Math.max(48, Math.min(210, Math.round(sy - 6)));
        ctx.fillStyle = '#16283a';
        ctx.fillRect(tagX, tagY - 8, tagW, tagH);
        ctx.fillStyle = '#f0eade';
        ctx.textAlign = 'left';
        ctx.fillText(tagText, tagX + 4, tagY);
      }

      // PASS 2: Stippled Archival Earth Globe (Occlusion plane)
      ctx.save();
      ctx.beginPath();
      ctx.arc(gx, gy, gRadius, 0, Math.PI * 2);
      ctx.clip();
      if (state.globeLoaded && state.globeImg) {
        ctx.drawImage(state.globeImg, gx - gRadius, gy - gRadius, gRadius * 2, gRadius * 2);
      } else {
        // Fallback globe
        ctx.fillStyle = '#16283a';
        ctx.fill();
        ctx.strokeStyle = '#2cb5d4';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      ctx.restore();

      ctx.strokeStyle = '#16283a';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(gx, gy, gRadius, 0, Math.PI * 2);
      ctx.stroke();

      // PASS 3: Front Half of Orbit (In front of Earth)
      ctx.save();
      ctx.translate(gx, gy);
      ctx.rotate(state.curTilt);
      // Illustrative Uncertainty Corridor (Front Half)
      ctx.strokeStyle = 'rgba(20, 142, 166, 0.22)';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.ellipse(0, 0, orbitRx, orbitRy, 0, 0, Math.PI);
      ctx.stroke();
      // Nominal Custom Trajectory (Front Half)
      ctx.strokeStyle = '#148ea6';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(0, 0, orbitRx, orbitRy, 0, 0, Math.PI);
      ctx.stroke();
      ctx.restore();

      // Ground-Station Dish at (356, 222)
      drawMiniGroundDish(ctx, dishX, dishY, aimAngle * 0.35);
      ctx.font = '600 6.5px "JetBrains Mono", monospace';
      ctx.fillStyle = '#5c6b7a';
      ctx.textAlign = 'right';
      ctx.fillText('GROUND LINK PREVIEW', dishX - 16, dishY + 11);

      // If satellite is IN FRONT of Earth (depthZ >= 0), draw telemetry line, satellite and tag IN FRONT of Earth
      if (depthZ >= 0) {
        ctx.save();
        ctx.strokeStyle = 'rgba(20, 142, 166, 0.65)';
        ctx.lineWidth = 1.1;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(dishX, dishY - 6);
        ctx.lineTo(sx, sy);
        ctx.stroke();
        ctx.restore();

        drawOrbitingCustomSat(ctx, sx, sy, satAngle);

        const tagText = 'DESIGN-PREVIEW-01';
        ctx.font = '600 6.5px "JetBrains Mono", monospace';
        const textWidth = ctx.measureText(tagText).width;
        const tagW = Math.ceil(textWidth) + 8;
        const tagH = 12;
        const tagX = Math.min(FW - tagW - 6, Math.max(186, Math.round(sx + 10)));
        const tagY = Math.max(48, Math.min(210, Math.round(sy - 6)));
        ctx.fillStyle = '#16283a';
        ctx.fillRect(tagX, tagY - 8, tagW, tagH);
        ctx.fillStyle = '#f0eade';
        ctx.textAlign = 'left';
        ctx.fillText(tagText, tagX + 4, tagY);
      }

      // Bottom Blueprint Status Strip
      const fy = FH - 34;
      ctx.strokeStyle = 'rgba(22, 40, 58, 0.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(12, fy);
      ctx.lineTo(FW - 12, fy);
      ctx.stroke();

      ctx.font = '600 7px "JetBrains Mono", monospace';
      ctx.fillStyle = '#16283a';
      ctx.textAlign = 'left';
      ctx.fillText('PARAMETRIC MODEL → ILLUSTRATIVE UNCERTAINTY', 12, fy + 14);
      ctx.fillStyle = '#b4532a';
      ctx.textAlign = 'right';
      ctx.fillText('POINTER / KEYS TO TUNE', FW - 12, fy + 14);

      ctx.font = '500 6.8px "JetBrains Mono", monospace';
      ctx.fillStyle = '#64829a';
      ctx.textAlign = 'left';
      ctx.fillText(`PREVIEW STATE: a=${currentAltKm}KM · i=${currentIncDeg}° · T=${currentPeriodMin}M · SIMULATION: NOMINAL`, 12, fy + 26);

      // Synchronize states to React
      setAltKm(currentAltKm);
      setIncDeg(currentIncDeg);
      setPeriodMin(currentPeriodMin);
      setIsTuning(state.userHoverActive);

      if (onParametersChange) {
        onParametersChange({
          altitudeKm: currentAltKm,
          inclinationDeg: parseFloat(currentIncDeg),
          periodMin: parseFloat(currentPeriodMin),
        });
      }
    },
    [onParametersChange]
  );

  // Animation Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext('2d');
    } catch {
      ctx = null;
    }
    if (!ctx) return;

    let animationFrameId: number;
    let isMounted = true;

    const tick = (now: number) => {
      if (!isMounted) return;

      const state = animStateRef.current;
      if (state.isVisible && !document.hidden) {
        if (!state.lastTime) state.lastTime = now;
        const dt = (now - state.lastTime) / 1000;
        state.lastTime = now;
        state.simTime += dt;

        renderFrame(ctx, state.simTime);
      } else {
        state.lastTime = now;
      }

      animationFrameId = requestAnimationFrame(tick);
    };

    animationFrameId = requestAnimationFrame(tick);

    return () => {
      isMounted = false;
      cancelAnimationFrame(animationFrameId);
    };
  }, [renderFrame]);

  // Handle Pointer / Touch Events
  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));

    const state = animStateRef.current;
    state.userHoverActive = true;
    state.customTiltTarget = -0.75 + ny * 1.35;
    state.customAltNormTarget = 0.25 + nx * 0.68;
  };

  const handlePointerLeave = () => {
    animStateRef.current.userHoverActive = false;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    handlePointerMove(e);
  };

  // Accessible Slider Handlers
  const handleSliderAltChange = (newAlt: number) => {
    const state = animStateRef.current;
    state.userHoverActive = true;
    const newNorm = Math.max(0, Math.min(1, (newAlt - 450) / 320));
    state.customAltNormTarget = newNorm;
    state.curAltNorm = newNorm;
    setAltKm(newAlt);
    const newPeriod = calculatePeriodMin(newAlt);
    setPeriodMin(newPeriod);
    if (onParametersChange) {
      onParametersChange({
        altitudeKm: newAlt,
        inclinationDeg: parseFloat(incDeg),
        periodMin: parseFloat(newPeriod),
      });
    }
  };

  const handleSliderIncChange = (newInc: number) => {
    const state = animStateRef.current;
    state.userHoverActive = true;
    const newTilt = (97.6 - newInc) / 32 - 0.5;
    state.customTiltTarget = newTilt;
    state.curTilt = newTilt;
    const incStr = newInc.toFixed(1);
    setIncDeg(incStr);
    if (onParametersChange) {
      onParametersChange({
        altitudeKm: altKm,
        inclinationDeg: newInc,
        periodMin: parseFloat(periodMin),
      });
    }
  };

  return (
    <div className="sec04-blueprint-container" ref={containerRef} aria-label="Custom Spacecraft Commissioning Blueprint Visualizer">
      {/* 400x290 Canvas Blueprint Frame */}
      <div className="sec04-canvas-frame">
        <canvas
          ref={canvasRef}
          width={FW}
          height={FH}
          className="sec04-pixel-canvas"
          onPointerMove={handlePointerMove}
          onPointerDown={handlePointerDown}
          onPointerLeave={handlePointerLeave}
        />

        {/* Accessible Sliders Aligned Directly Over Zone B Parameter Bars */}
        <div className="sec04-accessible-overlay" role="group" aria-label="Orbital parameter tuning controls">
          <label htmlFor="sec04-alt-slider" className="sr-only">
            Target orbital altitude
          </label>
          <input
            id="sec04-alt-slider"
            type="range"
            min={450}
            max={770}
            step={1}
            value={altKm}
            onChange={(e) => handleSliderAltChange(Number(e.target.value))}
            className="sec04-overlay-slider sec04-slider-alt"
            aria-label="Target orbital altitude"
            aria-valuemin={450}
            aria-valuemax={770}
            aria-valuenow={altKm}
            aria-valuetext={`${altKm} kilometers`}
          />

          <label htmlFor="sec04-inc-slider" className="sr-only">
            Target orbital inclination
          </label>
          <input
            id="sec04-inc-slider"
            type="range"
            min={50}
            max={98}
            step={0.1}
            value={parseFloat(incDeg)}
            onChange={(e) => handleSliderIncChange(Number(e.target.value))}
            className="sec04-overlay-slider sec04-slider-inc"
            aria-label="Target orbital inclination"
            aria-valuemin={50}
            aria-valuemax={98}
            aria-valuenow={parseFloat(incDeg)}
            aria-valuetext={`${incDeg} degrees`}
          />
        </div>
      </div>

      {/* Screen Reader & Test-Accessible Semantic Live Status */}
      <div className="sr-only" aria-live="polite">
        <span>{isTuning ? 'INTERACTIVE TUNING ACTIVE' : 'LOCAL AMBIENT DESIGN PREVIEW'}</span>
        <span>CIRCULAR PERIOD: {periodMin} MIN</span>
      </div>
    </div>
  );
};
