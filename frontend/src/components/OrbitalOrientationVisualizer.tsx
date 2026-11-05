import React, { useEffect, useRef, useState } from 'react';
import { api } from '../services/api';
import './OrbitalOrientationVisualizer.css';

const R_E = 6378.135; // WGS-72 Equatorial Radius (km)
const MU = 398600.8;  // WGS-72 Gravitational Parameter (km^3/s^2)

export interface OrbitalOrientationVisualizerProps {
  noradId: string | number;
  name: string;
  regime: string;
  a_km: number;
  alt_km: number;
  inc_deg: number | null;
  period_min: number;
  onPhaseUpdate?: (phaseRad: number) => void;
  onStateUpdate?: (state: any) => void;
}

interface TrajectorySample {
  time: string;
  offset_sec: number;
  pos_teme: [number, number, number];
  vel_teme: [number, number, number];
  pos_itrf?: [number, number, number];
  lat?: number;
  lon?: number;
  alt_km?: number;
  speed_kms: number;
  valid: boolean;
}

interface Sgp4TrajectoryResponse {
  propagation_available: boolean;
  propagation_model: string;
  gravity_model: string;
  frame: string;
  element_epoch_utc?: string;
  samples: TrajectorySample[];
  duration_seconds: number;
  samples_count: number;
}

