// Astrodynamics Renderer for Sputnik Centinela Section 02
// Canvas 2D Pixel-Art Astrodynamics Renderer with true 3D Occlusion and Datamosh Transitions

import {
  SW,
  SH,
  APAL,
  s2MoshBlocks,
} from './astrodynamicsAssets';

export function pxRect(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  col: string
): void {
  c.fillStyle = col;
  c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

// Crisp Pixel-Art Bresenham Line
export function pxLine(
  c: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  col: string,
  stepSkip = 1
): void {
  let ix0 = Math.round(x0);
  let iy0 = Math.round(y0);
  const ix1 = Math.round(x1);
  const iy1 = Math.round(y1);
  const dx = Math.abs(ix1 - ix0);
  const sx = ix0 < ix1 ? 1 : -1;
  const dy = -Math.abs(iy1 - iy0);
  const sy = iy0 < iy1 ? 1 : -1;
  let err = dx + dy;
  let count = 0;
  c.fillStyle = col;
  while (true) {
    if (count % stepSkip === 0) c.fillRect(ix0, iy0, 1, 1);
    if (ix0 === ix1 && iy0 === iy1) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      ix0 += sx;
    }
    if (e2 <= dx) {
      err += dx;
      iy0 += sy;
    }
    count++;
  }
}

export function pxCircleOutline(
  c: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  col: string,
  stepDeg = 2
): void {
  c.fillStyle = col;
  for (let d = 0; d < 360; d += stepDeg) {
    const rad = (d * Math.PI) / 180;
    c.fillRect(Math.round(cx + Math.cos(rad) * r), Math.round(cy + Math.sin(rad) * r), 1, 1);
  }
}

export function drawArchivalCanvasBase(c: CanvasRenderingContext2D): void {
  pxRect(c, 0, 0, SW, SH, APAL.paper);
  c.fillStyle = APAL.grid;
  for (let gx = 30; gx < SW; gx += 30) c.fillRect(gx, 0, 1, SH);
  for (let gy = 25; gy < SH; gy += 30) c.fillRect(0, gy, SW, 1);

  const corners: [number, number][] = [
    [10, 10],
    [SW - 15, 10],
    [10, SH - 15],
    [SW - 15, SH - 15],
  ];
  for (const [x, y] of corners) {
    pxRect(c, x, y + 2, 5, 1, APAL.inkLight);
    pxRect(c, x + 2, y, 1, 5, APAL.inkLight);
  }
}

export function drawSatSprite(
  c: CanvasRenderingContext2D,
  imgSat: CanvasImageSource,
  cx: number,
  cy: number,
  scale = 0.52
): void {
  const w = Math.round(116 * scale);
  const h = Math.round(96 * scale);
  try {
    c.drawImage(imgSat, 0, 0, 116, 96, Math.round(cx - w / 2), Math.round(cy - h / 2), w, h);
  } catch {
    // Graceful fallback if image is not yet fully decoded
    pxRect(c, cx - w / 2, cy - h / 2, w, h, APAL.inkMid);
  }
}

export function drawEditorialCalloutLeader(
  c: CanvasRenderingContext2D,
  ax: number,
  ay: number,
  ex: number,
  ey: number
): void {
  pxLine(c, ax, ay, ex, ey, APAL.teal, 1);
  pxRect(c, ax - 1, ay - 1, 3, 3, APAL.teal);
}

export function drawEditorialCalloutText(
  c: CanvasRenderingContext2D,
  ex: number,
  ey: number,
  numStr: string,
  titleStr: string,
  line1: string,
  line2: string
): void {
  c.font = '700 9.2px "JetBrains Mono", ui-monospace, monospace';
  const wTitle = c.measureText(numStr + ' ' + titleStr).width;
  c.font = '500 7.8px "JetBrains Mono", ui-monospace, monospace';
  const w1 = c.measureText(line1).width;
  const w2 = c.measureText(line2).width;
  const maxW = Math.max(wTitle, w1, w2, 88);

  const tx = Math.max(8, Math.min(ex + 12, SW - 10 - maxW));
  pxLine(c, ex, ey, Math.max(ex + 4, tx - 4), ey, APAL.teal, 1);

  c.fillStyle = 'rgba(240, 234, 222, 0.94)';
  c.fillRect(tx - 4, ey - 8, maxW + 8, 40);

  c.fillStyle = APAL.teal;
  c.font = '700 9.2px "JetBrains Mono", ui-monospace, monospace';
  c.fillText(numStr + ' ' + titleStr, tx, ey + 2);

  c.fillStyle = APAL.inkMid;
  c.font = '500 7.8px "JetBrains Mono", ui-monospace, monospace';
  c.fillText(line1, tx, ey + 15);
  c.fillText(line2, tx, ey + 27);
}

