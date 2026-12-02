import React, { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Star,
  Orbit,
  Flame,
  Calendar,
  Layers,
  ShieldAlert,
  Compass,
  FileText,
  Clock,
  Globe,
  UploadCloud,
} from 'lucide-react';
import { PublicHeader } from '../components/PublicHeader';
import { PublicFooter } from '../components/PublicFooter';
import { OrbitalHistoryChart } from '../components/OrbitalHistoryChart';
import { ConformalForecastChart } from '../components/ConformalForecastChart';
import { OrbitalOrientationVisualizer } from '../components/OrbitalOrientationVisualizer';
import { TemeStateVectorPanel } from '../components/TemeStateVectorPanel';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Skeleton } from '../components/ui/Skeleton';
import { ErrorState } from '../components/ui/ErrorState';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useFleet } from '../context/FleetContext';
import { SatelliteDetail, AnomalyEvent } from '../types/models';
import { normalizeSatellite, formatModelPipelineLabel } from '../types/normalizedSatellite';
import './SatelliteProfilePage.css';

const RE_KM = 6378.135;
const MU = 398600.8;

type DossierTab = 'overview' | 'history' | 'forecast' | 'maneuvers' | 'sources';

const getAssetUrl = (assetPath: string) => `${import.meta.env.BASE_URL}${assetPath.replace(/^\//, '')}`;

function calculatePeriodMin(a_km: number | null | undefined): string {
  if (!a_km || a_km <= RE_KM) return '—';
  const periodSec = 2 * Math.PI * Math.sqrt(Math.pow(a_km, 3) / MU);
  return `${(periodSec / 60).toFixed(1)} min`;
}

function deduceOperatorAndType(name: string): { type: string; operator: string } {
  const upper = name.toUpperCase();
  if (upper.includes('STARLINK')) return { type: 'Communications', operator: 'SpaceX' };
  if (upper.includes('ONEWEB')) return { type: 'Communications', operator: 'OneWeb' };
  if (upper.includes('FLOCK') || upper.includes('SKYSAT') || upper.includes('PLANET'))
    return { type: 'Earth Observation', operator: 'Planet' };
  if (upper.includes('GLOBALSTAR') || upper.includes('IRIDIUM') || upper.includes('INTELSAT') || upper.includes('SES') || upper.includes('ABS'))
    return { type: 'Communications', operator: 'Commercial Comm' };
  if (upper.includes('GPS') || upper.includes('GLONASS') || upper.includes('GALILEO') || upper.includes('BEIDOU'))
    return { type: 'Navigation', operator: 'Civil/Nav' };
  if (upper.includes('NOAA') || upper.includes('METEOR') || upper.includes('GOES') || upper.includes('SENTINEL'))
    return { type: 'Earth Observation', operator: 'Meteorological' };
  return { type: 'Scientific / Research', operator: 'Space Agency' };
}

