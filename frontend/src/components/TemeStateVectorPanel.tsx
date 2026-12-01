import React from 'react';
import { Compass, Clock, ShieldCheck, AlertTriangle } from 'lucide-react';
import './TemeStateVectorPanel.css';

const R_E = 6378.135; // WGS-72 Equatorial Radius (km)
const MU = 398600.8;  // WGS-72 Gravitational Parameter (km^3/s^2)

export interface LiveSgp4State {
  time?: string;
  pos_teme?: [number, number, number] | number[];
  vel_teme?: [number, number, number] | number[];
  pos_itrf?: [number, number, number] | number[];
  lat?: number;
  lon?: number;
  alt_km?: number;
  speed_kms?: number;
  propagation_model?: string;
}

export interface TemeStateVectorPanelProps {
  noradId: string | number;
  name?: string;
  regime: string;
  a_km: number;
  alt_km: number;
  inc_deg: number | null;
  period_min: number;
  epoch?: string | null;
  ingestTimestamp?: string | null;
  stale?: boolean;
  ageDays?: number | null;
  freshnessStatus?: 'RECENT' | 'STALE' | 'FUTURE' | 'UNKNOWN';
  timeRad?: number; // Optional fallback orbital phase angle (rad)
  liveState?: LiveSgp4State | null; // Real SGP4 propagated state from visualizer
  propagationAvailable?: boolean;
}