export function drawEditorialCallout(
  c: CanvasRenderingContext2D,
  ax: number,
  ay: number,
  ex: number,
  ey: number,
  numStr: string,
  titleStr: string,
  line1: string,
  line2: string
): void {
  drawEditorialCalloutLeader(c, ax, ay, ex, ey);
  drawEditorialCalloutText(c, ex, ey, numStr, titleStr, line1, line2);
}

// ==========================================================================
// SCENE 1: "1 OBSERVATION" — WELL-STRUCTURED HORIZON PASS & AUTHENTIC GAP
// ==========================================================================
export function renderScene1Observation(
  c: CanvasRenderingContext2D,
  t: number,
  imgGlobe: CanvasImageSource,
  imgSat: CanvasImageSource
): void {
  drawArchivalCanvasBase(c);

  // Symmetrical Earth curvature centered below bottom-center (cx = 166, cy = 405, R_earth = 235)
  const earthCX = 166;
  const earthCY = 405;
  const earthR = 235;
  const orbR = 322; // Orbital pass arc at altitude y = 83..135 across the canvas

  // Concentric altitude reference rings
  pxCircleOutline(c, earthCX, earthCY, 280, APAL.ringFaint, 1);
  pxCircleOutline(c, earthCX, earthCY, 355, APAL.ringFaint, 1);

  // Angle phi measured from top vertical (-PI/2 = -1.5708 rad):
  // Left Horizon Pass: phi in [-2.02, -1.70] (Station 1: SVALBARD)
  // Central Authentic Unmeasured Gap: phi in (-1.70, -1.44) (Crown of pass, x = 124..208)
  // Right Horizon Pass: phi in [-1.44, -1.12] (Station 2: GOLDSTONE)
  const getArcPt = (phi: number, rOff = 0) => ({
    x: earthCX + (orbR + rOff) * Math.cos(phi),
    y: earthCY + (orbR + rOff) * Math.sin(phi),
  });

  const isGap = (phi: number) => phi > -1.70 && phi < -1.44;
  const getOscWave = (phi: number) =>
    6.8 * Math.cos(28 * (phi + 1.57)) + 2.2 * Math.sin(64 * (phi + 1.57));

  // 1. Shaded Authentic Unmeasured Gap Corridor in the Center Crown (phi in [-1.70, -1.44])
  c.fillStyle = APAL.amberSoft;
  c.beginPath();
  for (let s = 0; s <= 24; s++) {
    const phi = -1.70 + (s / 24) * 0.26;
    const pOut = getArcPt(phi, 14);
    if (s === 0) c.moveTo(pOut.x, pOut.y);
    else c.lineTo(pOut.x, pOut.y);
  }
  for (let s = 24; s >= 0; s--) {
    const phi = -1.70 + (s / 24) * 0.26;
    const pIn = getArcPt(phi, -14);
    c.lineTo(pIn.x, pIn.y);
  }
  c.closePath();
  c.fill();

  // 2. Two Ground Radar Stations on the Earth surface + Volumetric Radar Tracking Cones
  const stations = [
    { phiSt: -1.86, phi1: -2.02, phi2: -1.70, label: 'SVALBARD // RX-01' },
    { phiSt: -1.28, phi1: -1.44, phi2: -1.12, label: 'GOLDSTONE // RX-02' },
  ];

  // Satellite moving smoothly left-to-right across the entire orbital pass
  const satPhi = -2.00 + ((t * 0.16) % 1.0) * 0.86;
  const satInGap = isGap(satPhi);
  const satMeanPt = getArcPt(satPhi, 0);

  for (const st of stations) {
    const sx = earthCX + (earthR - 2) * Math.cos(st.phiSt);
    const sy = earthCY + (earthR - 2) * Math.sin(st.phiSt);
    const p1 = getArcPt(st.phi1, 0);
    const p2 = getArcPt(st.phi2, 0);

    // Radar FOV cone fill
    c.fillStyle = 'rgba(20, 142, 166, 0.09)';
    c.beginPath();
    c.moveTo(sx, sy);
    c.lineTo(p1.x, p1.y);
    c.lineTo(p2.x, p2.y);
    c.closePath();
    c.fill();

    pxLine(c, sx, sy, p1.x, p1.y, 'rgba(20, 142, 166, 0.35)', 2);
    pxLine(c, sx, sy, p2.x, p2.y, 'rgba(20, 142, 166, 0.35)', 2);

    // Sweeping radar wavefront pulse inside the cone
    const wp = (t * 1.35) % 1.0;
    const w1x = sx + (p1.x - sx) * wp;
    const w1y = sy + (p1.y - sy) * wp;
    const w2x = sx + (p2.x - sx) * wp;
    const w2y = sy + (p2.y - sy) * wp;
    pxLine(c, w1x, w1y, w2x, w2y, 'rgba(29, 180, 209, 0.45)', 1);

    // Active range-rate lock line when satellite is inside this radar cone
    if (satPhi >= st.phi1 && satPhi <= st.phi2) {
      pxLine(c, sx, sy, satMeanPt.x, satMeanPt.y, APAL.tealBright, 1);
    }
  }

  // 3. Draw Curved Planetary Horizon at Bottom (clipped Archival Earth Texture + Crisp Rim)
  c.save();
  c.beginPath();
  c.arc(earthCX, earthCY, earthR, 0, Math.PI * 2);
  c.clip();
  // Fill deep Prussian ocean base & tile archival globe texture along the top horizon
  pxRect(c, 0, 155, SW, 80, APAL.inkDark);
  try {
    c.drawImage(imgGlobe, 0, 0, 132, 132, earthCX - earthR, earthCY - earthR, earthR * 2, earthR * 2);
  } catch {
    // fallback if not ready
  }
  c.restore();

  // Crisp double atmospheric rim along the Earth horizon curve
  pxCircleOutline(c, earthCX, earthCY, earthR, APAL.inkMid, 1);
  pxCircleOutline(c, earthCX, earthCY, earthR + 2, APAL.teal, 2);

  // Draw Ground Radar Station Beacons & Crisp Contrast Labels on the Earth horizon
  for (const st of stations) {
    const sx = Math.round(earthCX + (earthR - 2) * Math.cos(st.phiSt));
    const sy = Math.round(earthCY + (earthR - 2) * Math.sin(st.phiSt));
    pxRect(c, sx - 3, sy - 3, 6, 6, APAL.inkDark);
    pxRect(c, sx - 1, sy - 1, 3, 3, APAL.tealBright);

    c.font = '700 7.6px "JetBrains Mono", ui-monospace, monospace';
    const labelW = c.measureText(st.label).width;
    const pillW = Math.ceil(labelW) + 10;
    const pillH = 13;
    const pillX = Math.max(8, Math.min(SW - pillW - 8, Math.round(sx - pillW / 2)));
    const pillY = Math.min(SH - pillH - 6, sy + 7);

    c.fillStyle = 'rgba(22, 40, 58, 0.92)';
    c.fillRect(pillX, pillY, pillW, pillH);
    c.strokeStyle = APAL.teal;
    c.lineWidth = 1;
    c.strokeRect(pillX + 0.5, pillY + 0.5, pillW - 1, pillH - 1);

    c.fillStyle = APAL.white;
    c.fillText(st.label, pillX + 5, pillY + 9);
  }

  // 4. Draw Orbital Pass Trajectory: Osculating Wave (amber) + Brouwer-Lyddane Mean (teal) + Gap
  let prevMean: { x: number; y: number } | null = null;
  let prevOsc: { x: number; y: number } | null = null;
  const steps = 240;
  for (let i = 0; i <= steps; i++) {
    const phi = -2.04 + (i / steps) * 0.94;
    const ptMean = getArcPt(phi, 0);
    const oscOff = getOscWave(phi);
    const ptOsc = getArcPt(phi, oscOff);

    if (!isGap(phi)) {
      if (prevMean) {
        pxLine(c, prevMean.x, prevMean.y, ptMean.x, ptMean.y, APAL.teal, 1);
        pxLine(c, prevMean.x, prevMean.y + 1, ptMean.x, ptMean.y + 1, APAL.teal, 1);
      }
      if (prevOsc) {
        pxLine(c, prevOsc.x, prevOsc.y, ptOsc.x, ptOsc.y, APAL.amber, 1);
      }
      if (i % 9 === 0) {
        pxLine(c, ptMean.x, ptMean.y, ptOsc.x, ptOsc.y, 'rgba(212, 98, 28, 0.42)', 1);
        pxRect(c, ptOsc.x - 2, ptOsc.y, 5, 1, APAL.amber);
        pxRect(c, ptOsc.x, ptOsc.y - 2, 1, 5, APAL.amber);
      }
      prevMean = ptMean;
      prevOsc = ptOsc;
    } else {
      prevMean = null;
      prevOsc = null;
      if (i % 5 === 0) {
        pxRect(c, ptMean.x, ptMean.y, 1, 1, APAL.inkGhost);
      }
    }
  }

  // Crisp Gate Calipers & Label for the Central [AUTHENTIC UNMEASURED GAP]
  for (const gPhi of [-1.70, -1.44]) {
    const pIn = getArcPt(gPhi, -14);
    const pOut = getArcPt(gPhi, +14);
    pxLine(c, pIn.x, pIn.y, pOut.x, pOut.y, APAL.amber, 1);
    pxRect(c, pOut.x - 1, pOut.y - 1, 3, 3, APAL.amber);
    pxRect(c, pIn.x - 1, pIn.y - 1, 3, 3, APAL.amber);
  }
  const gapCrown = getArcPt(-1.60, 22);
  const gapLabel = 'UNMEASURED GAP';
  c.font = '700 7.8px "JetBrains Mono", ui-monospace, monospace';
  const gapW = c.measureText(gapLabel).width;
  const gapX = Math.max(8, Math.round(gapCrown.x - gapW / 2) - 10);
  const gapY = Math.round(gapCrown.y);
  c.fillStyle = 'rgba(240, 234, 222, 0.94)';
  c.fillRect(gapX - 4, gapY - 9, Math.ceil(gapW) + 8, 12);
  c.fillStyle = APAL.amber;
  c.fillText(gapLabel, gapX, gapY);

  // Top-Left Legend Badge for Osculating vs Mean
  c.fillStyle = APAL.amber;
  c.font = '600 7.8px "JetBrains Mono", ui-monospace, monospace';
  c.fillText('+ OSCULATING STATE (a_osc)', 14, 26);
  c.fillStyle = APAL.teal;
  c.fillText('═ BROUWER-LYDDANE MEAN (ā)', 14, 39);

  // 5. Draw Satellite Flying Along the Pass
  drawSatSprite(c, imgSat, satMeanPt.x, satMeanPt.y, 0.5);
  if (!satInGap) {
    const bx = Math.round(satMeanPt.x - 20);
    const by = Math.round(satMeanPt.y - 16);
    c.strokeStyle = APAL.teal;
    c.strokeRect(bx + 0.5, by + 0.5, 40, 32);
  }

  // 6. Editorial Callout on Upper-Right anchored cleanly to Pass 02 with zero leader-line collision
  const anchor1 = getArcPt(-1.42, 0);
  drawEditorialCallout(
    c,
    anchor1.x,
    anchor1.y,
    206,
    18,
    '1',
    'OBSERVATION',
    'TLE & GP state vectors →',
    'Brouwer-Lyddane mean & gaps'
  );
}

