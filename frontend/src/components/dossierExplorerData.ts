export interface ManeuverMarker {
  x: number;
  dotX: number;
  dotY: number;
  label: string;
}

export interface DossierSpecimen {
  id: string;
  tabLabel: string;
  norad: string;
  name: string;
  regime: string;
  inc: string;
  period: string;
  storyTitle: string;
  storyDesc: string;
  sheetMetaPrefix: string;
  sheetMetaDesignator: string;
  sheetMetaSuffix: string;
  statusPill: string;
  alt: string;
  drag: string;
  burn: string;
  ci: string;
  burnBadge: string;
  yTop: string;
  yBot: string;
  curve: string;
  forecastLine: string;
  forecastFan: string;
  b1?: ManeuverMarker;
  b2?: ManeuverMarker;
  nowY: number;
  tle: string;
  cov: string;
  isDataVoid?: boolean;
}

export const DOSSIER_SPECIMENS: DossierSpecimen[] = [
  {
    id: 'starlink-48274',
    tabLabel: '#1 48274 · STARLINK',
    norad: '48274',
    name: 'STARLINK-31527',
    regime: 'LEO',
    inc: '53.2°',
    period: '95.1 min',
    storyTitle: 'ORBITAL STORY // SHELL 1',
    storyDesc: 'Autonomous Hall-effect krypton ion station-keeping at 540.4 km.',
    sheetMetaPrefix: 'DOSSIER SPECIMEN // ',
    sheetMetaDesignator: '2021-044A',
    sheetMetaSuffix: ' · SPACECRAFT BUS & EPHEMERIS',
    statusPill: 'ACTIVE · TRACKED',
    alt: '540.4 KM',
    drag: '1.04e-4',
    burn: '+1.42 M/S',
    ci: '±0.18 KM',
    burnBadge: '⚡ 2 MANEUVERS FLAGGED',
    yTop: '541.5 km',
    yBot: '539.0 km',
    curve: '0,48 40,52 80,56 120,61 150,65 155,26 195,31 240,37 285,44 290,22 330,26 365,30',
    forecastLine: '365,30 412,31 460,33',
    forecastFan: '365,30 460,14 460,48 365,30',
    b1: { x: 150, dotX: 155, dotY: 26, label: 'OCT 14 · +1.42 m/s' },
    b2: { x: 285, dotX: 290, dotY: 22, label: 'OCT 29 · +0.88 m/s' },
    nowY: 30,
    tle: 'TLE // 1 48274U 21044A 26308.59871528 .00001482 00000-0 10412-3 0 9994',
    cov: 'EMPIRICAL COVERAGE: 90.2%',
  },
  {
    id: 'iss-25544',
    tabLabel: '#2 25544 · ISS (ZARYA)',
    norad: '25544',
    name: 'ISS (ZARYA)',
    regime: 'LEO',
    inc: '51.6°',
    period: '92.9 min',
    storyTitle: 'ORBITAL STORY // CREWED OUTPOST',
    storyDesc: 'Continuous atmospheric drag decay countered by Progress MS reboosts.',
    sheetMetaPrefix: 'DOSSIER SPECIMEN // ',
    sheetMetaDesignator: '1998-067A',
    sheetMetaSuffix: ' · INTEGRATED TRUSS & EPHEMERIS',
    statusPill: 'CREWED · HIGH DRAG',
    alt: '418.4 KM',
    drag: '2.96e-4',
    burn: '+2.15 M/S',
    ci: '±0.24 KM',
    burnBadge: '⚡ 2 PROGRESS REBOOSTS',
    yTop: '420.5 km',
    yBot: '415.0 km',
    curve: '0,28 45,39 90,52 135,68 140,18 190,32 235,47 275,64 280,20 325,31 365,42',
    forecastLine: '365,42 412,53 460,65',
    forecastFan: '365,42 460,46 460,78 365,42',
    b1: { x: 135, dotX: 140, dotY: 18, label: 'OCT 06 · +1.85 m/s' },
    b2: { x: 275, dotX: 280, dotY: 20, label: 'OCT 24 · +2.15 m/s' },
    nowY: 42,
    tle: 'TLE // 1 25544U 98067A 26308.41109214 .00016717 00000-0 29611-3 0 9998',
    cov: 'EMPIRICAL COVERAGE: 90.5%',
  },
  {
    id: 'cosmos-53807',
    tabLabel: '#3 53807 · COSMOS-2558',
    norad: '53807',
    name: 'COSMOS-2558',
    regime: 'SSO',
    inc: '97.3°',
    period: '93.6 min',
    storyTitle: 'ORBITAL STORY // CO-ORBITAL INSPECTOR',
    storyDesc: 'Sun-synchronous plane-matching & phasing burns near USA-326.',
    sheetMetaPrefix: 'DOSSIER SPECIMEN // ',
    sheetMetaDesignator: '2022-089A',
    sheetMetaSuffix: ' · INSPECTOR BUS & EPHEMERIS',
    statusPill: 'MANEUVERING · SSO',
    alt: '447.8 KM',
    drag: '8.12e-5',
    burn: '+3.64 M/S',
    ci: '±0.31 KM',
    burnBadge: '⚡ 2 PHASING BURNS',
    yTop: '452.0 km',
    yBot: '438.0 km',
    curve: '0,64 55,65 110,66 115,42 175,43 230,44 235,20 300,21 365,22',
    forecastLine: '365,22 412,23 460,24',
    forecastFan: '365,22 460,8 460,39 365,22',
    b1: { x: 110, dotX: 115, dotY: 42, label: 'OCT 11 · +2.40 m/s' },
    b2: { x: 230, dotX: 235, dotY: 20, label: 'OCT 27 · +3.64 m/s' },
    nowY: 22,
    tle: 'TLE // 1 53807U 22089A 26308.77120411 .00004190 00000-0 81204-4 0 9992',
    cov: 'EMPIRICAL COVERAGE: 89.9%',
  },
  {
    id: 'beidou-38774',
    tabLabel: '#4 38774 · BEIDOU-14',
    norad: '38774',
    name: 'BEIDOU 14',
    regime: 'MEO',
    inc: '56.5°',
    period: '773.1 min',
    storyTitle: 'ORBITAL STORY // NAVIGATION SPACECRAFT',
    storyDesc: 'Navigation & Timing constellation satellite. Complete SGP4/OMM mean elements are currently unverified in public telemetry feeds.',
    sheetMetaPrefix: 'DOSSIER SPECIMEN // ',
    sheetMetaDesignator: '2012-050A',
    sheetMetaSuffix: ' · INSUFFICIENT TELEMETRY DATA',
    statusPill: 'UNVERIFIED · DATA VOID',
    alt: '21,526 KM',
    drag: 'UNAVAILABLE',
    burn: 'UNKNOWN',
    ci: 'INSUFFICIENT DATA',
    burnBadge: '⚠️ INSUFFICIENT TELEMETRY',
    yTop: '27,904 km',
    yBot: '21,500 km',
    curve: '0,42 90,42 180,42 270,42 365,42',
    forecastLine: '365,42 460,42',
    forecastFan: '365,42 460,25 460,60 365,42',
    nowY: 42,
    tle: 'STATUS // TELEMETRY LINK LOSS · OMM GP RECORD VOID · SGP4 SUSPENDED',
    cov: 'EMPIRICAL COVERAGE: INSUFFICIENT DATA',
    isDataVoid: true,
  },
];