export const SatelliteProfilePage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { isLoading: authLoading, token } = useAuth();
  const { isWatchlisted, toggleWatchlist } = useFleet();

  const [satellite, setSatellite] = useState<SatelliteDetail | null>(null);
  const [activeTab, setActiveTab] = useState<DossierTab>('overview');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedEventIdx, setExpandedEventIdx] = useState<number | null>(null);
  const [orbitalPhase, setOrbitalPhase] = useState<number>(0);
  const [sgp4LiveState, setSgp4LiveState] = useState<any | null>(null);

  useEffect(() => {
    if (!id || authLoading) return;
    let isMounted = true;
    setIsLoading(true);
    setError(null);
    setSatellite(null);
    setExpandedEventIdx(null);
    setSgp4LiveState(null);

    api
      .getSatelliteDetail(id)
      .then((data) => {
        if (isMounted) {
          setSatellite(data);
          setIsLoading(false);
        }
      })
      .catch((err: any) => {
        if (isMounted) {
          setError(err?.message || `Failed to retrieve spacecraft record ${id}`);
          setIsLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [id, authLoading, token]);

  if (isLoading) {
    return (
      <div className="profile-page-wrapper">
        <PublicHeader theme="paper" />
        <main className="profile-main">
          <div className="profile-layout-container">
            <Skeleton height="2rem" width="30%" />
            <Skeleton height="4rem" width="70%" />
            <div className="profile-grid-skeleton">
              <Skeleton height="180px" />
              <Skeleton height="320px" />
            </div>
          </div>
        </main>
        <PublicFooter />
      </div>
    );
  }

  if (error || !satellite) {
    return (
      <div className="profile-page-wrapper">
        <PublicHeader theme="paper" />
        <main className="profile-main">
          <div className="profile-layout-container">
            <ErrorState
              title="Spacecraft Dossier Not Found"
              message={error || `Record '${id}' is not in the precomputed catalog.`}
              onRetry={() => navigate('/catalog')}
            />
            <div className="profile-back-row">
              <Link to="/catalog" className="back-link mono">
                <ArrowLeft size={16} /> Return to Satellite Catalogue
              </Link>
            </div>
          </div>
        </main>
        <PublicFooter />
      </div>
    );
  }

  const vm = normalizeSatellite(satellite);
  const isPrivateSpacecraft = Boolean(satellite.is_private || satellite.org_id);
  const noradStr = vm.noradId;
  const hasNoradId = Boolean(noradStr && noradStr !== '—' && noradStr !== 'null' && noradStr !== 'undefined');
  const watchlisted = hasNoradId ? isWatchlisted(noradStr) : false;
  const privateLabel = satellite.custom_id || satellite.id.slice(0, 8);

  const regimeVariant =
    vm.regime === 'LEO'
      ? 'regime-leo'
      : vm.regime === 'MEO'
      ? 'regime-meo'
      : vm.regime === 'GEO'
      ? 'regime-geo'
      : 'neutral';

  return (
    <div className="profile-page-wrapper">
      <PublicHeader theme="paper" />

      <main key={id} className="profile-main page-route-enter" role="main">
        <div className="profile-layout-container">
          <div className="profile-central-area">
            <div className="profile-back-bar mono">
              <Link to={isPrivateSpacecraft ? '/workspace/spacecraft' : '/catalog'} className="back-nav-link">
                <ArrowLeft size={14} /> {isPrivateSpacecraft ? 'Private Spacecraft' : 'Satellite Catalogue'}
              </Link>
              <span className="crumb-sep">/</span>
              <span>
                {isPrivateSpacecraft
                  ? `PROPRIETARY · ${privateLabel}`
                  : `NORAD ${vm.noradId}`}
              </span>
            </div>

            <header className="profile-dossier-masthead">
              <div className="dossier-title-and-actions">
                <div className="dossier-name-block">
                  <span className="dossier-norad-badge mono">
                    {isPrivateSpacecraft
                      ? `PROPRIETARY SPACECRAFT DOSSIER · ${privateLabel}${hasNoradId ? ` · NORAD ${vm.noradId}` : ''}`
                      : `SPACECRAFT DOSSIER · NORAD ${vm.noradId}`}
                  </span>
                  <h1 className="dossier-sat-name font-editorial">{vm.name}</h1>
                  <div className="dossier-pill-tags">
                    <Badge variant={regimeVariant}>
                      <Orbit size={11} className="badge-icon" /> {vm.regime}
                    </Badge>
                    <span className="tag-pill mono">{vm.type.toUpperCase()}</span>
                    <span className="tag-pill mono">{vm.operator.toUpperCase()}</span>
                    <Badge variant={vm.status === 'ok' || vm.status === 'active' ? 'ok' : 'unsupported'}>
                      {vm.status.toUpperCase()}
                    </Badge>
                  </div>
                </div>

                <div className="dossier-header-actions">
                  {isPrivateSpacecraft && (
                    <Button
                      variant="primary"
                      size="md"
                      onClick={() => navigate(`/workspace/operations?spacecraft=${satellite.id}`)}
                      icon={<UploadCloud size={15} />}
                    >
                      Upload Ephemeris
                    </Button>
                  )}
                  {(!isPrivateSpacecraft || hasNoradId) && (
                    <Button
                      variant={watchlisted ? 'secondary' : isPrivateSpacecraft ? 'outline' : 'primary'}
                      size="md"
                      onClick={() => toggleWatchlist(noradStr, vm.name)}
                      icon={<Star size={15} fill={watchlisted ? 'var(--color-signal-cyan)' : 'none'} />}
                      className="track-fleet-btn"
                    >
                      {watchlisted ? 'In Watchlist' : '+ Track / Add to Watchlist'}
                    </Button>
                  )}
                </div>
              </div>

              <div className="dossier-ledger-strip mono" aria-label="Spacecraft Summary Telemetry">
                <div className="dl-cell">
                  <span className="dl-label">MEAN ALTITUDE</span>
                  <span className="dl-value text-cyan">{vm.altKm.toFixed(1)} km</span>
                  <span className="dl-sub">{vm.regime} orbital regime</span>
                </div>
                <div className="dl-cell">
                  <span className="dl-label">INCLINATION</span>
                  <span className="dl-value">
                    {vm.incDeg !== null ? `${vm.incDeg.toFixed(2)}°` : 'Unlisted'}
                  </span>
                  <span className="dl-sub">{vm.type}</span>
                </div>
                <div className="dl-cell">
                  <span className="dl-label">ORBITAL PERIOD</span>
                  <span className="dl-value">{vm.periodStr}</span>
                  <span className="dl-sub">a = {vm.aKm.toFixed(1)} km</span>
                </div>
                <div className="dl-cell">
                  <span className="dl-label">LATEST EPOCH</span>
                  <span className="dl-value">{vm.elementEpoch || 'Unlisted'}</span>
                  <span className="dl-sub">{vm.events?.length || 0} detected maneuvers</span>
                </div>
              </div>
            </header>

            <div className="dossier-tabs-wrap">
              <nav className="dossier-nav-tabs" role="tablist" aria-label="Spacecraft dossier sections">
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'overview'}
                  className={`dossier-tab-btn mono ${activeTab === 'overview' ? 'active' : ''}`}
                  onClick={() => setActiveTab('overview')}
                >
                  Overview
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'history'}
                  className={`dossier-tab-btn mono ${activeTab === 'history' ? 'active' : ''}`}
                  onClick={() => setActiveTab('history')}
                >
                  Orbital History
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'forecast'}
                  className={`dossier-tab-btn mono ${activeTab === 'forecast' ? 'active' : ''}`}
                  onClick={() => setActiveTab('forecast')}
                >
                  Forecast
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'maneuvers'}
                  className={`dossier-tab-btn mono ${activeTab === 'maneuvers' ? 'active' : ''}`}
                  onClick={() => setActiveTab('maneuvers')}
                >
                  Maneuvers ({vm.events?.length || 0})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'sources'}
                  className={`dossier-tab-btn mono ${activeTab === 'sources' ? 'active' : ''}`}
                  onClick={() => setActiveTab('sources')}
                >
                  Data Sources
                </button>
              </nav>
            </div>

            {/* Overview tab */}
            {activeTab === 'overview' && (
              <div key="overview" className="dossier-tab-pane overview-pane section-panel-enter">
                <div className="overview-two-col-grid">
                  <div className="overview-info-col">
                    <div className="key-info-card">
                      <span className="card-kicker mono">Key Information</span>
                      <table className="key-info-table mono">
                        <tbody>
                          <tr>
                            <td className="ki-key">NORAD ID</td>
                            <td className="ki-val">{vm.noradId}</td>
                          </tr>
                          <tr>
                            <td className="ki-key">Name</td>
                            <td className="ki-val font-editorial">{vm.name}</td>
                          </tr>
                          <tr>
                            <td className="ki-key">Type</td>
                            <td className="ki-val">{vm.type}</td>
                          </tr>
                          <tr>
                            <td className="ki-key">Operator</td>
                            <td className="ki-val">{vm.operator}</td>
                          </tr>
                          <tr>
                            <td className="ki-key">Epoch / Observation</td>
                            <td className="ki-val">{vm.elementEpoch || 'Not available'}</td>
                          </tr>
                          <tr>
                            <td className="ki-key">Inclination</td>
                            <td className="ki-val">
                              {vm.incDeg !== null ? `${vm.incDeg.toFixed(2)}°` : 'Not available'}
                            </td>
                          </tr>
                          <tr>
                            <td className="ki-key">Period</td>
                            <td className="ki-val">{vm.periodStr}</td>
                          </tr>
                          <tr>
                            <td className="ki-key">Regime</td>
                            <td className="ki-val text-cyan font-bold">{vm.regime}</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>

                    <TemeStateVectorPanel
                      noradId={vm.noradId}
                      name={vm.name}
                      regime={vm.regime}
                      a_km={vm.aKm}
                      alt_km={vm.altKm}
                      inc_deg={vm.incDeg}
                      period_min={vm.periodMin}
                      epoch={vm.elementEpoch}
                      ingestTimestamp={vm.ingestTimestamp}
                      stale={vm.isStale}
                      ageDays={vm.epochAgeDays}
                      freshnessStatus={vm.freshnessStatus}
                      timeRad={orbitalPhase}
                      liveState={sgp4LiveState}
                    />
                  </div>

                  <div className="overview-visual-col">
                    <OrbitalOrientationVisualizer
                      noradId={vm.noradId}
                      satelliteId={satellite.id}
                      name={vm.name}
                      regime={vm.regime}
                      status={vm.status}
                      a_km={vm.aKm}
                      alt_km={vm.altKm}
                      inc_deg={vm.incDeg}
                      period_min={vm.periodMin}
                      onPhaseUpdate={setOrbitalPhase}
                      onStateUpdate={setSgp4LiveState}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Orbital history tab */}
            {activeTab === 'history' && (
              <div key="history" className="dossier-tab-pane section-panel-enter">
                <section className="profile-section" aria-label="Observed Ephemeris History">
                  <div className="section-title-row">
                    <h2 className="section-title font-editorial">Observed Ephemeris History</h2>
                    <span className="section-notes mono">Gap-preserving historical Brouwer mean trajectory</span>
                  </div>
                  <OrbitalHistoryChart history={satellite.history} metric="alt_km" />
                </section>
              </div>
            )}

            {/* Conformal forecast tab */}
            {activeTab === 'forecast' && (
              <div key="forecast" className="dossier-tab-pane section-panel-enter">
                <section className="profile-section" aria-label="Trajectory Forecasts">
                  <div className="section-title-row">
                    <h2 className="section-title font-editorial">Multi-Horizon Conformal Forecasts</h2>
                    <span className="section-notes mono">90% Marginal Coverage Intervals (+1d, +7d, +14d, +30d)</span>
                  </div>
                  <ConformalForecastChart
                    forecasts={vm.forecast}
                    lastObsDate={vm.elementEpoch || undefined}
                    notes={vm.notes}
                    supported={vm.status === 'ok' || vm.status === 'active'}
                    ageDays={vm.epochAgeDays}
                    stale={vm.isStale}
                    modelVersion={vm.modelVersion}
                  />
                </section>
              </div>
            )}

            {/* Maneuvers tab */}
            {activeTab === 'maneuvers' && (
              <div key="maneuvers" className="dossier-tab-pane section-panel-enter">
                <section className="profile-section" aria-label="Detected Maneuver Events">
                  <div className="section-title-row">
                    <h2 className="section-title font-editorial">Detected Maneuver Events</h2>
                    <span className="section-count-tag mono">
                      {vm.events.length} EVENTS IN SURVEILLANCE WINDOW
                    </span>
                  </div>

                  {vm.events.length === 0 ? (
                    <div className="events-empty-card mono">
                      No verified orbital maneuvers detected within the 120-day surveillance window.
                    </div>
                  ) : (
                    <div className="events-table-card">
                      <table className="profile-events-table">
                        <thead>
                          <tr className="mono">
                            <th scope="col">Event Kind</th>
                            <th scope="col">Event Date</th>
                            <th scope="col">Δa (km)</th>
                            <th scope="col">Δv (m/s)</th>
                            <th scope="col">Significance (z)</th>
                            <th scope="col">Status</th>
                            <th scope="col"><span className="sr-only">Inspect</span></th>
                          </tr>
                        </thead>
                        <tbody>
                          {vm.events.map((ev, i) => {
                            const isExpanded = expandedEventIdx === i;
                            return (
                              <React.Fragment key={i}>
                                <tr className={`event-row mono ${isExpanded ? 'event-row-expanded' : ''}`}>
                                  <td className="event-kind">
                                    <Flame size={14} className="text-cyan" /> {ev.kind.toUpperCase()}
                                  </td>
                                  <td>{ev.date}</td>
                                  <td className={ev.delta_a_km >= 0 ? 'text-ok' : 'text-danger'}>
                                    {ev.delta_a_km > 0 ? '+' : ''}{ev.delta_a_km.toFixed(2)} km
                                  </td>
                                  <td>{ev.dv_ms.toFixed(2)} m/s</td>
                                  <td>z = {ev.z.toFixed(1)}</td>
                                  <td>
                                    <Badge variant={ev.confirmed ? 'ok' : 'warning'}>
                                      {ev.confirmed ? 'CONFIRMED' : 'UNCONFIRMED'}
                                    </Badge>
                                  </td>
                                  <td>
                                    <button
                                      type="button"
                                      className={`inspect-event-btn ${isExpanded ? 'active' : ''}`}
                                      aria-expanded={isExpanded}
                                      onClick={() => setExpandedEventIdx(isExpanded ? null : i)}
                                    >
                                      {isExpanded ? 'Hide' : 'Details'}
                                    </button>
                                  </td>
                                </tr>
                                {isExpanded && (
                                  <tr className="event-detail-expansion-row mono">
                                    <td colSpan={7}>
                                      <div className="event-inline-detail-grid">
                                        <div className="eid-item">
                                          <span className="eid-k">DETECTION WINDOW</span>
                                          <span className="eid-v">
                                            {ev.prev_obs_date ? `${ev.prev_obs_date} → ${ev.date}` : ev.date}
                                          </span>
                                        </div>
                                        <div className="eid-item">
                                          <span className="eid-k">INCLINATION SHIFT (Δi)</span>
                                          <span className="eid-v">
                                            {ev.delta_inc_deg !== undefined && ev.delta_inc_deg !== 0
                                              ? `${ev.delta_inc_deg > 0 ? '+' : ''}${ev.delta_inc_deg.toFixed(4)}°`
                                              : '0.0000°'}
                                          </span>
                                        </div>
                                        <div className="eid-item">
                                          <span className="eid-k">ESTIMATED Δv</span>
                                          <span className="eid-v">{Math.abs(ev.dv_ms).toFixed(2)} m/s</span>
                                        </div>
                                        <div className="eid-item">
                                          <span className="eid-k">SIGNIFICANCE</span>
                                          <span className="eid-v">z = {ev.z.toFixed(2)}</span>
                                        </div>
                                        {ev.note && (
                                          <div className="eid-item eid-item-wide">
                                            <span className="eid-k">ANALYST NOTE</span>
                                            <span className="eid-v">{ev.note}</span>
                                          </div>
                                        )}
                                      </div>
                                    </td>
                                  </tr>
                                )}
                              </React.Fragment>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </div>
            )}

            {/* Data sources tab */}
            {activeTab === 'sources' && (
              <div key="sources" className="dossier-tab-pane section-panel-enter">
                <section className="profile-section" aria-label="Data Provenance & Scientific Methodology">
                  <h2 className="section-title font-editorial">Data Provenance &amp; Coordinate Conventions</h2>
                  <div className="provenance-grid mono">
                    <div className="provenance-item">
                      <span className="p-key">SOURCE EPHEMERIS</span>
                      <span className="p-val">Space-Track General Perturbations (TLE/GP)</span>
                    </div>
                    <div className="provenance-item">
                      <span className="p-key">COORDINATE FRAME</span>
                      <span className="p-val">True Equator Mean Equinox (TEME) / WGS-72</span>
                    </div>
                    <div className="provenance-item">
                      <span className="p-key">PROPAGATOR FORMULATION</span>
                      <span className="p-val">Brouwer Mean Elements with secular J2 &amp; drag</span>
                    </div>
                    <div className="provenance-item">
                      <span className="p-key">CALIBRATION METHOD</span>
                      <span className="p-val">Split-Conformal Inference (90% target coverage)</span>
                    </div>
                    <div className="provenance-item">
                      <span className="p-key">MODEL PIPELINE</span>
                      <span className="p-val">{formatModelPipelineLabel(satellite.model_version)}</span>
                    </div>
                    <div className="provenance-item">
                      <span className="p-key">ACCURACY LIMITATIONS</span>
                      <span className="p-val">Burns below ~0.10 m/s not detectable; TLE noise applies.</span>
                    </div>
                  </div>
                </section>
              </div>
            )}
          </div>
        </div>
      </main>

      <PublicFooter />
    </div>
  );
};