// ==========================================================================
// SCENE 2: "2 PROPAGATION" — TRUE 3D OCCLUSION BEHIND EARTH & J2 PRECESSION
// ==========================================================================
const VIEW_ELEV = 0.46;
const COS_EL = Math.cos(VIEW_ELEV);
const SIN_EL = Math.sin(VIEW_ELEV);

export function projectECI3D(
  cx: number,
  cy: number,
  X: number,
  Y: number,
  Z: number
): { x: number; y: number; z: number } {
  return {
    x: cx + X,
    y: cy - Z * COS_EL + Y * SIN_EL,
    z: Y * COS_EL + Z * SIN_EL,
  };
}

export function orbitalState3D(
  cx: number,
  cy: number,
  r: number,
  raan: number,
  inc: number,
  u: number
): { x: number; y: number; z: number } {
  const cosO = Math.cos(raan);
  const sinO = Math.sin(raan);
  const cosI = Math.cos(inc);
  const sinI = Math.sin(inc);
  const cosU = Math.cos(u);
  const sinU = Math.sin(u);
  const X = r * (cosO * cosU - sinO * sinU * cosI);
  const Y = r * (sinO * cosU + cosO * sinU * cosI);
  const Z = r * (sinU * sinI);
  return projectECI3D(cx, cy, X, Y, Z);
}