export const TemeStateVectorPanel: React.FC<TemeStateVectorPanelProps> = ({
  noradId,
  regime,
  a_km,
  alt_km,
  inc_deg,
  period_min,
  epoch,
  ingestTimestamp,
  stale,
  ageDays,
  freshnessStatus,
  timeRad = 0,
  liveState,
  propagationAvailable = true,
}) => {
  const safeA = a_km > R_E ? a_km : R_E + Math.max(0, alt_km);
  const hasInc = inc_deg !== null && !isNaN(inc_deg);
  const incRad = hasInc ? (inc_deg! * Math.PI) / 180.0 : 0.0;
  const vOrbKms = Math.sqrt(MU / safeA);

  const fmtCoord = (n: number, decimals: number) => {
    const sign = n >= 0 ? '+' : '';
    return `${sign}${n.toLocaleString('en-US', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    })}`;
  };

  const isStale = freshnessStatus === 'STALE' || Boolean(stale || (ageDays !== null && ageDays !== undefined && ageDays > 7));
  const isFuture = freshnessStatus === 'FUTURE' || Boolean(ageDays !== null && ageDays !== undefined && ageDays < 0);

  // Determine active coordinates: prefer live SGP4 state if available
  let xTeme: number;
  let yTeme: number;
  let zTeme: number;
  let vxTeme: number;
  let vyTeme: number;
  let vzTeme: number;
  let latText: string;
  let isPropagatedSgp4 = false;

  if (liveState && liveState.pos_teme && liveState.pos_teme.length === 3) {
    xTeme = liveState.pos_teme[0];
    yTeme = liveState.pos_teme[1];
    zTeme = liveState.pos_teme[2];
    vxTeme = liveState.vel_teme?.[0] ?? 0;
    vyTeme = liveState.vel_teme?.[1] ?? 0;
    vzTeme = liveState.vel_teme?.[2] ?? 0;

    if (liveState.lat !== undefined && liveState.lon !== undefined) {
      const latDir = liveState.lat >= 0 ? 'N' : 'S';
      const lonDir = liveState.lon >= 0 ? 'E' : 'W';
      latText = `${Math.abs(liveState.lat).toFixed(2)}° ${latDir}, ${Math.abs(liveState.lon).toFixed(2)}° ${lonDir} (PEF/WGS-72)`;
    } else {
      const subLatDeg = Math.asin(Math.max(-1, Math.min(1, zTeme / safeA))) * (180 / Math.PI);
      const latDir = subLatDeg >= 0 ? 'N' : 'S';
      latText = `${Math.abs(subLatDeg).toFixed(2)}° ${latDir} (Geocentric)`;
    }
    isPropagatedSgp4 = true;
  } else {
    // Kinematic fallback
    const xOrb = safeA * Math.cos(timeRad);
    const yOrb = safeA * Math.sin(timeRad);
    xTeme = xOrb;
    yTeme = yOrb * Math.cos(incRad);
    zTeme = yOrb * Math.sin(incRad);

    const vxOrb = -vOrbKms * Math.sin(timeRad);
    const vyOrb = vOrbKms * Math.cos(timeRad);
    vxTeme = vxOrb;
    vyTeme = vyOrb * Math.cos(incRad);
    vzTeme = vyOrb * Math.sin(incRad);

    const subLatDeg = Math.asin(Math.max(-1, Math.min(1, zTeme / safeA))) * (180 / Math.PI);
    const latDir = subLatDeg >= 0 ? 'N' : 'S';
    latText = hasInc ? `${Math.abs(subLatDeg).toFixed(2)}° ${latDir} (Geocentric)` : '0.00° (Equatorial)';
  }

  const modelLabel = isPropagatedSgp4
    ? (liveState?.propagation_model || 'SGP4 / SDP4 (WGS-72)')
    : 'WGS-72 Brouwer Kinematics';

  return (
    <div className="teme-state-panel mono" aria-label="WGS-72 TEME State Vector Readout">
      <div className="teme-panel-header">
        <span className="teme-panel-title">
          <Compass size={13} className="text-cyan" />
          <span>WGS-72 TEME STATE VECTOR {isPropagatedSgp4 ? '· SGP4 PROPAGATED' : ''}</span>
        </span>
        <span className="teme-semi-tag">
          a = {safeA.toFixed(1)} KM ({(safeA / R_E).toFixed(2)} R_E)
        </span>
      </div>

      <div className="teme-vector-lines">
        <div className="teme-vec-row">
          <span className="teme-vec-lbl">r_TEME (km)</span>
          <span className="teme-vec-val">
            [ {fmtCoord(xTeme, 1)}, {fmtCoord(yTeme, 1)}, {fmtCoord(zTeme, 1)} ]
          </span>
        </div>

        <div className="teme-vec-row">
          <span className="teme-vec-lbl">v_TEME (km/s)</span>
          <span className="teme-vec-val">
            [ {fmtCoord(vxTeme, 3)}, {fmtCoord(vyTeme, 3)}, {fmtCoord(vzTeme, 3)} ]
          </span>
        </div>

        <div className="teme-vec-row">
          <span className="teme-vec-lbl">Sub-Sat Latitude</span>
          <span className="teme-vec-val cyan">
            {latText}
          </span>
        </div>

        {liveState?.alt_km !== undefined ? (
          <div className="teme-vec-row">
            <span className="teme-vec-lbl">Geodetic Altitude</span>
            <span className="teme-vec-val">
              {liveState.alt_km.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km (Ellipsoid)
            </span>
          </div>
        ) : (
          <div className="teme-vec-row">
            <span className="teme-vec-lbl">True Anomaly ν(t)</span>
            <span className="teme-vec-val">
              {((((timeRad * 180) / Math.PI) % 360 + 360) % 360).toFixed(1)}°
            </span>
          </div>
        )}
      </div>

      <div className="teme-provenance-strip">
        <div className="teme-prov-row">
          <span className="teme-prov-k">Reference Frame:</span>
          <span className="teme-prov-v">TEME (True Equator, Mean Equinox)</span>
        </div>
        <div className="teme-prov-row">
          <span className="teme-prov-k">Earth-Fixed Frame:</span>
          <span className="teme-prov-v">PEF (WGS-72 / IAU-82 GMST)</span>
        </div>
        <div className="teme-prov-row">
          <span className="teme-prov-k">Propagator Engine:</span>
          <span className="teme-prov-v text-cyan">{modelLabel}</span>
        </div>
        <div className="teme-prov-row">
          <span className="teme-prov-k">Element Epoch:</span>
          <span className="teme-prov-v">{epoch || 'Not available'}</span>
        </div>
        <div className="teme-prov-row">
          <span className="teme-prov-k">Data Freshness:</span>
          <span className={`teme-prov-v ${isStale || isFuture ? 'stale-warning' : 'nominal'}`}>
            {isStale ? (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                <AlertTriangle size={11} /> Stale ({ageDays !== null && ageDays !== undefined ? `${ageDays}d` : '>7d'} age)
              </span>
            ) : isFuture ? (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                <AlertTriangle size={11} /> Future-Dated Epoch ({typeof ageDays === 'number' ? `${Math.abs(ageDays)}d` : ''})
              </span>
            ) : freshnessStatus === 'UNKNOWN' ? (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                <AlertTriangle size={11} /> Unknown Epoch Age
              </span>
            ) : (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                <ShieldCheck size={11} /> Verified Epoch
              </span>
            )}
          </span>
        </div>
        <div className="teme-prov-row">
          <span className="teme-prov-k">Last Ingested:</span>
          <span className="teme-prov-v">{ingestTimestamp || 'Not recorded'}</span>
        </div>
        {liveState?.time && (
          <div className="teme-prov-row">
            <span className="teme-prov-k">Simulation UTC:</span>
            <span className="teme-prov-v" style={{ fontSize: '0.78rem' }}>{liveState.time}</span>
          </div>
        )}
        <div className="teme-prov-footnote">
          {isPropagatedSgp4
            ? '* Propagated via Vallado SGP4/SDP4 in WGS-72 TEME inertial frame with IAU-82 Greenwich rotation (PEF Earth-fixed approximation; polar motion EOP omitted).'
            : (hasInc
              ? `* Mean kinematics derived from Brouwer semi-major axis (i = ${inc_deg!.toFixed(2)}°).`
              : `* Inclination unlisted in source record; neutral equatorial reference plane assumed.`)}
        </div>
      </div>
    </div>
  );
};
