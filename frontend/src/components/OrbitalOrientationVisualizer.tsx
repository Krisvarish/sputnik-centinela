import React, { useEffect, useRef, useState } from 'react';
import { api } from '../services/api';
import './OrbitalOrientationVisualizer.css';

const R_E = 6378.135; // WGS-72 Equatorial Radius (km)

export interface OrbitalOrientationVisualizerProps {
  noradId: string | number;
  satelliteId?: string;
  name: string;
  regime: string;
  a_km: number;
  alt_km: number;
  inc_deg: number | null;
  period_min: number;
  status?: string;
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
  earth_fixed_frame?: string;
  element_epoch_utc?: string;
  element_set_fingerprint?: string;
  freshness_status?: string;
  element_age_days?: number;
  samples: TrajectorySample[];
  duration_seconds: number;
  samples_count: number;
}

/**
 * Perceptual Astrodynamics Altitude Transfer Function.
 * Keeps Earth at a consistent, recognizable baseline size across all satellites
 * while adapting the visual orbital radius monotonically according to true physical altitude.
 *
 * - LEO (200 - 1500 km, e.g. ISS, ALOS 2, Starlink): visual clearance ~18..26px above Earth's limb.
 * - MEO (10,000 - 22,000 km, e.g. BeiDou, GPS, Galileo): mid-range radial band.
 * - GEO (35,786 km, e.g. ABS 2, Intelsat, GOES): outer geostationary ring perimeter.
 */
function getVisualRadius(rKm: number, gRadius: number, maxAllowedPx: number): number {
  const hKm = Math.max(0, rKm - R_E);
  // Log-normalized transfer function mapping h from 0 to 35,786 km
  const hNorm = Math.log(1 + hKm / 250) / Math.log(1 + 35786 / 250);
  const clampedNorm = Math.max(0, Math.min(1.25, hNorm));
  const phi = 0.16 + 0.84 * Math.pow(clampedNorm, 0.92);
  return gRadius + (maxAllowedPx - gRadius) * Math.min(1.15, phi);
}