export function renderScene2Propagation(
  c: CanvasRenderingContext2D,
  t: number,
  imgGlobe: CanvasImageSource,
  imgSat: CanvasImageSource
): void {
  drawArchivalCanvasBase(c);

  const cx = 136;
  const cy = 118;
  const earthR = 45;
  const semiA = 88;
  const ecc = 0.14;
  const inc = 0.38; // Inclination chosen so back pass goes directly behind Earth's disk

  pxCircleOutline(c, cx, cy, 72, APAL.ringFaint, 2);
  pxCircleOutline(c, cx, cy, 102, APAL.ringFaint, 2);

  // Secular Nodal Precession: RAAN Ω regresses smoothly over time
  const activeRaan = 0.65 - t * 0.22;
  const planes = [
    { raan: activeRaan + 0.72, col: 'rgba(44, 82, 112, 0.15)', step: 2, primary: false },
    { raan: activeRaan + 0.48, col: 'rgba(44, 82, 112, 0.26)', step: 2, primary: false },
    { raan: activeRaan + 0.24, col: 'rgba(20, 142, 166, 0.44)', step: 1, primary: false },
    { raan: activeRaan, col: APAL.teal, step: 1, primary: true },
  ];

  const getKeplerR = (nu: number) => (semiA * (1 - ecc * ecc)) / (1 + ecc * Math.cos(nu));

  // Solve Kepler's Equation M = E - e sin E for true variable orbital speed
  const meanAnom = (t * 1.15) % (Math.PI * 2);
  const solveNu = (M: number) => {
    let E = M;
    for (let k = 0; k < 3; k++) E -= (E - ecc * Math.sin(E) - M) / (1 - ecc * Math.cos(E));
    return 2 * Math.atan2(Math.sqrt(1 + ecc) * Math.sin(E / 2), Math.sqrt(1 - ecc) * Math.cos(E / 2));
  };

  const trueAnom = solveNu(meanAnom);
  const satPt = orbitalState3D(cx, cy, getKeplerR(trueAnom), activeRaan, inc, trueAnom);
  const satBehindEarth = satPt.z < 0;
  // Perspective scale: larger (0.52) when in front of Earth, smaller (0.38) when behind Earth
  const satPerspScale = 0.45 + 0.08 * (satPt.z / semiA);

  // Callout anchor point (evaluated on active precessing plane)
  const nLast = orbitalState3D(cx, cy, getKeplerR(0.35), activeRaan, inc, 0.35);
  const nLastBehindEarth = nLast.z < 0;

  // Helper to draw Keplerian swept sector & radius vector for either back (z<0) or front (z>=0)
  const drawKeplerSectorLayer = (isBackLayer: boolean) => {
    if (satBehindEarth !== isBackLayer) return;
    c.fillStyle = isBackLayer ? 'rgba(20, 142, 166, 0.10)' : 'rgba(20, 142, 166, 0.18)';
    c.beginPath();
    c.moveTo(cx, cy);
    const deltaM = 0.48;
    for (let s = 0; s <= 16; s++) {
      const nuS = solveNu(meanAnom - deltaM + (s / 16) * deltaM);
      const ptS = orbitalState3D(cx, cy, getKeplerR(nuS), activeRaan, inc, nuS);
      c.lineTo(ptS.x, ptS.y);
    }
    c.closePath();
    c.fill();
    pxLine(c, cx, cy, satPt.x, satPt.y, APAL.teal, 1);
  };

  // ========================================================================
  // LAYER 1 (BACK, z < 0): Drawn BEFORE Earth so Earth naturally occludes it
  // ========================================================================
  for (const pl of planes) {
    let prevPt: { x: number; y: number; z: number } | null = null;
    for (let i = 0; i <= 150; i++) {
      const nu = (i / 150) * Math.PI * 2;
      const pt = orbitalState3D(cx, cy, getKeplerR(nu), pl.raan, inc, nu);
      if (pt.z < 0) {
        if (prevPt) pxLine(c, prevPt.x, prevPt.y, pt.x, pt.y, pl.primary ? APAL.inkMid : pl.col, pl.step);
        prevPt = pt;
      } else {
        prevPt = null;
      }
    }
  }

  drawKeplerSectorLayer(true);

  // If the satellite is on the back half of the orbit (z < 0), draw it NOW
  // so the solid Earth Globe in Layer 2 completely hides it when it passes behind the planet
  if (satBehindEarth) {
    drawSatSprite(c, imgSat, satPt.x, satPt.y, satPerspScale);
  }

  // If the callout anchor is on the back half of the orbit (z < 0), draw the leader line and anchor NOW
  // so the solid Earth globe in Layer 2 naturally occludes it when passing behind the planet
  if (nLastBehindEarth) {
    drawEditorialCalloutLeader(c, nLast.x, nLast.y, 214, 38);
  }

  // ========================================================================
  // LAYER 2 (MIDDLE, z = 0): SOLID OPAQUE 3D EARTH GLOBE & POLAR AXIS
  // ========================================================================
  const nPole = projectECI3D(cx, cy, 0, 0, earthR + 22);
  const sPole = projectECI3D(cx, cy, 0, 0, -(earthR + 18));
  pxLine(c, cx, cy - earthR, nPole.x, nPole.y, APAL.inkMid, 1);
  pxLine(c, cx, cy + earthR, sPole.x, sPole.y, APAL.inkLight, 2);
  c.fillStyle = APAL.inkMid;
  c.font = '700 8px "JetBrains Mono", ui-monospace, monospace';
  c.fillText('Z_ECI (N)', Math.round(nPole.x - 22), Math.round(nPole.y - 4));

  // Solid opaque disk backing the Earth globe so nothing behind the planet ever bleeds through
  c.fillStyle = APAL.inkDark;
  c.beginPath();
  c.arc(cx, cy, earthR - 1, 0, Math.PI * 2);
  c.fill();

  try {
    c.drawImage(imgGlobe, 0, 0, 132, 132, cx - earthR, cy - earthR, earthR * 2, earthR * 2);
  } catch {
    // fallback if not ready
  }

  // Highlighted J2 Oblateness Equatorial Bulge Ring on front face of Earth
  for (let i = 0; i < 96; i++) {
    const lon = (i / 96) * Math.PI * 2;
    if (Math.sin(lon) < 0) continue;
    const bPt = projectECI3D(cx, cy, (earthR + 4) * Math.cos(lon), (earthR + 4) * Math.sin(lon), 0);
    pxRect(c, bPt.x, bPt.y, 2, 2, i % 3 === 0 ? APAL.amber : APAL.teal);
  }

  // ========================================================================
  // LAYER 3 (FRONT, z >= 0): Drawn IN FRONT OF Earth
  // ========================================================================
  drawKeplerSectorLayer(false);

  for (const pl of planes) {
    let prevPt: { x: number; y: number; z: number } | null = null;
    for (let i = 0; i <= 160; i++) {
      const nu = (i / 160) * Math.PI * 2;
      const pt = orbitalState3D(cx, cy, getKeplerR(nu), pl.raan, inc, nu);
      if (pt.z >= 0) {
        if (prevPt) {
          pxLine(c, prevPt.x, prevPt.y, pt.x, pt.y, pl.col, pl.step);
          if (pl.primary) pxLine(c, prevPt.x, prevPt.y + 1, pt.x, pt.y + 1, pl.col, 1);
        }
        prevPt = pt;
      } else {
        prevPt = null;
      }
    }

    // Ascending Node marker (☊) on front equatorial plane
    const ascPt = orbitalState3D(cx, cy, getKeplerR(0), pl.raan, inc, 0);
    if (ascPt.z >= 0) {
      pxRect(c, ascPt.x - 2, ascPt.y - 2, 4, 4, pl.primary ? APAL.amber : APAL.teal);
    }
  }

  // If the satellite is on the front half of the orbit (z >= 0), draw it in front of Earth
  if (!satBehindEarth) {
    drawSatSprite(c, imgSat, satPt.x, satPt.y, satPerspScale);
  }

  // If the callout anchor is on the front half of the orbit (z >= 0), draw the leader line and anchor in Layer 3
  if (!nLastBehindEarth) {
    drawEditorialCalloutLeader(c, nLast.x, nLast.y, 214, 38);
  }

  // Clean Top-Left Legend & Nodal Regression Indicator
  c.fillStyle = APAL.amber;
  c.font = '600 7.8px "JetBrains Mono", ui-monospace, monospace';
  c.fillText('■ J2 EQUATORIAL BULGE & ΔΩ', 14, 26);
  c.fillStyle = APAL.teal;
  c.fillText('■ KEPLERIAN SECTOR (dA/dt)', 14, 39);

  // Editorial Callout shelf and text on Right (always in front)
  drawEditorialCalloutText(
    c,
    214,
    38,
    '2',
    'PROPAGATION',
    'Keplerian equal-area motion',
    '& J2 secular nodal regression'
  );
}

