export type OrbitalRegime = 'LEO' | 'MEO' | 'GEO' | string;

export interface HistoryPoint {
  date: string;
  a_km: number;
  inc_deg: number;
}

export interface ConformalHorizon {
  point: number;
  baseline: number;
  baseline_name: string;
  ml_correction: number;
  ml_used: boolean;
  lo: number;
  hi: number;
}

export interface SatelliteForecasts {
  a_km?: Record<string, ConformalHorizon>;
  inc_deg?: Record<string, ConformalHorizon>;
}

export interface AnomalyEvent {
  id?: string;
  kind: string;
  z: number;
  confirmed: boolean;
  note: string;
  date: string;
  prev_obs_date?: string;
  delta_a_km: number;
  delta_inc_deg: number;
  dv_ms: number;
  norad_id?: string;
  name?: string;
  regime?: string;
  last_alt_km?: number;
  spacecraft_id?: string;
  review_state?: string;
}

export interface CatalogSatelliteSummary {
  id: string;
  norad_id: number;
  name: string;
  intl_designator?: string | null;
  regime: OrbitalRegime;
  status: string;
  last_a_km?: number | null;
  last_alt_km?: number | null;
  last_inc_deg?: number | null;
  n_events: number;
}

export interface SatelliteDetail {
  id: string;
  norad_id: string | number | null;
  name: string;
  custom_id?: string | null;
  org_id?: string;
  is_private?: boolean;
  regime: OrbitalRegime;
  status: string;
  reason?: string | null;
  as_of?: string;
  last_obs?: string;
  last_obs_date?: string;
  age_days?: number;
  stale?: boolean;
  last_a_km: number | null;
  last_alt_km: number | null;
  last_inc_deg: number | null;
  last_ecc: number | null;
  history: HistoryPoint[];
  events: AnomalyEvent[];
  forecast?: SatelliteForecasts | null;
  notes?: string[];
  model_version?: string;
}

export interface CatalogStats {
  total_satellites: number;
  regimes: Record<string, number>;
  status: Record<string, number>;
  satellites_with_events: number;
  total_events: number;
  model_version: string;
  generated_utc: string;
  evaluation?: {
    split?: string;
    leo_altitude_skill_vs_persistence?: Record<string, string>;
    leo_altitude_ml_7d?: string;
    geo_inclination_skill_vs_persistence?: Record<string, string>;
    no_method_beat_persistence?: string[];
    event_recall_injected?: string;
  };
  limitations?: string;
}

export interface CatalogMeta {
  limitations: string;
  evaluation: Record<string, any>;
  generated_utc: string;
  n_satellites: number;
  model_version: string;
}

export interface TleValidationResult {
  valid: boolean;
  name?: string;
  norad_id?: string | number;
  intl_designator?: string;
  intl_desig?: string;
  epoch?: string;
  regime?: string;
  a_km?: number;
  alt_km?: number;
  inc_deg?: number;
  ecc?: number;
  raan_deg?: number;
  argp_deg?: number;
  mean_anomaly_deg?: number;
  mean_motion_rev_day?: number;
  bstar?: number;
  status?: string;
  notes?: string[];
  error?: string;
  errors?: string[];
}

export interface Organization {
  id: string;
  name: string;
  slug: string;
  created_at: string;
  created_by?: string;
}

export interface OrgMembership {
  id: string;
  org_id: string;
  user_id: string;
  role: 'owner' | 'operator' | 'viewer';
  status: string;
  created_at: string;
}

export interface Spacecraft {
  id: string;
  org_id: string;
  name: string;
  custom_id?: string | null;
  norad_id?: number | null;
  regime?: string | null;
  status: string;
  description?: string | null;
  last_a_km?: number | null;
  last_alt_km?: number | null;
  last_inc_deg?: number | null;
  last_ecc?: number | null;
  last_obs_date?: string | null;
  created_at: string;
  updated_at?: string;
}

export interface FleetItem {
  id: string;
  user_id?: string;
  org_id?: string;
  catalog_satellite_id?: string | null;
  spacecraft_id?: string | null;
  satellite?: CatalogSatelliteSummary | null;
  spacecraft?: Spacecraft | null;
  notes?: string | null;
  created_at: string;
}

export interface DataImport {
  id: string;
  org_id: string;
  spacecraft_id: string;
  storage_key: string;
  original_filename: string;
  file_size_bytes: number;
  declared_format: string;
  detected_format?: string | null;
  status: 'pending' | 'processing' | 'succeeded' | 'partially_succeeded' | 'failed' | 'cancelled';
  error_message?: string | null;
  submitted_at: string;
  processed_at?: string | null;
  validation_summary?: Record<string, any> | null;
}

export interface UserProfile {
  id: string;
  email?: string | null;
  display_name: string;
  avatar_url?: string | null;
  preferences?: Record<string, any>;
  created_at?: string;
  updated_at?: string;
}