export const OrbitalOrientationVisualizer: React.FC<OrbitalOrientationVisualizerProps> = ({
  noradId,
  satelliteId,
  name,
  regime,
  a_km,
  alt_km,
  inc_deg,
  period_min,
  status,
  onPhaseUpdate,
  onStateUpdate,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [trajectoryData, setTrajectoryData] = useState<Sgp4TrajectoryResponse | null>(null);
  const [trajLoading, setTrajLoading] = useState<boolean>(true);
  const [liveState, setLiveState] = useState<{
    altKm: number;
    incDeg: number;
    periodMin: number;
    speedKms: number;
  } | null>(null);

  const onPhaseUpdateRef = useRef(onPhaseUpdate);
  useEffect(() => {
    onPhaseUpdateRef.current = onPhaseUpdate;
  }, [onPhaseUpdate]);

  const onStateUpdateRef = useRef(onStateUpdate);
  useEffect(() => {
    onStateUpdateRef.current = onStateUpdate;
  }, [onStateUpdate]);

  // Maintain smooth kinematics interpolation state
  const animStateRef = useRef({
    altKm: Math.max(200, alt_km),
    incDeg: inc_deg !== null && !isNaN(inc_deg) ? inc_deg : 0,
    periodMin: Math.max(60, period_min),
    sampleIndex: 0.0,
    headingFiltered: 0.0,
    globeImg: null as HTMLImageElement | null,
    globeLoaded: false,
    width: 440,
    height: 300,
    isVisible: true,
    hasRenderedFirstFrame: false,
    lastStateUpdateMs: 0,
    elapsedSeconds: 0,
  });

  // Keep latest props & trajectory accessible inside the persistent rAF loop
  // without tearing down and flashing the canvas when API data arrives.
  const runtimePropsRef = useRef({
    noradId,
    name,
    regime,
    a_km,
    alt_km,
    inc_deg,
    period_min,
    status,
    trajectoryData,
  });
  runtimePropsRef.current = {
    noradId,
    name,
    regime,
    a_km,
    alt_km,
    inc_deg,
    period_min,
    status,
    trajectoryData,
  };

  // Reset kinematic phase cleanly when switching satellites
  useEffect(() => {
    animStateRef.current.sampleIndex = 0;
    animStateRef.current.elapsedSeconds = 0;
    animStateRef.current.lastStateUpdateMs = 0;
    animStateRef.current.hasRenderedFirstFrame = false;
  }, [noradId, satelliteId]);

  // Fetch real SGP4 trajectory from backend API on NORAD ID change
  useEffect(() => {
    let active = true;
    setTrajLoading(true);
    setTrajectoryData(null);
    setLiveState(null);
    if (onStateUpdateRef.current) {
      onStateUpdateRef.current(null);
    }

    const targetId = satelliteId || String(noradId);
    api
      .getSatelliteTrajectory(targetId, { samples: 180 })
      .then((res: any) => {
        if (!active) return;
        if (res && res.propagation_available && Array.isArray(res.samples) && res.samples.length > 0) {
          const sgp4Res = res as Sgp4TrajectoryResponse;
          setTrajectoryData(sgp4Res);

          // Calculate initial astrodynamics parameters from the sample set
          const s0 = sgp4Res.samples[0];
          let derivedInc = inc_deg !== null && !isNaN(inc_deg) ? inc_deg : 0;
          if (s0.pos_teme && s0.vel_teme) {
            // Angular momentum vector h = r x v
            const [rx, ry, rz] = s0.pos_teme;
            const [vx, vy, vz] = s0.vel_teme;
            const hx = ry * vz - rz * vy;
            const hy = rz * vx - rx * vz;
            const hz = rx * vy - ry * vx;
            const hNorm = Math.hypot(hx, hy, hz);
            if (hNorm > 1e-4) {
              derivedInc = (Math.acos(Math.max(-1, Math.min(1, hz / hNorm))) * 180) / Math.PI;
            }
          }

          const derivedAlt = s0.alt_km ?? Math.hypot(...s0.pos_teme) - R_E;
          const derivedPeriod = sgp4Res.duration_seconds > 0 ? sgp4Res.duration_seconds / 60 : period_min;

          setLiveState({
            altKm: derivedAlt,
            incDeg: derivedInc,
            periodMin: derivedPeriod,
            speedKms: s0.speed_kms,
          });

          if (onStateUpdateRef.current) {
            onStateUpdateRef.current({
              time: s0.time,
              pos_teme: s0.pos_teme,
              vel_teme: s0.vel_teme,
              pos_itrf: s0.pos_itrf,
              lat: s0.lat,
              lon: s0.lon,
              alt_km: derivedAlt,
              speed_kms: s0.speed_kms,
              propagation_model: sgp4Res.propagation_model,
              freshness_status: sgp4Res.freshness_status,
              element_age_days: sgp4Res.element_age_days,
            });
          }
        } else {
          setTrajectoryData(null);
          setLiveState(null);
          if (onStateUpdateRef.current) {
            onStateUpdateRef.current(null);
          }
        }
      })
      .catch(() => {
        if (active) {
          setTrajectoryData(null);
          setLiveState(null);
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
  }, [noradId, satelliteId]);

  // Load archival globe image asset (handles already-cached images synchronously)
  useEffect(() => {
    let active = true;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const markLoaded = () => {
      if (!active) return;
      animStateRef.current.globeImg = img;
      animStateRef.current.globeLoaded = true;
    };
    img.onload = markLoaded;
    img.src = `${import.meta.env.BASE_URL}assets/archival_globe.png`;
    if (img.complete && img.naturalWidth > 0) {
      markLoaded();
    }
    return () => {
      active = false;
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
    let lastTimestamp = performance.now();
    let currentDpr = Math.min(window.devicePixelRatio || 1, 2);

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const syncCanvasDimensions = () => {
      if (!container || !canvas) return;
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(240, Math.floor(rect.width || container.clientWidth || 440));
      const h = Math.max(180, Math.floor(rect.height || container.clientHeight || (w * 300) / 440));

      const targetW = Math.round(w * dpr);
      const targetH = Math.round(h * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH || currentDpr !== dpr) {
        canvas.width = targetW;
        canvas.height = targetH;
        currentDpr = dpr;
      }
      animStateRef.current.width = w;
      animStateRef.current.height = h;
    };

    const resizeObserver = new ResizeObserver(() => {
      syncCanvasDimensions();
    });
    resizeObserver.observe(container);
    syncCanvasDimensions();

    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        // Never freeze on initial 0-height transition frames during client-side navigation
        if (entry.boundingClientRect.width === 0 || entry.boundingClientRect.height === 0) {
          animStateRef.current.isVisible = true;
          return;
        }
        const wasVisible = animStateRef.current.isVisible;
        animStateRef.current.isVisible = entry.isIntersecting;
        if (!wasVisible && entry.isIntersecting) {
          lastTimestamp = performance.now();
        }
      },
      { threshold: 0.01 }
    );
    intersectionObserver.observe(container);

    const handleVisibilityChange = () => {
      const nextVisible = !document.hidden;
      animStateRef.current.isVisible = nextVisible;
      if (nextVisible) {
        lastTimestamp = performance.now();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    // 3D Projection function: Maps TEME [x, y, z] to 2.5D Canvas Screen [sx, sy, depth]
    // Uses isometric vantage with Azimuth = 45 deg, Elevation = 22 deg
    // Applies unified perceptual astrodynamic radial scaling preserving all 3D orbital angles (i, RAAN, arg peri)
    const projectTeme = (
      xKm: number,
      yKm: number,
      zKm: number,
      gx: number,
      gy: number,
      gRadius: number,
      maxAllowedPx: number
    ): { sx: number; sy: number; depth: number } => {
      const az = Math.PI / 4; // 45 deg azimuth
      const el = 0.38; // ~22 deg elevation

      const cosAz = Math.cos(az);
      const sinAz = Math.sin(az);
      const cosEl = Math.cos(el);
      const sinEl = Math.sin(el);

      const rKm = Math.hypot(xKm, yKm, zKm);
      const rVis = getVisualRadius(rKm, gRadius, maxAllowedPx);
      const scaleFactor = rKm > 1 ? rVis / rKm : 1;

      const scX = xKm * scaleFactor;
      const scY = yKm * scaleFactor;
      const scZ = zKm * scaleFactor;

      // Rotate around Z by azimuth
      const x1 = scX * cosAz + scY * sinAz;
      const y1 = -scX * sinAz + scY * cosAz;
      const z1 = scZ;

      // Project onto screen plane
      const sx = gx + x1;
      const sy = gy - (z1 * cosEl - y1 * sinEl);
      const depth = y1 * cosEl + z1 * sinEl; // < 0 means behind Earth center

      return { sx, sy, depth };
    };

    const render = (now: number) => {
      if (!isMounted) return;

      const deltaMs = Math.min(Math.max(0, now - lastTimestamp), 100);
      lastTimestamp = now;

      if (!animStateRef.current.isVisible && animStateRef.current.hasRenderedFirstFrame) {
        animationFrameId = requestAnimationFrame(render);
        return;
      }

      syncCanvasDimensions();
      ctx.setTransform(currentDpr, 0, 0, currentDpr, 0, 0);
      animStateRef.current.hasRenderedFirstFrame = true;

      const {
        noradId: curNoradId,
        name: curName,
        regime: curRegime,
        a_km: curAKm,
        inc_deg: curIncDeg,
        period_min: curPeriodMin,
        status: curStatus,
        trajectoryData: curTrajectoryData,
      } = runtimePropsRef.current;

      const dt = deltaMs / 1000;
      animStateRef.current.elapsedSeconds += dt;
      const t = animStateRef.current.elapsedSeconds;

      const st = animStateRef.current;
      const W = st.width;
      const H = st.height;
      const gx = W / 2;
      const gy = H / 2 + 8;

      // 1. Archival Warm Paper Background
      ctx.fillStyle = '#efe9dc';
      ctx.fillRect(0, 0, W, H);

      // Fine archival blueprint millimeter grid (20px major, 10px minor)
      ctx.save();
      ctx.strokeStyle = 'rgba(30, 63, 90, 0.04)';
      ctx.lineWidth = 0.5;
      for (let x = 10; x < W; x += 10) {
        ctx.beginPath();
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, H);
        ctx.stroke();
      }
      for (let y = 10; y < H; y += 10) {
        ctx.beginPath();
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(W, y + 0.5);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(30, 63, 90, 0.075)';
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
      ctx.restore();

      const rawSamples = curTrajectoryData?.samples || [];
      const hasRealSgp4 = rawSamples.length > 10;
      const isDataVoid = curStatus === 'unsupported' || (!hasRealSgp4 && (!curAKm || curAKm <= R_E || curIncDeg === null || isNaN(curIncDeg) || curRegime === 'UNKNOWN'));

      // Generate first-order Keplerian orbit if physical parameters exist but trajectory samples are in-flight or unavailable
      const samples: TrajectorySample[] = hasRealSgp4
        ? rawSamples
        : !isDataVoid
        ? Array.from({ length: 180 }, (_, idx) => {
            const u = (idx / 180) * Math.PI * 2;
            const incRad = ((curIncDeg ?? 0) * Math.PI) / 180;
            const safeA = curAKm > R_E ? curAKm : R_E + 500;
            const xOrb = safeA * Math.cos(u);
            const yOrb = safeA * Math.sin(u);
            const xTeme = xOrb;
            const yTeme = yOrb * Math.cos(incRad);
            const zTeme = yOrb * Math.sin(incRad);
            const vOrb = Math.sqrt(398600.8 / safeA);
            const vxOrb = -vOrb * Math.sin(u);
            const vyOrb = vOrb * Math.cos(u);
            const vxTeme = vxOrb;
            const vyTeme = vyOrb * Math.cos(incRad);
            const vzTeme = vyOrb * Math.sin(incRad);
            return {
              time: new Date().toISOString(),
              offset_sec: (idx / 180) * (curPeriodMin * 60),
              pos_teme: [xTeme, yTeme, zTeme],
              vel_teme: [vxTeme, vyTeme, vzTeme],
              speed_kms: vOrb,
              alt_km: safeA - R_E,
              valid: true,
            };
          })
        : [];

      const hasUsableOrbit = samples.length > 10;

      // Maximum available drawing radius in pixels
      const maxAllowedPx = Math.min(W * 0.44, H * 0.42);

      // Consistent Earth globe anchor size across ALL spacecraft (LEO, MEO, GEO)
      const gRadius = Math.round(Math.min(W, H) * 0.18);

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

      ctx.font = '700 12.5px "JetBrains Mono", monospace';
      ctx.fillStyle = '#16283a';
      ctx.textAlign = 'center';
      ctx.fillText('N', gx, 14);
      ctx.fillText('S', gx, H - 5);
      ctx.fillText('E', W - 14, gy + 4);
      ctx.fillText('W', 14, gy + 4);

      // Outer Reference Geostationary Equatorial Belt Ring (GEO: 35,786 km)
      ctx.strokeStyle = 'rgba(22, 40, 58, 0.10)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(gx, gy, maxAllowedPx, maxAllowedPx * 0.38, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Reference LEO Shell Boundary Ring (~2,000 km ceiling)
      const leoRefRadius = getVisualRadius(R_E + 2000, gRadius, maxAllowedPx);
      ctx.strokeStyle = 'rgba(20, 142, 166, 0.12)';
      ctx.setLineDash([2, 4]);
      ctx.beginPath();
      ctx.ellipse(gx, gy, leoRefRadius, leoRefRadius * 0.38, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      if (hasUsableOrbit) {
        // SGP4 propagated path & spacecraft kinematics
        const totalSamples = samples.length;

        // Frame-rate independent calibrated playback: full orbit traversal in ~24s
        const orbitVisualPeriodSec = 24.0;
        const advanceRate = prefersReducedMotion ? 0 : totalSamples / orbitVisualPeriodSec;
        st.sampleIndex = prefersReducedMotion
          ? totalSamples * 0.25
          : (st.sampleIndex + advanceRate * dt) % totalSamples;

        const idxFloor = Math.floor(st.sampleIndex);
        const idxCeil = (idxFloor + 1) % totalSamples;
        const frac = st.sampleIndex - idxFloor;

        // Smooth continuous satellite position and velocity interpolation
        const s0 = samples[idxFloor];
        const s1 = samples[idxCeil];

        const satX = s0.pos_teme[0] + (s1.pos_teme[0] - s0.pos_teme[0]) * frac;
        const satY = s0.pos_teme[1] + (s1.pos_teme[1] - s0.pos_teme[1]) * frac;
        const satZ = s0.pos_teme[2] + (s1.pos_teme[2] - s0.pos_teme[2]) * frac;

        const velX = s0.vel_teme[0] + (s1.vel_teme[0] - s0.vel_teme[0]) * frac;
        const velY = s0.vel_teme[1] + (s1.vel_teme[1] - s0.vel_teme[1]) * frac;
        const velZ = s0.vel_teme[2] + (s1.vel_teme[2] - s0.vel_teme[2]) * frac;

        const satSpeed = Math.hypot(velX, velY, velZ);
        const satAlt =
          (s0.alt_km ?? Math.hypot(satX, satY, satZ) - R_E) +
          ((s1.alt_km ?? 0) - (s0.alt_km ?? 0)) * frac;

        // Compute instantaneous geometric heading from projected velocity vector
        const satProj = projectTeme(satX, satY, satZ, gx, gy, gRadius, maxAllowedPx);
        const satTargetProj = projectTeme(satX + velX * 0.25, satY + velY * 0.25, satZ + velZ * 0.25, gx, gy, gRadius, maxAllowedPx);
        const rawHeading = Math.atan2(satTargetProj.sy - satProj.sy, satTargetProj.sx - satProj.sx);

        // Low-pass filtered heading to eliminate angular jitter
        let headingDiff = rawHeading - st.headingFiltered;
        while (headingDiff > Math.PI) headingDiff -= Math.PI * 2;
        while (headingDiff < -Math.PI) headingDiff += Math.PI * 2;
        st.headingFiltered += headingDiff * Math.min(1, dt * 14);
        const headingRad = st.headingFiltered;

        // Astrodynamic Inclination derivation: h = r x v
        const hx = satY * velZ - satZ * velY;
        const hy = satZ * velX - satX * velZ;
        const hz = satX * velY - satY * velX;
        const hNorm = Math.hypot(hx, hy, hz);
        const liveIncDeg = hNorm > 1e-4 ? (Math.acos(Math.max(-1, Math.min(1, hz / hNorm))) * 180) / Math.PI : 0;

        // Update live metrics state throttled to ~1 Hz
        const nowMs = performance.now();
        if (nowMs - st.lastStateUpdateMs >= 950) {
          st.lastStateUpdateMs = nowMs;
          const livePeriod = (curTrajectoryData?.duration_seconds && curTrajectoryData.duration_seconds > 0)
            ? curTrajectoryData.duration_seconds / 60
            : curPeriodMin;
          setLiveState({
            altKm: satAlt,
            incDeg: liveIncDeg,
            periodMin: livePeriod,
            speedKms: satSpeed,
          });

          if (onStateUpdateRef.current) {
            onStateUpdateRef.current({
              time: s0.time,
              pos_teme: [satX, satY, satZ],
              vel_teme: [velX, velY, velZ],
              pos_itrf: s0.pos_itrf,
              lat: s0.lat,
              lon: s0.lon,
              alt_km: satAlt,
              speed_kms: satSpeed,
              propagation_model: curTrajectoryData?.propagation_model || 'SGP4',
              freshness_status: curTrajectoryData?.freshness_status,
              element_age_days: curTrajectoryData?.element_age_days,
            });
          }
        }

        // Project all trajectory points to screen using unified perceptual scaling
        const projectedPoints = samples.map((s) =>
          projectTeme(s.pos_teme[0], s.pos_teme[1], s.pos_teme[2], gx, gy, gRadius, maxAllowedPx)
        );

        // 3. PASS 1: Back Half of Orbit (depth < 0)
        ctx.save();
        ctx.lineWidth = 1.3;
        ctx.strokeStyle = 'rgba(22, 40, 58, 0.35)';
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

        // Rear Satellite Sprite (Earth in Pass 2 will naturally occlude it if behind the globe)
        if (satProj.depth < 0) {
          drawDetailedSpacecraft(
            ctx,
            satProj.sx,
            satProj.sy,
            satProj.depth,
            maxAllowedPx,
            curRegime,
            headingRad,
            t,
            gx,
            gy,
            gRadius,
            false,
            curNoradId
          );
        }

        // 4. PASS 2: Stippled Archival Earth Globe with Volumetric Atmospheric Lighting
        // (Consistent anchor size across all satellites)
        drawVolumetricEarth(ctx, gx, gy, gRadius, st.globeLoaded ? st.globeImg : null, t);

        // 5. PASS 3: Front Half of Orbit (depth >= 0)
        ctx.save();
        ctx.lineWidth = 2.0;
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

        // Dynamic Glowing Motion Wake / Comet Ion Trail Behind Satellite
        drawOrbitalMotionTrail(ctx, projectedPoints, st.sampleIndex, totalSamples);

        // Front half Satellite, Nadir Sensor Cone, Ground Footprint & Aerospace HUD Callout
        if (satProj.depth >= 0) {
          drawDetailedSpacecraft(
            ctx,
            satProj.sx,
            satProj.sy,
            satProj.depth,
            maxAllowedPx,
            curRegime,
            headingRad,
            t,
            gx,
            gy,
            gRadius,
            true,
            curNoradId
          );
        }

        // Top Telemetry Header
        const displayInc = curIncDeg !== null && !isNaN(curIncDeg) ? curIncDeg : liveIncDeg;
        const displayPeriod = (curTrajectoryData?.duration_seconds && curTrajectoryData.duration_seconds > 0)
          ? curTrajectoryData.duration_seconds / 60
          : curPeriodMin;

        ctx.save();
        ctx.font = '700 10px "JetBrains Mono", monospace';
        ctx.fillStyle = '#148ea6';
        ctx.textAlign = 'left';
        ctx.fillText(`${curTrajectoryData?.propagation_model || 'SGP4'} EPHEMERIS`, 12, 16);

        ctx.font = '500 9px "JetBrains Mono", monospace';
        ctx.fillStyle = '#5c6b7a';
        ctx.fillText(
          `INCLINATION: ${displayInc.toFixed(2)}° · T = ${displayPeriod.toFixed(1)}M`,
          12,
          29
        );

        const stepSec = (curTrajectoryData?.duration_seconds || displayPeriod * 60) / Math.max(1, totalSamples - 1);
        const simRate = Math.round((totalSamples / orbitVisualPeriodSec) * stepSec);
        const simLabel = prefersReducedMotion ? 'PAUSED' : `SIM ×${simRate.toLocaleString()}`;

        ctx.textAlign = 'right';
        ctx.font = '700 10px "JetBrains Mono", monospace';
        ctx.fillStyle = '#148ea6';
        ctx.fillText(`V_ORB: ${satSpeed.toFixed(2)} KM/S`, W - 12, 16);
        ctx.font = '500 9px "JetBrains Mono", monospace';
        ctx.fillStyle = '#5c6b7a';
        ctx.fillText(`ALT: ${satAlt.toFixed(1)} KM · ${simLabel}`, W - 12, 29);
        ctx.restore();
      } else {
        // Insufficient telemetry fallback: datamosh placeholder
        renderDatamoshInsufficientData(ctx, W, H, gx, gy, gRadius, maxAllowedPx, curRegime, curNoradId, curName, t, prefersReducedMotion);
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
  }, []);

  // Derive display values for metrics bar
  const hasRealSgp4 = Array.isArray(trajectoryData?.samples) && trajectoryData.samples.length > 10;
  const isDataVoid = status === 'unsupported' || (!hasRealSgp4 && (!a_km || a_km <= R_E || inc_deg === null || isNaN(inc_deg) || regime === 'UNKNOWN'));
  const hasUsableOrbit = !isDataVoid && (hasRealSgp4 || (a_km > R_E && inc_deg !== null && !isNaN(inc_deg)));

  const finalAlt = liveState ? liveState.altKm : alt_km;
  const finalInc = liveState
    ? `${liveState.incDeg.toFixed(2)}°`
    : inc_deg !== null && !isNaN(inc_deg)
    ? `${inc_deg.toFixed(2)}°`
    : 'Not available';
  const finalPeriod = liveState ? liveState.periodMin : period_min;

  return (
    <div className="orbital-orientation-card mono" aria-label="Orbital Orientation WGS-72 TEME Visualizer">
      <div className="orientation-header">
        <span>ORBITAL ORIENTATION</span>
        <span className={trajectoryData?.propagation_available || hasUsableOrbit ? 'accent-cyan' : 'accent-amber'}>
          {trajectoryData?.propagation_model
            ? `${trajectoryData.propagation_model} TEME`
            : hasUsableOrbit
            ? 'WGS-72 BROUWER TEME'
            : 'TELEMETRY VOID'}
        </span>
      </div>

      <div ref={containerRef} className="orientation-canvas-container">
        <canvas ref={canvasRef} className="orientation-canvas" />
      </div>

      <div className="orientation-metrics-bar">
        <div className="om-item">
          <span className="om-label">Altitude</span>
          <span className="om-val cyan">{finalAlt.toFixed(1)} km</span>
        </div>
        <div className="om-item">
          <span className="om-label">Inclination</span>
          <span className="om-val">{finalInc}</span>
        </div>
        <div className="om-item">
          <span className="om-label">Period</span>
          <span className="om-val">{finalPeriod.toFixed(1)} min</span>
        </div>
      </div>

      <div className="orientation-footnote">
        {trajectoryData?.propagation_available
          ? '* Trajectory propagated via Vallado SGP4/SDP4 in WGS-72 TEME inertial frame (180 samples/orbit).'
          : hasUsableOrbit
          ? '* Ephemeris generated via first-order WGS-72 Brouwer mean orbital kinematics.'
          : '* Ephemeris void: CCSDS OMM mean elements incomplete. Showing datamoshed telemetry scanline and degraded signal.'}
      </div>
    </div>
  );
};

/**
 * Volumetric Archival Earth Globe with atmospheric Rayleigh scattering and soft spherical terminator lighting.
 */
function drawVolumetricEarth(
  ctx: CanvasRenderingContext2D,
  gx: number,
  gy: number,
  gRadius: number,
  globeImg: HTMLImageElement | null,
  t: number
) {
  ctx.save();

  // 1. Earth Disc Clip
  ctx.beginPath();
  ctx.arc(gx, gy, gRadius, 0, Math.PI * 2);
  ctx.clip();

  // 2. Base Texture or Stipples
  if (globeImg) {
    ctx.drawImage(globeImg, gx - gRadius, gy - gRadius, gRadius * 2, gRadius * 2);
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

  // 3. Volumetric Spherical Lighting (Top-Left Sun Vector to Bottom-Right Shadow)
  const sphereGrad = ctx.createRadialGradient(
    gx - gRadius * 0.35,
    gy - gRadius * 0.35,
    gRadius * 0.1,
    gx,
    gy,
    gRadius
  );
  sphereGrad.addColorStop(0, 'rgba(255, 255, 255, 0.16)');
  sphereGrad.addColorStop(0.65, 'rgba(0, 0, 0, 0.0)');
  sphereGrad.addColorStop(1, 'rgba(8, 16, 28, 0.45)');
  ctx.fillStyle = sphereGrad;
  ctx.fillRect(gx - gRadius, gy - gRadius, gRadius * 2, gRadius * 2);

  // 4. Subtle Rotating Longitude Meridian Sweep
  const meridianPhase = (t * 0.08) % 1.0;
  ctx.strokeStyle = 'rgba(20, 142, 166, 0.18)';
  ctx.lineWidth = 0.8;
  for (let m = 0; m < 3; m++) {
    const mAngle = ((meridianPhase + m / 3) % 1.0) * Math.PI * 2;
    const mWidth = Math.cos(mAngle) * gRadius;
    ctx.beginPath();
    ctx.ellipse(gx, gy, Math.abs(mWidth), gRadius, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 5. Equatorial Reference Line
  ctx.strokeStyle = 'rgba(20, 142, 166, 0.4)';
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  ctx.ellipse(gx, gy, gRadius, gRadius * 0.36, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();

  // 6. Atmospheric Rayleigh Scattering Limb Glow (Out of clip)
  ctx.save();
  const atmosGrad = ctx.createRadialGradient(gx, gy, gRadius * 0.96, gx, gy, gRadius * 1.08);
  atmosGrad.addColorStop(0, 'rgba(44, 181, 212, 0.35)');
  atmosGrad.addColorStop(0.7, 'rgba(44, 181, 212, 0.12)');
  atmosGrad.addColorStop(1, 'rgba(44, 181, 212, 0.0)');
  ctx.fillStyle = atmosGrad;
  ctx.beginPath();
  ctx.arc(gx, gy, gRadius * 1.08, 0, Math.PI * 2);
  ctx.fill();

  // Solid Earth perimeter rim
  ctx.strokeStyle = '#16283a';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(gx, gy, gRadius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/**
 * Dynamic motion trail / glowing comet ion wake trailing behind the satellite along its orbit.
 */
function drawOrbitalMotionTrail(
  ctx: CanvasRenderingContext2D,
  projectedPoints: { sx: number; sy: number; depth: number }[],
  currentSampleIdx: number,
  totalSamples: number
) {
  if (totalSamples < 10) return;

  const trailLength = Math.min(32, Math.floor(totalSamples * 0.22));
  ctx.save();

  for (let step = 0; step < trailLength; step++) {
    const idxA = Math.floor((currentSampleIdx - step + totalSamples) % totalSamples);
    const idxB = Math.floor((currentSampleIdx - step - 1 + totalSamples) % totalSamples);

    const pA = projectedPoints[idxA];
    const pB = projectedPoints[idxB];
    if (!pA || !pB) continue;

    // Fade smoothly over trail length
    const progress = 1 - step / trailLength;
    const alpha = (pA.depth >= 0 && pB.depth >= 0 ? 0.85 : 0.35) * Math.pow(progress, 1.8);
    const width = 1.0 + 2.4 * progress;

    ctx.strokeStyle = `rgba(44, 181, 212, ${alpha})`;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(pA.sx, pA.sy);
    ctx.lineTo(pB.sx, pB.sy);
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Museum-grade detailed spacecraft renderer.
 * Features perspective 3D depth scaling, articulated GaAs solar arrays, dynamic specular sun flare,
 * multi-layer insulation (MLI) bus, Earth-facing parabolic dish, multi-stage xenon ion plume,
 * nadir scanning beam, and non-clipping HUD telemetry callout badge.
 */
function drawDetailedSpacecraft(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  depth: number,
  maxAllowedPx: number,
  regime: string,
  headingRad: number,
  t: number,
  gx: number,
  gy: number,
  gRadius: number,
  isForeground: boolean,
  noradId: string | number
) {
  // Perspective Depth Scale Factor: satellites appear slightly larger in foreground
  const depthNorm = Math.max(-1, Math.min(1, depth / Math.max(1, maxAllowedPx)));
  const depthScale = isForeground ? 1.0 + 0.16 * depthNorm : 0.86 + 0.10 * depthNorm;

  // 1. Nadir Ground Sensor Beam & Sub-Satellite Footprint (Foreground only)
  if (isForeground) {
    const distToCenter = Math.hypot(x - gx, y - gy);
    const angToEarth = Math.atan2(gy - y, gx - x);

    // Calculate sub-satellite ground spot on the Earth globe surface
    let surfX = gx;
    let surfY = gy;
    if (distToCenter > gRadius * 0.95) {
      // Spacecraft outside Earth limb: nadir points towards Earth limb edge
      surfX = gx - Math.cos(angToEarth) * (gRadius * 0.76);
      surfY = gy - Math.sin(angToEarth) * (gRadius * 0.76);
    } else {
      // Spacecraft projected directly in front of Earth disk: nadir points directly below spacecraft
      surfX = x + Math.cos(angToEarth) * 12;
      surfY = y + Math.sin(angToEarth) * 12;
    }

    ctx.save();
    // Translucent conical sensor fan
    const beamGrad = ctx.createLinearGradient(x, y, surfX, surfY);
    beamGrad.addColorStop(0, 'rgba(44, 181, 212, 0.42)');
    beamGrad.addColorStop(0.7, 'rgba(44, 181, 212, 0.12)');
    beamGrad.addColorStop(1, 'rgba(44, 181, 212, 0.02)');

    ctx.fillStyle = beamGrad;
    const fanWidth = 12 * depthScale;
    const perpAng = angToEarth + Math.PI / 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(surfX + Math.cos(perpAng) * fanWidth, surfY + Math.sin(perpAng) * fanWidth);
    ctx.lineTo(surfX - Math.cos(perpAng) * fanWidth, surfY - Math.sin(perpAng) * fanWidth);
    ctx.closePath();
    ctx.fill();

    // Telemetry carrier laser
    ctx.strokeStyle = 'rgba(44, 181, 212, 0.85)';
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 3]);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(surfX, surfY);
    ctx.stroke();

    // Expanding sub-satellite radar pulse rings on the ground
    const pulsePhase = (t * 1.8) % 1.0;
    ctx.setLineDash([]);
    ctx.strokeStyle = `rgba(44, 181, 212, ${0.75 * (1 - pulsePhase)})`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(surfX, surfY, 9 * pulsePhase * depthScale, 5 * pulsePhase * depthScale, angToEarth, 0, Math.PI * 2);
    ctx.stroke();

    // Central nadir spot reticle
    ctx.fillStyle = '#2cb5d4';
    ctx.beginPath();
    ctx.arc(surfX, surfY, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 2. Spacecraft Body Oriented Along Tangent Velocity Vector
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(depthScale, depthScale);
  ctx.rotate(headingRad);

  // Aft Ion Thruster Plume: Multi-Stage Plasma Flare with Particle Shimmer
  ctx.save();
  const plumePulse = 0.82 + 0.22 * Math.sin(t * 22);
  const plumeLen = 16 * plumePulse;

  // Luminous xenon plasma core
  const plumeGrad = ctx.createLinearGradient(-5, 0, -5 - plumeLen, 0);
  plumeGrad.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
  plumeGrad.addColorStop(0.25, 'rgba(125, 211, 252, 0.88)');
  plumeGrad.addColorStop(0.65, 'rgba(44, 181, 212, 0.45)');
  plumeGrad.addColorStop(1, 'rgba(44, 181, 212, 0.0)');

  ctx.fillStyle = plumeGrad;
  ctx.beginPath();
  ctx.moveTo(-5, -2.5);
  ctx.lineTo(-5 - plumeLen, 0);
  ctx.lineTo(-5, 2.5);
  ctx.closePath();
  ctx.fill();

  // Dissipating ion spark particles
  for (let sp = 1; sp <= 3; sp++) {
    const spOff = ((t * 18 + sp * 5.3) % 12) + 6;
    const spY = Math.sin(t * 30 + sp) * 1.6;
    ctx.fillStyle = `rgba(186, 230, 253, ${0.75 * (1 - spOff / 18)})`;
    ctx.fillRect(-5 - spOff, spY, 1.2, 1.2);
  }
  ctx.restore();

  // Solar Array Drive Mechanism (SADM) Central Truss Booms
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(0, -18);
  ctx.lineTo(0, 18);
  ctx.stroke();

  // Left & Right Solar Arrays (Triple-Junction Photovoltaic Panels)
  ctx.fillStyle = '#061320';
  ctx.strokeStyle = '#2cb5d4';
  ctx.lineWidth = 0.9;
  // Left wing
  ctx.fillRect(-4.5, -18, 9, 13);
  ctx.strokeRect(-4.5, -18, 9, 13);
  // Right wing
  ctx.fillRect(-4.5, 5, 9, 13);
  ctx.strokeRect(-4.5, 5, 9, 13);

  // Photovoltaic Cell Gridlines & Bus Bars
  ctx.strokeStyle = 'rgba(44, 181, 212, 0.45)';
  ctx.lineWidth = 0.5;
  for (let dy = -15; dy < -5; dy += 3) {
    ctx.beginPath();
    ctx.moveTo(-4.5, dy);
    ctx.lineTo(4.5, dy);
    ctx.stroke();
  }
  for (let dy = 8; dy < 18; dy += 3) {
    ctx.beginPath();
    ctx.moveTo(-4.5, dy);
    ctx.lineTo(4.5, dy);
    ctx.stroke();
  }

  // Dynamic Solar Specular Flare: Simulates solar reflection aligning with sun vector
  const sunAngle = -Math.PI / 4;
  const flareAlignment = Math.pow(Math.max(0, Math.cos(headingRad - sunAngle)), 5);
  if (flareAlignment > 0.05) {
    const glintAlpha = 0.9 * flareAlignment;
    ctx.fillStyle = `rgba(255, 255, 255, ${glintAlpha})`;
    ctx.fillRect(-3, -17, 2, 11);
    ctx.fillRect(-3, 6, 2, 11);

    // Specular flare starburst
    if (flareAlignment > 0.65) {
      ctx.strokeStyle = `rgba(255, 255, 255, ${glintAlpha * 0.8})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-2, -12 - 4);
      ctx.lineTo(-2, -12 + 4);
      ctx.moveTo(-2 - 4, -12);
      ctx.lineTo(-2 + 4, -12);
      ctx.stroke();
    }
  }

  // Central Avionics Bus (Dual-tone Multi-Layer Insulation Gold + Radiator Silver)
  ctx.fillStyle = '#0a1420';
  ctx.strokeStyle = '#2cb5d4';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.rect(-5, -4.5, 10, 9);
  ctx.fill();
  ctx.stroke();

  // Gold Kapton MLI Thermal Blanket Center
  ctx.fillStyle = '#d97706';
  ctx.fillRect(-2.5, -2.5, 5, 5);

  // Parabolic High-Gain Dish Antenna (Oriented nadir toward Earth)
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(3.5, 0, 3.5, -Math.PI * 0.45, Math.PI * 0.45);
  ctx.stroke();
  // Dish sub-reflector feed
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(5, -0.7, 1.8, 1.4);

  // Forward Optical Nadir Aperture / Sensor
  ctx.fillStyle = '#0284c7';
  ctx.beginPath();
  ctx.arc(5, 0, 1.5, 0, Math.PI * 2);
  ctx.fill();

  // Navigation Beacon Strobe (ISO Aerospace Green/Cyan Strobe Pulse)
  const strobeFlash = (t * 2.5) % 2.0 < 0.22;
  if (strobeFlash) {
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(-2, -3.5, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  ctx.restore();

  // 3. Aerospace HUD Telemetry Reticle Callout Badge
  if (isForeground) {
    ctx.save();
    const calloutDist = 26;
    const calloutAngle = -Math.PI / 4; // 45 deg upper-right leader
    const leadX = x + Math.cos(calloutAngle) * calloutDist;
    const leadY = y + Math.sin(calloutAngle) * calloutDist;

    // Dashed leader line
    ctx.strokeStyle = 'rgba(20, 142, 166, 0.7)';
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 2]);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(leadX, leadY);
    ctx.lineTo(leadX + 10, leadY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Small leader anchor dot
    ctx.fillStyle = '#148ea6';
    ctx.beginPath();
    ctx.arc(x, y, 2.2, 0, Math.PI * 2);
    ctx.fill();

    // Callout box with frosted backing
    ctx.font = '700 11px "JetBrains Mono", monospace';
    const labelStr = `NORAD ${noradId}`;
    const badgeW = Math.max(108, Math.ceil(ctx.measureText(labelStr).width) + 26);
    const badgeH = 20;
    const bx = Math.min(leadX + 10, leadX + 10);
    const by = leadY - badgeH / 2;

    ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
    ctx.fillRect(bx, by, badgeW, badgeH);
    ctx.strokeStyle = '#148ea6';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(bx, by, badgeW, badgeH);

    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'left';
    ctx.fillText(labelStr, bx + 7, by + 14);

    // Live blinking telemetry tracking dot
    const trackBlink = Math.sin(t * 8) > 0;
    ctx.fillStyle = trackBlink ? '#22c55e' : '#64748b';
    ctx.beginPath();
    ctx.arc(bx + badgeW - 8, by + badgeH / 2, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

/**
 * High-Fidelity P-Frame Datamoshing Glitch Engine for satellites with insufficient telemetry data.
 * Features macroblock displacement, horizontal raster tearing, RGB chromatic aberration split,
 * memory corruption dumps, broken radar sweep, and an unmistakable editorial warning card.
 */
function renderDatamoshInsufficientData(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  gx: number,
  gy: number,
  gRadius: number,
  maxAllowedPx: number,
  regime: string,
  noradId: string | number,
  name: string,
  t: number,
  prefersReducedMotion: boolean
) {
  ctx.save();

  // 1. Corrupted Celestial Horizon Background
  ctx.fillStyle = '#e8e1d0';
  ctx.fillRect(0, 0, W, H);

  // Distressed Elliptical Search Corridor at regime-appropriate visual radius
  const estRadius = getVisualRadius(
    R_E + (regime === 'GEO' ? 35786 : regime === 'MEO' ? 20000 : 600),
    gRadius,
    maxAllowedPx
  );
  ctx.strokeStyle = 'rgba(180, 83, 42, 0.35)';
  ctx.lineWidth = 1.2;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.ellipse(gx, gy, estRadius, estRadius * 0.38, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Distressed Fragmented Earth Globe (Matching the same consistent anchor radius across all satellites!)
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(gx, gy, gRadius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#d9d0be';
  ctx.fill();

  // 2. Broken Radar Acquisition Reticle (Fragmenting in Missing Data Sector)
  const sweepAngle = prefersReducedMotion ? 0.75 : (t * 2.8) % (Math.PI * 2);
  const sweepLen = estRadius * 0.85;
  const sweepX = gx + Math.cos(sweepAngle) * sweepLen;
  const sweepY = gy + Math.sin(sweepAngle) * sweepLen;

  const sweepGrad = ctx.createLinearGradient(gx, gy, sweepX, sweepY);
  sweepGrad.addColorStop(0, 'rgba(180, 83, 42, 0.55)');
  sweepGrad.addColorStop(1, 'rgba(180, 83, 42, 0.0)');
  ctx.strokeStyle = sweepGrad;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(gx, gy);
  ctx.lineTo(sweepX, sweepY);
  ctx.stroke();

  // Fragmented radar range rings
  for (let r = 1; r <= 3; r++) {
    ctx.strokeStyle = `rgba(180, 83, 42, ${0.15 * r})`;
    ctx.lineWidth = 0.8;
    ctx.setLineDash([2, 6]);
    ctx.beginPath();
    ctx.arc(gx, gy, (estRadius / 3) * r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // 3. Datamosh Macroblock Displacements (P-frame compression failure)
  const moshIntensity = prefersReducedMotion ? 0.2 : 0.65 + 0.35 * Math.sin(t * 6.5);
  const blockCount = 32;

  // Mask out top header region (y < 36) so header telemetry is never obscured
  for (let i = 0; i < blockCount; i++) {
    const seed = (i * 37 + Math.floor(t * 14)) % 100;
    const bx = ((i * 47) % (W - 30)) + Math.sin(t * 20 + i) * 16 * moshIntensity;
    const by = 38 + ((i * 31) % (H - 64)) + Math.cos(t * 16 + i) * 8 * moshIntensity;
    const bw = 18 + (i % 4) * 20;
    const bh = 6 + (i % 3) * 6;

    if (seed > 38) {
      // Displaced digital glitch blocks with chromatic split
      ctx.fillStyle =
        i % 4 === 0
          ? 'rgba(180, 83, 42, 0.35)'
          : i % 3 === 0
          ? 'rgba(20, 142, 166, 0.28)'
          : i % 2 === 0
          ? 'rgba(22, 40, 58, 0.45)'
          : 'rgba(245, 235, 220, 0.6)';
      ctx.fillRect(Math.round(bx), Math.round(by), bw, bh);

      // Chromatic aberration fringe pass
      if (i % 5 === 0) {
        ctx.fillStyle = 'rgba(239, 68, 68, 0.25)';
        ctx.fillRect(Math.round(bx) - 2, Math.round(by), bw, bh);
      }

      // ASCII Ephemeris Memory Dumps
      if (i % 3 === 0) {
        ctx.font = '600 10.5px "JetBrains Mono", monospace';
        ctx.fillStyle = i % 2 === 0 ? '#b4532a' : '#148ea6';
        const glChars = ['#ERR', '0x4E', 'VOID', 'NULL', 'ΔV?', '%8F', 'SYNC', 'OMM_V3', 'CRC_FAIL'][i % 9];
        ctx.fillText(glChars, bx + 2, by + bh - 1);
      }
    }
  }

  // 4. Horizontal Scanline Raster Slices
  const sliceCount = 6;
  for (let s = 0; s < sliceCount; s++) {
    const sliceY = 36 + ((s * 48 + Math.floor(t * 140)) % (H - 40));
    const sliceH = 2 + (s % 3) * 2;
    const sliceShift = Math.sin(t * 30 + s) * 18 * moshIntensity;

    ctx.fillStyle = s % 2 === 0 ? 'rgba(180, 83, 42, 0.35)' : 'rgba(22, 40, 58, 0.25)';
    ctx.fillRect(sliceShift, sliceY, W, sliceH);
  }

  // 5. Central Signal Degradation Warning Card
  const boxW = Math.min(W - 24, 410);
  const boxH = 102;
  const boxX = Math.round((W - boxW) / 2);
  const boxY = Math.round(gy - boxH / 2);

  // Card backdrop with drop shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.96)';
  ctx.fillRect(boxX, boxY, boxW, boxH);
  ctx.strokeStyle = '#b4532a';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(boxX, boxY, boxW, boxH);

  // Top and bottom diagonal hazard striping
  ctx.save();
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.35)';
  ctx.lineWidth = 1;
  for (let hx = boxX + 4; hx < boxX + boxW - 4; hx += 8) {
    ctx.beginPath();
    ctx.moveTo(hx, boxY + 1);
    ctx.lineTo(hx + 4, boxY + 5);
    ctx.moveTo(hx, boxY + boxH - 5);
    ctx.lineTo(hx + 4, boxY + boxH - 1);
    ctx.stroke();
  }
  ctx.restore();

  // Corner brackets
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 1.8;
  const bLen = 8;
  // Top-left
  ctx.beginPath();
  ctx.moveTo(boxX, boxY + bLen);
  ctx.lineTo(boxX, boxY);
  ctx.lineTo(boxX + bLen, boxY);
  ctx.stroke();
  // Bottom-right
  ctx.beginPath();
  ctx.moveTo(boxX + boxW, boxY + boxH - bLen);
  ctx.lineTo(boxX + boxW, boxY + boxH);
  ctx.lineTo(boxX + boxW - bLen, boxY + boxH);
  ctx.stroke();

  // Status Badge Header
  const blink = Math.sin(t * 10) > 0;
  ctx.font = '700 12px "JetBrains Mono", monospace';
  ctx.fillStyle = blink ? '#ef4444' : '#f59e0b';
  ctx.textAlign = 'left';
  ctx.fillText('⚠ SIGNAL DEGRADED // INSUFFICIENT TELEMETRY', boxX + 14, boxY + 24);

  ctx.font = '500 11px "JetBrains Mono", monospace';
  ctx.fillStyle = '#cbd5e1';
  ctx.fillText('ORBITAL EPHEMERIS VOID — SGP4 INHIBITED', boxX + 14, boxY + 46);

  ctx.fillStyle = '#94a3b8';
  ctx.fillText(`NORAD ${noradId} (${name}) · RECORD INCOMPLETE`, boxX + 14, boxY + 66);

  ctx.font = '600 10.5px "JetBrains Mono", monospace';
  ctx.fillStyle = '#38bdf8';
  ctx.fillText('STATUS: BROUWER KINEMATIC APPROXIMATION ONLY', boxX + 14, boxY + 86);

  // Top Header Status Ticker (Guaranteed unoccluded)
  ctx.font = '700 11px "JetBrains Mono", monospace';
  ctx.fillStyle = '#b4532a';
  ctx.textAlign = 'left';
  ctx.fillText('EPHEMERIS VOID // DATA DEGRADED', 12, 17);

  ctx.font = '500 10px "JetBrains Mono", monospace';
  ctx.fillStyle = '#64748b';
  ctx.fillText('AWAITING TWO-LINE / OMM INGESTION', 12, 31);

  ctx.textAlign = 'right';
  ctx.font = '700 11px "JetBrains Mono", monospace';
  ctx.fillStyle = '#b4532a';
  ctx.fillText('CARRIER: LOST', W - 12, 17);
  ctx.font = '500 10px "JetBrains Mono", monospace';
  ctx.fillStyle = '#64748b';
  ctx.fillText('SGP4: SUSPENDED', W - 12, 31);

  ctx.restore();
}