// ==========================================================================
// SCENE 3: "3 ANALYSIS" — TACTICAL ORBITAL BIFURCATION & 90% CONFORMAL ZOOM
// ==========================================================================
export function renderScene3Analysis(
  c: CanvasRenderingContext2D,
  t: number,
  imgGlobe: CanvasImageSource,
  imgSat: CanvasImageSource
): void {
  drawArchivalCanvasBase(c);

  const cx = 74;
  const cy = 156;
  const earthR = 58;

  pxCircleOutline(c, cx, cy, 105, APAL.ringFaint, 2);
  pxCircleOutline(c, cx, cy, 155, APAL.ringFaint, 2);

  const baseR = 132;
  const getManeuverLift = (phi: number) => {
    if (phi <= -1.25) return 0;
    const p = (phi - -1.25) / 1.53;
    return Math.pow(p, 1.55) * 46;
  };

  const getZoomPt = (phi: number, rVal: number) => ({
    x: cx + rVal * Math.cos(phi),
    y: cy + rVal * Math.sin(phi),
  });

  const qBand = 12;

  // 1. Shaded 90% Inductive Split-Conformal Prediction Corridor Polygon
  c.fillStyle = APAL.tealBand;
  c.beginPath();
  const steps = 120;
  for (let i = 0; i <= steps; i++) {
    const phi = -1.45 + (i / steps) * 1.72;
    const rTrue = baseR + getManeuverLift(phi);
    const pUp = getZoomPt(phi, rTrue + qBand);
    if (i === 0) c.moveTo(pUp.x, pUp.y);
    else c.lineTo(pUp.x, pUp.y);
  }
  for (let i = steps; i >= 0; i--) {
    const phi = -1.45 + (i / steps) * 1.72;
    const rTrue = baseR + getManeuverLift(phi);
    const pLow = getZoomPt(phi, rTrue - qBand);
    c.lineTo(pLow.x, pLow.y);
  }
  c.closePath();
  c.fill();

  // 2. Conformal Quantile Rails, Dashed J2 Physics Baseline, & Bold ML Trajectory
  let prevBase: { x: number; y: number } | null = null;
  let prevTrue: { x: number; y: number } | null = null;
  let prevUp: { x: number; y: number } | null = null;
  let prevLow: { x: number; y: number } | null = null;

  for (let i = 0; i <= steps; i++) {
    const phi = -1.45 + (i / steps) * 1.72;
    const lift = getManeuverLift(phi);
    const rTrue = baseR + lift;

    const ptBase = getZoomPt(phi, baseR);
    const ptTrue = getZoomPt(phi, rTrue);
    const ptUp = getZoomPt(phi, rTrue + qBand);
    const ptLow = getZoomPt(phi, rTrue - qBand);

    if (prevBase && prevTrue && prevUp && prevLow) {
      pxLine(c, prevUp.x, prevUp.y, ptUp.x, ptUp.y, 'rgba(20, 142, 166, 0.55)', 2);
      pxLine(c, prevLow.x, prevLow.y, ptLow.x, ptLow.y, 'rgba(20, 142, 166, 0.55)', 2);

      if (i % 4 < 2) {
        pxLine(c, prevBase.x, prevBase.y, ptBase.x, ptBase.y, APAL.inkMid, 1);
      }

      const mlCol = lift > 12 ? APAL.amber : APAL.teal;
      pxLine(c, prevTrue.x, prevTrue.y, ptTrue.x, ptTrue.y, mlCol, 1);
      pxLine(c, prevTrue.x + 1, prevTrue.y, ptTrue.x + 1, ptTrue.y, mlCol, 1);
    }

    if (i % 14 === 0 && lift > 6) {
      pxLine(c, ptBase.x, ptBase.y, ptTrue.x, ptTrue.y, APAL.amber, 1);
      pxRect(c, ptTrue.x - 1, ptTrue.y - 1, 3, 3, APAL.amber);
      pxRect(c, ptBase.x - 1, ptBase.y - 1, 2, 2, APAL.inkMid);
    }

    prevBase = ptBase;
    prevTrue = ptTrue;
    prevUp = ptUp;
    prevLow = ptLow;
  }

  // 3. Large Archival Earth Globe in Lower-Left Quadrant
  try {
    c.drawImage(imgGlobe, 0, 0, 132, 132, cx - earthR, cy - earthR, earthR * 2, earthR * 2);
  } catch {
    // fallback if not ready
  }

  // 4. Perigee ΔV Burn Node Marker & Pulsing Ignition Ring
  const burnPt = getZoomPt(-1.25, baseR);
  const burnPulse = 4 + ((t * 10) % 7);
  pxCircleOutline(c, burnPt.x, burnPt.y, Math.round(burnPulse), APAL.amber, 15);
  pxRect(c, burnPt.x - 3, burnPt.y - 3, 6, 6, APAL.amber);
  pxRect(c, burnPt.x - 1, burnPt.y - 1, 2, 2, APAL.white);
  c.font = '700 8px "JetBrains Mono", ui-monospace, monospace';
  const burnLbl = 'ΔV BURN NODE';
  const burnW = c.measureText(burnLbl).width;
  const burnX = Math.min(Math.round(burnPt.x + 7), 184 - Math.ceil(burnW));
  const burnY = Math.round(burnPt.y + 4);
  c.fillStyle = 'rgba(240, 234, 222, 0.88)';
  c.fillRect(burnX - 2, burnY - 9, Math.ceil(burnW) + 4, 12);
  c.fillStyle = APAL.amber;
  c.fillText(burnLbl, burnX, burnY);

  const baseLabelPt = getZoomPt(-0.35, baseR - 14);
  c.font = '600 7.8px "JetBrains Mono", ui-monospace, monospace';
  const baseLbl = 'J2 BASELINE';
  const baseW = c.measureText(baseLbl).width;
  const baseX = Math.round(baseLabelPt.x - baseW * 0.7);
  const baseY = Math.round(baseLabelPt.y);
  c.fillStyle = 'rgba(240, 234, 222, 0.88)';
  c.fillRect(baseX - 2, baseY - 9, Math.ceil(baseW) + 4, 12);
  c.fillStyle = APAL.inkMid;
  c.fillText(baseLbl, baseX, baseY);

  // 5. Large Satellite traveling along the ML Residual-Corrected Trajectory
  const satPhi = -1.35 + ((t * 0.22) % 1.0) * 1.5;
  const satLift = getManeuverLift(satPhi);
  const satPt = getZoomPt(satPhi, baseR + satLift);

  drawSatSprite(c, imgSat, satPt.x, satPt.y, 0.56);

  const satUp = getZoomPt(satPhi, baseR + satLift + qBand);
  const satLow = getZoomPt(satPhi, baseR + satLift - qBand);
  pxLine(c, satLow.x, satLow.y, satUp.x, satUp.y, APAL.tealBright, 1);
  pxRect(c, satUp.x - 2, satUp.y - 1, 4, 2, APAL.tealBright);
  pxRect(c, satLow.x - 2, satLow.y - 1, 4, 2, APAL.tealBright);

  // 6. Editorial Callout placed in open upper-right quadrant, completely clear of the trajectory corridor
  const anchor3 = getZoomPt(-0.72, baseR + getManeuverLift(-0.72) + qBand);
  drawEditorialCallout(
    c,
    anchor3.x,
    anchor3.y,
    200,
    24,
    '3',
    'ANALYSIS',
    '90% split-conformal corridor',
    '& ML maneuver residual (+ε)'
  );
}