export const OrbitalOrientationVisualizer: React.FC<OrbitalOrientationVisualizerProps> = ({
  noradId,
  name,
  regime,
  a_km,
  alt_km,
  inc_deg,
  period_min,
  onPhaseUpdate,
  onStateUpdate,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [trajectoryData, setTrajectoryData] = useState<Sgp4TrajectoryResponse | null>(null);
  const [trajLoading, setTrajLoading] = useState<boolean>(true);

  const onPhaseUpdateRef = useRef(onPhaseUpdate);
  useEffect(() => {
    onPhaseUpdateRef.current = onPhaseUpdate;
  }, [onPhaseUpdate]);

  const onStateUpdateRef = useRef(onStateUpdate);
  useEffect(() => {
    onStateUpdateRef.current = onStateUpdate;
  }, [onStateUpdate]);

  // Maintain smooth interpolation state
  const animStateRef = useRef({
    altKm: Math.max(200, alt_km),
    incDeg: inc_deg !== null && !isNaN(inc_deg) ? inc_deg : 0,
    periodMin: Math.max(60, period_min),
    sampleIndex: 0.0,
    globeImg: null as HTMLImageElement | null,
    globeLoaded: false,
    width: 440,
    height: 300,
    isVisible: true,
    lastStateUpdateMs: 0,
  });

  // Fetch real SGP4 trajectory from backend API on NORAD ID change
  useEffect(() => {
    let active = true;
    setTrajLoading(true);

    api
      .getSatelliteTrajectory(String(noradId), { samples: 180 })
      .then((res: any) => {
        if (!active) return;
        if (res && res.propagation_available && Array.isArray(res.samples) && res.samples.length > 0) {
          setTrajectoryData(res as Sgp4TrajectoryResponse);
          if (onStateUpdateRef.current && res.samples[0]) {
            const s0 = res.samples[0];
            onStateUpdateRef.current({
              time: s0.time,
              pos_teme: s0.pos_teme,
              vel_teme: s0.vel_teme,
              pos_itrf: s0.pos_itrf,
              lat: s0.lat,
              lon: s0.lon,
              alt_km: s0.alt_km,
              speed_kms: s0.speed_kms,
              propagation_model: res.propagation_model,
            });
          }
        } else {
          setTrajectoryData(null);
          if (onStateUpdateRef.current) {
            onStateUpdateRef.current(null);
          }
        }
      })
      .catch(() => {
        if (active) {
          setTrajectoryData(null);
          if (onStateUpdateRef.current) {
            onStateUpdateRef.current(null);
          }
        }
      })
      .finally(() => {
        if (active) setTrajLoading(false);
      });

    return () => {
      active = false;
    };
  }, [noradId]);

  // Load archival globe image asset
  useEffect(() => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = `${import.meta.env.BASE_URL}assets/archival_globe.png`;
    img.onload = () => {
      animStateRef.current.globeImg = img;
      animStateRef.current.globeLoaded = true;
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId: number;
    let isMounted = true;

    // Check prefers-reduced-motion
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const handleResize = () => {
      if (!container || !canvas) return;
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.floor(rect.width);
      const h = Math.floor(rect.height || (rect.width * 300) / 440);

      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      animStateRef.current.width = w;
      animStateRef.current.height = h;

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.scale(dpr, dpr);
    };

    const resizeObserver = new ResizeObserver(() => {
      handleResize();
    });
    resizeObserver.observe(container);
    handleResize();

    // IntersectionObserver to pause when off-screen
    const intersectionObserver = new IntersectionObserver((entries) => {
      if (entries[0]) {
        animStateRef.current.isVisible = entries[0].isIntersecting;
      }
    });
    intersectionObserver.observe(container);

    const handleVisibilityChange = () => {
      animStateRef.current.isVisible = !document.hidden;
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    // 3D Projection function: Maps TEME [x, y, z] to 2.5D Canvas Screen [sx, sy, depth]
    // Uses isometric vantage with Azimuth = 45 deg, Elevation = 22 deg
    const projectTeme = (
      xKm: number,
      yKm: number,
      zKm: number,
      gx: number,
      gy: number,
      scale: number
    ): { sx: number; sy: number; depth: number } => {
      const az = Math.PI / 4; // 45 deg azimuth
      const el = 0.38; // ~22 deg elevation

      const cosAz = Math.cos(az);
      const sinAz = Math.sin(az);
      const cosEl = Math.cos(el);
      const sinEl = Math.sin(el);

      // Rotate around Z by azimuth
      const x1 = xKm * cosAz + yKm * sinAz;
      const y1 = -xKm * sinAz + yKm * cosAz;
      const z1 = zKm;

      // Project onto screen plane
      const sx = gx + x1 * scale;
      const sy = gy - (z1 * cosEl - y1 * sinEl) * scale;
      const depth = y1 * cosEl + z1 * sinEl; // < 0 means behind Earth center

      return { sx, sy, depth };
    };

    const render = () => {
      if (!isMounted) return;

      if (!animStateRef.current.isVisible) {
        animationFrameId = requestAnimationFrame(render);
        return;
      }

      const st = animStateRef.current;
      const W = st.width;
      const H = st.height;
      const gx = W / 2;
      const gy = H / 2 + 8;

      // 1. Background Paper
      ctx.fillStyle = '#efe9dc';
      ctx.fillRect(0, 0, W, H);

      // Subtle 20px blueprint grid
      ctx.strokeStyle = 'rgba(30, 63, 90, 0.055)';
      ctx.lineWidth = 1;
      for (let x = 20; x < W; x += 20) {
        ctx.beginPath();
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, H);
        ctx.stroke();
      }
      for (let y = 20; y < H; y += 20) {
        ctx.beginPath();
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(W, y + 0.5);
        ctx.stroke();
      }

      const samples = trajectoryData?.samples || [];
      const hasSgp4 = samples.length > 10;

      // Calculate adaptive scale
      const maxRadiusKm = Math.max(R_E + 200, hasSgp4
        ? Math.max(...samples.map((s) => Math.hypot(s.pos_teme[0], s.pos_teme[1], s.pos_teme[2])))
        : R_E + alt_km
      );

      // Scale factor mapping km -> pixels so entire orbit fits within canvas bounds
      const maxAllowedPx = Math.min(W * 0.44, H * 0.42);
      const scale = maxAllowedPx / Math.max(R_E * 1.1, maxRadiusKm);
      const gRadius = Math.round(R_E * scale);

      // 2. Coordinate Frame Reference: Polar Axis N/S and Equator
      ctx.save();
      ctx.strokeStyle = 'rgba(22, 40, 58, 0.22)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(gx, 16);
      ctx.lineTo(gx, H - 16);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(24, gy);
      ctx.lineTo(W - 24, gy);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.font = '700 9px "JetBrains Mono", monospace';
      ctx.fillStyle = '#16283a';
      ctx.textAlign = 'center';
      ctx.fillText('N', gx, 12);
      ctx.fillText('S', gx, H - 4);
      ctx.fillText('E', W - 14, gy + 3);
      ctx.fillText('W', 14, gy + 3);

      // Reference Equatorial Ring
      ctx.strokeStyle = 'rgba(22, 40, 58, 0.08)';
      ctx.beginPath();
      ctx.arc(gx, gy, Math.round(maxAllowedPx * 0.95), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      if (hasSgp4) {
        // --- SGP4 PROPAGATED PATH & SATELLITE ---
        const totalSamples = samples.length;
        const playbackSpeed = prefersReducedMotion ? 0 : 0.22;
        st.sampleIndex = prefersReducedMotion
          ? totalSamples * 0.25
          : (st.sampleIndex + playbackSpeed) % totalSamples;

        const idxFloor = Math.floor(st.sampleIndex);
        const idxCeil = (idxFloor + 1) % totalSamples;
        const frac = st.sampleIndex - idxFloor;

        // Current interpolated satellite position
        const s0 = samples[idxFloor];
        const s1 = samples[idxCeil];

        const satX = s0.pos_teme[0] + (s1.pos_teme[0] - s0.pos_teme[0]) * frac;
        const satY = s0.pos_teme[1] + (s1.pos_teme[1] - s0.pos_teme[1]) * frac;
        const satZ = s0.pos_teme[2] + (s1.pos_teme[2] - s0.pos_teme[2]) * frac;
        const satSpeed = s0.speed_kms + (s1.speed_kms - s0.speed_kms) * frac;
        const satAlt = (s0.alt_km ?? (Math.hypot(satX, satY, satZ) - R_E)) +
          ((s1.alt_km ?? 0) - (s0.alt_km ?? 0)) * frac;

        const satProj = projectTeme(satX, satY, satZ, gx, gy, scale);
        const distFromCenter = Math.hypot(satProj.sx - gx, satProj.sy - gy);

        // Notify parent components with live SGP4 state (throttled to ~1 Hz for stable render)
        const nowMs = performance.now();
        if (onStateUpdateRef.current && nowMs - st.lastStateUpdateMs >= 800) {
          st.lastStateUpdateMs = nowMs;
          onStateUpdateRef.current({
            time: s0.time,
            pos_teme: [satX, satY, satZ],
            vel_teme: s0.vel_teme,
            pos_itrf: s0.pos_itrf,
            lat: s0.lat,
            lon: s0.lon,
            alt_km: satAlt,
            speed_kms: satSpeed,
            propagation_model: trajectoryData?.propagation_model,
          });
        }

        // Project all trajectory points to screen
        const projectedPoints = samples.map((s) =>
          projectTeme(s.pos_teme[0], s.pos_teme[1], s.pos_teme[2], gx, gy, scale)
        );

        // 3. PASS 1: Back Half of Orbit (depth < 0)
        ctx.save();
        ctx.lineWidth = 1.4;
        ctx.strokeStyle = 'rgba(22, 40, 58, 0.4)';
        ctx.setLineDash([3, 3]);
        for (let i = 0; i < totalSamples; i++) {
          const nextI = (i + 1) % totalSamples;
          const pA = projectedPoints[i];
          const pB = projectedPoints[nextI];
          if (pA.depth < 0 || pB.depth < 0) {
            ctx.beginPath();
            ctx.moveTo(pA.sx, pA.sy);
            ctx.lineTo(pB.sx, pB.sy);
            ctx.stroke();
          }
        }
        ctx.setLineDash([]);
        ctx.restore();

        // Rear Satellite Sprite (Earth in Pass 2 will naturally occlude it)
        if (satProj.depth < 0) {
          drawSatelliteSprite(ctx, satProj.sx, satProj.sy, regime);

          // Draw label only if clear of Earth disc
          if (distFromCenter > gRadius + 8) {
            const tx = Math.min(W - 88, Math.max(10, Math.round(satProj.sx + 10)));
            const ty = Math.max(26, Math.min(H - 28, Math.round(satProj.sy - 6)));
            ctx.fillStyle = '#16283a';
            ctx.fillRect(tx, ty - 9, 78, 13);
            ctx.font = '600 7px "JetBrains Mono", monospace';
            ctx.fillStyle = '#f0eade';
            ctx.textAlign = 'left';
            ctx.fillText(`NORAD ${noradId}`, tx + 5, ty);
          }
        }

        // 4. PASS 2: Stippled Archival Earth Globe
        ctx.save();
        ctx.beginPath();
        ctx.arc(gx, gy, gRadius, 0, Math.PI * 2);
        ctx.clip();

        if (st.globeLoaded && st.globeImg) {
          ctx.drawImage(st.globeImg, gx - gRadius, gy - gRadius, gRadius * 2, gRadius * 2);
        } else {
          ctx.fillStyle = '#e5ded0';
          ctx.fillRect(gx - gRadius, gy - gRadius, gRadius * 2, gRadius * 2);
          ctx.fillStyle = '#6e8793';
          for (let p = 0; p < 80; p++) {
            const px = gx + Math.sin(p * 9.1) * gRadius * 0.75;
            const py = gy + Math.cos(p * 5.7) * gRadius * 0.75;
            ctx.fillRect(px, py, 1.5, 1.5);
          }
        }

        // Equatorial line on globe
        ctx.strokeStyle = 'rgba(20, 142, 166, 0.35)';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.ellipse(gx, gy, gRadius, gRadius * 0.35, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        // Earth outline rim
        ctx.strokeStyle = '#16283a';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(gx, gy, gRadius, 0, Math.PI * 2);
        ctx.stroke();

        // 5. PASS 3: Front Half of Orbit (depth >= 0)
        ctx.save();
        ctx.lineWidth = 1.8;
        ctx.strokeStyle = '#148ea6';
        for (let i = 0; i < totalSamples; i++) {
          const nextI = (i + 1) % totalSamples;
          const pA = projectedPoints[i];
          const pB = projectedPoints[nextI];
          if (pA.depth >= 0 && pB.depth >= 0) {
            ctx.beginPath();
            ctx.moveTo(pA.sx, pA.sy);
            ctx.lineTo(pB.sx, pB.sy);
            ctx.stroke();
          }
        }
        ctx.restore();

        // Front half Satellite & HUD Callout
        if (satProj.depth >= 0) {
          // Nadir ground link
          const angToEarth = Math.atan2(gy - satProj.sy, gx - satProj.sx);
          const surfX = gx - Math.cos(angToEarth) * (gRadius * 0.75);
          const surfY = gy - Math.sin(angToEarth) * (gRadius * 0.75);

          ctx.save();
          ctx.strokeStyle = 'rgba(20, 142, 166, 0.55)';
          ctx.lineWidth = 1;
          ctx.setLineDash([2, 2]);
          ctx.beginPath();
          ctx.moveTo(satProj.sx, satProj.sy);
          ctx.lineTo(surfX, surfY);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();

          drawSatelliteSprite(ctx, satProj.sx, satProj.sy, regime);

          // HUD Callout badge
          const tx = Math.min(W - 88, Math.max(10, Math.round(satProj.sx + 10)));
          const ty = Math.max(26, Math.min(H - 28, Math.round(satProj.sy - 6)));
          ctx.fillStyle = '#16283a';
          ctx.fillRect(tx, ty - 9, 78, 13);
          ctx.font = '600 7px "JetBrains Mono", monospace';
          ctx.fillStyle = '#f0eade';
          ctx.textAlign = 'left';
          ctx.fillText(`NORAD ${noradId}`, tx + 5, ty);
        }

        // Top telemetry header
        ctx.font = '700 8.5px "JetBrains Mono", monospace';
        ctx.fillStyle = '#148ea6';
        ctx.textAlign = 'left';
        ctx.fillText(`${trajectoryData?.propagation_model || 'SGP4'} EPHEMERIS`, 10, 16);
        ctx.font = '500 7.5px "JetBrains Mono", monospace';
        ctx.fillStyle = '#5c6b7a';
        ctx.fillText(
          `INCLINATION: ${inc_deg !== null ? inc_deg.toFixed(2) + '°' : 'N/A'} · T = ${period_min.toFixed(1)}M`,
          10,
          28
        );

        ctx.textAlign = 'right';
        ctx.fillStyle = '#148ea6';
        ctx.fillText(`V_ORB: ${satSpeed.toFixed(2)} KM/S`, W - 10, 16);
        ctx.fillStyle = '#5c6b7a';
        ctx.fillText(`ALT: ${satAlt.toFixed(1)} KM · SIM ×300`, W - 10, 28);
      } else {
        // --- SIMPLIFIED SCHEMATIC FALLBACK (INSUFFICIENT ELEMENTS) ---
        const altLog = Math.log10(Math.max(300, alt_km) / 300) / Math.log10(36500 / 300);
        const gRadiusFallback = Math.round(Math.min(W, H) * 0.22 - altLog * 16);
        const orbitRx = Math.round(gRadiusFallback * 1.30 + altLog * 70);
        const orbitRy = Math.round(orbitRx * 0.36);
        const tiltRad = inc_deg !== null ? -(inc_deg * Math.PI) / 180.0 : 0.0;

        ctx.save();
        ctx.translate(gx, gy);
        ctx.rotate(tiltRad);
        ctx.strokeStyle = 'rgba(22, 40, 58, 0.35)';
        ctx.lineWidth = 1.2;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.ellipse(0, 0, orbitRx, orbitRy, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        ctx.save();
        ctx.beginPath();
        ctx.arc(gx, gy, gRadiusFallback, 0, Math.PI * 2);
        ctx.fillStyle = '#e5ded0';
        ctx.fill();
        ctx.strokeStyle = '#16283a';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.restore();

        ctx.font = '700 8.5px "JetBrains Mono", monospace';
        ctx.fillStyle = '#b4532a';
        ctx.textAlign = 'left';
        ctx.fillText('SIMPLIFIED SCHEMATIC', 10, 16);
        ctx.font = '500 7.5px "JetBrains Mono", monospace';
        ctx.fillStyle = '#5c6b7a';
        ctx.fillText('FULL SGP4 EPHEMERIS NOT AVAILABLE', 10, 28);
      }

      animationFrameId = requestAnimationFrame(render);
    };

    animationFrameId = requestAnimationFrame(render);

    return () => {
      isMounted = false;
      cancelAnimationFrame(animationFrameId);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [alt_km, inc_deg, period_min, noradId, regime, trajectoryData]);

  const hasInc = inc_deg !== null && !isNaN(inc_deg);

  return (
    <div className="orbital-orientation-card mono" aria-label="Orbital Orientation WGS-72 TEME Visualizer">
      <div className="orientation-header">
        <span>ORBITAL ORIENTATION</span>
        <span className="accent-cyan">
          {trajectoryData?.propagation_model ? `${trajectoryData.propagation_model} TEME` : 'WGS-72 TEME'}
        </span>
      </div>

      <div ref={containerRef} className="orientation-canvas-container">
        <canvas ref={canvasRef} className="orientation-canvas" />
      </div>

      <div className="orientation-metrics-bar">
        <div className="om-item">
          <span className="om-label">Altitude</span>
          <span className="om-val cyan">{alt_km.toFixed(1)} km</span>
        </div>
        <div className="om-item">
          <span className="om-label">Inclination</span>
          <span className="om-val">{hasInc ? `${inc_deg!.toFixed(2)}°` : 'Not available'}</span>
        </div>
        <div className="om-item">
          <span className="om-label">Period</span>
          <span className="om-val">{period_min.toFixed(1)} min</span>
        </div>
      </div>

      <div className="orientation-footnote">
        {trajectoryData?.propagation_available
          ? '* Trajectory propagated via Vallado SGP4/SDP4 in WGS-72 TEME inertial frame (180 samples/orbit).'
          : '* Mean altitude derived from Brouwer semi-major axis (a − R_E) using WGS-72 constants.'}
      </div>
    </div>
  );
};

function drawSatelliteSprite(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  regime: string
) {
  ctx.save();
  ctx.translate(x, y);

  // Outer glow aura
  ctx.fillStyle = 'rgba(20, 142, 166, 0.25)';
  ctx.beginPath();
  ctx.arc(0, 0, 7.5, 0, Math.PI * 2);
  ctx.fill();

  // Central bus diamond
  ctx.fillStyle = '#148ea6';
  ctx.strokeStyle = '#faf8f3';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(0, -4);
  ctx.lineTo(4, 0);
  ctx.lineTo(0, 4);
  ctx.lineTo(-4, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Solar array wings
  ctx.fillStyle = '#16283a';
  ctx.strokeStyle = '#148ea6';
  ctx.lineWidth = 0.8;
  ctx.fillRect(-9, -1.5, 4, 3);
  ctx.strokeRect(-9, -1.5, 4, 3);
  ctx.fillRect(5, -1.5, 4, 3);
  ctx.strokeRect(5, -1.5, 4, 3);

  ctx.restore();
}
