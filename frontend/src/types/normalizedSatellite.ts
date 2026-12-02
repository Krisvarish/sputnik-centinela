import { SatelliteDetail, AnomalyEvent, SatelliteForecasts } from './models';

export const WGS72_RE_KM = 6378.135;
export const WGS72_MU_KM3_S2 = 398600.8;

export interface NormalizedSatelliteViewModel {
  id: string;
  noradId: string;
  name: string;
  regime: string;
  status: string;
  reason: string | null;
  aKm: number;
  altKm: number;
  incDeg: number | null;
  ecc: number | null;
  periodMin: number;
  periodStr: string;
  elementEpoch: string | null;
  ingestTimestamp: string | null;
  epochAgeDays: number | null;
  freshnessStatus: 'RECENT' | 'STALE' | 'FUTURE' | 'UNKNOWN';
  type: string;
  operator: string;
  events: AnomalyEvent[];
  forecast: SatelliteForecasts | null | undefined;
  notes: string[];
  modelVersion: string;
  isStale: boolean;
  raanDeg: number | null;
  argpDeg: number | null;
  meanAnomalyDeg: number | null;
  meanMotionRevDay: number | null;
  bstar: number | null;
  hasFullElements: boolean;
  omm: any | null;
}

export function deduceOperatorAndType(name: string): { type: string; operator: string } {
  const upper = name.toUpperCase();
  let type = 'Communications';
  let operator = 'Commercial Operator';

  if (upper.includes('STARLINK')) {
    type = 'Low-Earth Mega-Constellation';
    operator = 'SpaceX';
  } else if (upper.includes('ONEWEB')) {
    type = 'Broadband Constellation';
    operator = 'Eutelsat OneWeb';
  } else if (upper.includes('GPS') || upper.includes('NAVSTAR') || upper.includes('USA ')) {
    type = 'Positioning, Navigation & Timing';
    operator = 'United States Space Force';
  } else if (upper.includes('GALILEO')) {
    type = 'Civilian GNSS Navigation';
    operator = 'European Union (EUSPA)';
  } else if (upper.includes('BEIDOU')) {
    type = 'Navigation & Timing';
    operator = 'China National Space Admin';
  } else if (upper.includes('GLONASS') || upper.includes('COSMOS')) {
    type = 'Navigation / Surveillance';
    operator = 'Roscosmos';
  } else if (upper.includes('ISS') || upper.includes('ZARYA') || upper.includes('TIANGONG')) {
    type = 'Crewed Orbital Station';
    operator = 'International Space Station Partners';
  } else if (upper.includes('SENTINEL') || upper.includes('LANDSAT') || upper.includes('ALOS')) {
    type = 'Earth Observation / SAR';
    operator = 'Civil Space & Remote Sensing';
  } else if (upper.includes('AEHF') || upper.includes('WGS')) {
    type = 'Protected Military Satellite Communications';
    operator = 'USSF Space Systems Command';
  } else if (upper.includes('INTELSAT') || upper.includes('SES') || upper.includes('EUTELSAT') || upper.includes('ABS')) {
    type = 'Geostationary Telecommunications';
    operator = 'Commercial Fixed Satellite Operator';
  }

  return { type, operator };
}

/**
 * Format raw backend model_version identifiers for clean UI display without `-v3` clutter.
 */
export function formatModelName(version?: string | null): string {
  const raw = (version || '').trim();
  if (!raw || /^sputnik-centinela(?:-v\d+(?:\.\d+)?)?$/i.test(raw)) {
    return 'Sputnik Centinela';
  }
  return raw.replace(/-v\d+(?:\.\d+)?$/i, '');
}

/**
 * Format model pipeline description for the Data Provenance card.
 */
export function formatModelPipelineLabel(version?: string | null): string {
  const name = formatModelName(version);
  if (name === 'Sputnik Centinela') {
    return 'Sputnik Centinela (Brouwer + Gated GBDT + Split-Conformal)';
  }
  return name;
}