// Master scene dispatcher
export function renderSec02StepToCtx(
  c: CanvasRenderingContext2D,
  step: number,
  t: number,
  imgGlobe: CanvasImageSource,
  imgSat: CanvasImageSource
): void {
  if (step === 1) renderScene1Observation(c, t, imgGlobe, imgSat);
  else if (step === 2) renderScene2Propagation(c, t, imgGlobe, imgSat);
  else renderScene3Analysis(c, t, imgGlobe, imgSat);
}

// Archival P-Frame Macroblock Datamosh Transition on Hover
export function renderSec02Datamosh(
  outCtx: CanvasRenderingContext2D,
  fromCan: CanvasImageSource,
  toCan: CanvasImageSource,
  p: number,
  t: number
): void {
  outCtx.drawImage(fromCan, 0, 0);
  const intensity = Math.sin(p * Math.PI);

  for (let i = 0; i < s2MoshBlocks.length; i++) {
    const b = s2MoshBlocks[i];
    const useTo = p > b.thresh;
    const src = useTo ? toCan : fromCan;

    const shiftX = Math.round(b.vx * intensity * (useTo ? 1 - p : p));
    const shiftY = Math.round(b.vy * intensity * 0.65);

    const sx = Math.max(0, Math.min(SW - b.bw, b.bx));
    const sy = Math.max(0, Math.min(SH - b.bh, b.by));
    const dx = sx + shiftX;
    const dy = sy + shiftY;

    try {
      outCtx.drawImage(src, sx, sy, b.bw, b.bh, dx, dy, b.bw, b.bh);
    } catch {
      // ignore clipping edge cases
    }

    if (intensity > 0.3 && (i + Math.floor(t * 28)) % 5 === 0) {
      pxRect(outCtx, dx, dy, b.bw, 1, i % 2 === 0 ? APAL.teal : APAL.amber);
      if (i % 3 === 0) {
        outCtx.fillStyle = APAL.inkDark;
        outCtx.font = '700 8px "JetBrains Mono", ui-monospace, monospace';
        outCtx.fillText(b.glyph, dx + 2, dy + 8);
      }
    }
  }

  for (let s = 0; s < 5; s++) {
    const sy = Math.floor((s * 43 + t * 180) % SH);
    const sh = 3 + (s % 3) * 3;
    const tx = Math.round(Math.sin(t * 45 + s) * 16 * intensity);
    try {
      outCtx.drawImage(p > 0.5 ? toCan : fromCan, 0, sy, SW, sh, tx, sy, SW, sh);
    } catch {
      // ignore
    }
  }
}