export function normalizeSatellite(sat: SatelliteDetail | any): NormalizedSatelliteViewModel {
  const noradId = String(sat.noradId ?? sat.norad_id ?? '—');
  const name = sat.name || 'Unknown Satellite';
  const regime = sat.regime || 'LEO';
  const status = sat.status || 'ok';
  const reason = sat.reason || null;

  const history = Array.isArray(sat.history) ? sat.history : [];
  const latestHist = history.length > 0 ? history[history.length - 1] : null;

  const rawA = sat.aKm ?? sat.last_a_km;
  const rawAlt = sat.altKm ?? sat.last_alt_km;
  const rawInc = sat.incDeg ?? sat.last_inc_deg;

  // Semi-major axis (a_km)
  let aKm: number;
  if (typeof rawA === 'number' && rawA > WGS72_RE_KM) {
    aKm = rawA;
  } else if (latestHist && typeof latestHist.a_km === 'number' && latestHist.a_km > WGS72_RE_KM) {
    aKm = latestHist.a_km;
  } else if (typeof rawAlt === 'number') {
    aKm = rawAlt + WGS72_RE_KM;
  } else {
    aKm = regime === 'GEO' ? 42164.17 : 7000.0;
  }

  // Mean altitude (alt_km = a - R_E)
  const altKm =
    typeof rawAlt === 'number'
      ? rawAlt
      : aKm - WGS72_RE_KM;

  // Inclination (inc_deg)
  let incDeg: number | null = null;
  if (typeof rawInc === 'number' && !isNaN(rawInc)) {
    incDeg = rawInc;
  } else if (latestHist && typeof latestHist.inc_deg === 'number' && !isNaN(latestHist.inc_deg)) {
    incDeg = latestHist.inc_deg;
  }

  // Eccentricity
  const ecc = typeof (sat.ecc ?? sat.last_ecc) === 'number' ? (sat.ecc ?? sat.last_ecc) : null;

  // Derived Keplerian Period
  const periodSec = 2 * Math.PI * Math.sqrt(Math.pow(aKm, 3) / WGS72_MU_KM3_S2);
  const periodMin = periodSec / 60;
  const periodStr = `${periodMin.toFixed(1)} min`;

  // Epochs and Freshness: prioritize true element epoch from OMM
  const omm = sat.omm || null;
  const elementEpoch =
    sat.elementEpoch ??
    omm?.epoch ??
    sat.last_obs ??
    sat.as_of ??
    (latestHist ? latestHist.date : null) ??
    null;
  const ingestTimestamp =
    sat.ingestTimestamp ?? omm?.ingested_at_utc ?? sat.as_of ?? null;

  let epochAgeDays: number | null = null;
  if (typeof sat.element_age_days === 'number') {
    epochAgeDays = sat.element_age_days;
  } else if (typeof sat.epochAgeDays === 'number') {
    epochAgeDays = sat.epochAgeDays;
  } else if (omm?.epoch) {
    // True element epoch from OMM: calculate live age from element epoch
    const epClean = omm.epoch.replace('Z', '+00:00').replace(' ', 'T');
    const epTime = new Date(epClean).getTime();
    if (!isNaN(epTime)) {
      epochAgeDays = Math.round(((Date.now() - epTime) / (1000 * 60 * 60 * 24)) * 10) / 10;
    }
  } else if (typeof sat.age_days === 'number') {
    // Legacy record without OMM: use declared snapshot age
    epochAgeDays = sat.age_days;
  } else if (elementEpoch) {
    const epClean = elementEpoch.replace('Z', '+00:00').replace(' ', 'T');
    const epTime = new Date(epClean).getTime();
    if (!isNaN(epTime)) {
      epochAgeDays = Math.round(((Date.now() - epTime) / (1000 * 60 * 60 * 24)) * 10) / 10;
    }
  }

  // Freshness definition (authoritative 7-day threshold):
  // FUTURE: epoch is in the future (< 0 days)
  // RECENT: epoch is 0..7 days old
  // STALE: epoch is > 7 days old
  // UNKNOWN: epoch is missing or invalid
  let freshnessStatus: 'RECENT' | 'STALE' | 'FUTURE' | 'UNKNOWN' = 'UNKNOWN';
  if (sat.freshness_status && ['RECENT', 'STALE', 'FUTURE', 'UNKNOWN'].includes(sat.freshness_status)) {
    freshnessStatus = sat.freshness_status;
  } else if (epochAgeDays !== null) {
    if (epochAgeDays < 0) {
      freshnessStatus = 'FUTURE';
    } else if (epochAgeDays <= 7.0) {
      freshnessStatus = 'RECENT';
    } else {
      freshnessStatus = 'STALE';
    }
  }

  const isStale = freshnessStatus === 'STALE' || Boolean(sat.stale || sat.isStale);

  const { type, operator } = deduceOperatorAndType(name);

  const raanDeg = typeof omm?.ra_of_asc_node === 'number' ? omm.ra_of_asc_node : (typeof sat.raan_deg === 'number' ? sat.raan_deg : null);
  const argpDeg = typeof omm?.arg_of_pericenter === 'number' ? omm.arg_of_pericenter : (typeof sat.argp_deg === 'number' ? sat.argp_deg : null);
  const meanAnomalyDeg = typeof omm?.mean_anomaly === 'number' ? omm.mean_anomaly : (typeof sat.mean_anomaly_deg === 'number' ? sat.mean_anomaly_deg : null);
  const meanMotionRevDay = typeof omm?.mean_motion === 'number' ? omm.mean_motion : (typeof sat.mean_motion === 'number' ? sat.mean_motion : null);
  const bstar = typeof omm?.bstar === 'number' ? omm.bstar : (typeof sat.bstar === 'number' ? sat.bstar : null);
  const hasFullElements = Boolean(omm && typeof omm.ra_of_asc_node === 'number' && typeof omm.arg_of_pericenter === 'number');

  return {
    id: String(sat.id || noradId),
    noradId,
    name,
    regime,
    status,
    reason,
    aKm,
    altKm,
    incDeg,
    ecc,
    periodMin,
    periodStr,
    elementEpoch,
    ingestTimestamp,
    epochAgeDays,
    freshnessStatus,
    type: sat.type || type,
    operator: sat.operator || operator,
    events: Array.isArray(sat.events) ? sat.events : [],
    forecast: sat.forecast || sat.forecasts || null,
    notes: Array.isArray(sat.notes) ? sat.notes : [],
    modelVersion: formatModelName(sat.model_version || sat.modelVersion),
    isStale,
    raanDeg,
    argpDeg,
    meanAnomalyDeg,
    meanMotionRevDay,
    bstar,
    hasFullElements,
    omm,
  };
}
