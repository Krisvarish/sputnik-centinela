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
  PanelRightOpen,
  PanelRightClose,
  Compass,
  FileText,
  Clock,
  Globe,
} from 'lucide-react';
import { PublicHeader } from '../components/PublicHeader';
import { PublicFooter } from '../components/PublicFooter';
import { OrbitalHistoryChart } from '../components/OrbitalHistoryChart';
import { ConformalForecastChart } from '../components/ConformalForecastChart';
import { ContextInspector } from '../components/ContextInspector';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Skeleton } from '../components/ui/Skeleton';
import { ErrorState } from '../components/ui/ErrorState';
import { api } from '../services/api';
import { useFleet } from '../context/FleetContext';
import { SatelliteDetail, AnomalyEvent } from '../types/models';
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
  const { isWatchlisted, toggleWatchlist } = useFleet();

  const [satellite, setSatellite] = useState<SatelliteDetail | null>(null);
  const [activeTab, setActiveTab] = useState<DossierTab>('overview');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [inspectorOpen, setInspectorOpen] = useState<boolean>(false);
  const [selectedEvent, setSelectedEvent] = useState<AnomalyEvent | null>(null);

  useEffect(() => {
    if (!id) return;
    let isMounted = true;
    setIsLoading(true);
    setError(null);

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
  }, [id]);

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

  const noradStr = String(satellite.norad_id);
  const watchlisted = isWatchlisted(noradStr);
  const { type, operator } = deduceOperatorAndType(satellite.name);
  const periodStr = calculatePeriodMin(satellite.last_a_km);
  const altitudeKm =
    satellite.last_alt_km !== null && satellite.last_alt_km !== undefined
      ? satellite.last_alt_km
      : satellite.last_a_km - RE_KM;

  const regimeVariant =
    satellite.regime === 'LEO'
      ? 'regime-leo'
      : satellite.regime === 'MEO'
      ? 'regime-meo'
      : satellite.regime === 'GEO'
      ? 'regime-geo'
      : 'neutral';

  return (
    <div className="profile-page-wrapper">
      <PublicHeader theme="paper" />

      <main className="profile-main" role="main">
        <div className="profile-layout-container">
          <div className="profile-central-area">
            {/* Back link */}
            <div className="profile-back-bar">
              <Link to="/catalog" className="back-nav-link mono">
                <ArrowLeft size={15} /> Back to catalogue
              </Link>
            </div>

            {/* Spacecraft Dossier Header (Matching Concept Board) */}
            <header className="profile-dossier-masthead">
              <div className="dossier-id-row">
                <span className="dossier-norad-badge mono">NORAD {satellite.norad_id}</span>
              </div>

              <div className="dossier-title-and-actions">
                <div className="dossier-name-block">
                  <h1 className="dossier-sat-name font-editorial">{satellite.name}</h1>
                  <div className="dossier-pill-tags">
                    <Badge variant={regimeVariant}>
                      <Orbit size={11} className="badge-icon" /> {satellite.regime}
                    </Badge>
                    <span className="tag-pill mono">{type.toUpperCase()}</span>
                    <span className="tag-pill mono">{operator.toUpperCase()}</span>
                    <Badge variant={satellite.status === 'ok' ? 'ok' : 'unsupported'}>
                      {satellite.status.toUpperCase()}
                    </Badge>
                  </div>
                </div>

                <div className="dossier-header-actions">
                  <Button
                    variant={watchlisted ? 'secondary' : 'primary'}
                    size="md"
                    onClick={() => toggleWatchlist(noradStr, satellite.name)}
                    icon={<Star size={15} fill={watchlisted ? 'var(--color-signal-cyan)' : 'none'} />}
                    className="track-fleet-btn"
                  >
                    {watchlisted ? 'In Watchlist' : '+ Track / Add to Watchlist'}
                  </Button>

                  <Button
                    variant="outline"
                    size="md"
                    onClick={() => setInspectorOpen(!inspectorOpen)}
                    icon={inspectorOpen ? <PanelRightClose size={15} /> : <PanelRightOpen size={15} />}
                  >
                    {inspectorOpen ? 'Hide Inspector' : 'Inspector'}
                  </Button>
                </div>
              </div>
            </header>

            {/* Dossier Tabs (Overview, Orbital History, Forecast, Maneuvers, Data Sources) */}
            <nav className="dossier-nav-tabs" role="tablist" aria-label="Spacecraft dossier sections">
              <button
                role="tab"
                aria-selected={activeTab === 'overview'}
                className={`dossier-tab-btn mono ${activeTab === 'overview' ? 'active' : ''}`}
                onClick={() => setActiveTab('overview')}
              >
                Overview
              </button>
              <button
                role="tab"
                aria-selected={activeTab === 'history'}
                className={`dossier-tab-btn mono ${activeTab === 'history' ? 'active' : ''}`}
                onClick={() => setActiveTab('history')}
              >
                Orbital History
              </button>
              <button
                role="tab"
                aria-selected={activeTab === 'forecast'}
                className={`dossier-tab-btn mono ${activeTab === 'forecast' ? 'active' : ''}`}
                onClick={() => setActiveTab('forecast')}
              >
                Forecast
              </button>
              <button
                role="tab"
                aria-selected={activeTab === 'maneuvers'}
                className={`dossier-tab-btn mono ${activeTab === 'maneuvers' ? 'active' : ''}`}
                onClick={() => setActiveTab('maneuvers')}
              >
                Maneuvers ({satellite.events?.length || 0})
              </button>
              <button
                role="tab"
                aria-selected={activeTab === 'sources'}
                className={`dossier-tab-btn mono ${activeTab === 'sources' ? 'active' : ''}`}
                onClick={() => setActiveTab('sources')}
              >
                Data Sources
              </button>
            </nav>

            {/* Tab 1: OVERVIEW COMPOSITION (Matching Concept Board middle-right panel) */}
            {activeTab === 'overview' && (
              <div className="dossier-tab-pane overview-pane">
                <div className="overview-two-col-grid">
                  {/* Left Column: Key Information Table + Satellite Image Card */}
                  <div className="overview-info-col">
                    <div className="key-info-card">
                      <span className="card-kicker mono">Key Information</span>
                      <table className="key-info-table mono">
                        <tbody>
                          <tr>
                            <td className="ki-key">NORAD ID</td>
                            <td className="ki-val">{satellite.norad_id}</td>
                          </tr>
                          <tr>
                            <td className="ki-key">Name</td>
                            <td className="ki-val font-editorial">{satellite.name}</td>
                          </tr>
                          <tr>
                            <td className="ki-key">Type</td>
                            <td className="ki-val">{type}</td>
                          </tr>
                          <tr>
                            <td className="ki-key">Operator</td>
                            <td className="ki-val">{operator}</td>
                          </tr>
                          <tr>
                            <td className="ki-key">Epoch / Observation</td>
                            <td className="ki-val">{satellite.last_obs || satellite.as_of || '2026-10-03'}</td>
                          </tr>
                          <tr>
                            <td className="ki-key">Inclination</td>
                            <td className="ki-val">
                              {satellite.last_inc_deg !== null ? `${satellite.last_inc_deg.toFixed(2)}°` : '—'}
                            </td>
                          </tr>
                          <tr>
                            <td className="ki-key">Period</td>
                            <td className="ki-val">{periodStr}</td>
                          </tr>
                          <tr>
                            <td className="ki-key">Regime</td>
                            <td className="ki-val text-cyan font-bold">{satellite.regime}</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>

                    {/* Satellite Photo Card from concept board */}
                    <div className="satellite-photo-card">
                      <img
                        src={getAssetUrl('assets/profile_satellite_photo.png')}
                        alt={`${satellite.name} remote-sensing orbital bus rendering`}
                        className="sat-photo-img"
                      />
                    </div>
                  </div>

                  {/* Right Column: Wireframe Geodetic Globe & Quick Telemetry HUD */}
                  <div className="overview-visual-col">
                    <div className="globe-telemetry-card">
                      <div className="globe-header mono">
                        <span>ORBITAL ORIENTATION</span>
                        <span className="text-cyan">WGS-72 TEME</span>
                      </div>

                      <div className="globe-graphic-stage">
                        <img
                          src={getAssetUrl('assets/profile_orbit_globe.png')}
                          alt="Geodetic Earth globe with orbital trajectory ring"
                          className="globe-img"
                        />
                      </div>

                      <div className="quick-telemetry-metrics mono">
                        <div className="q-metric-item">
                          <span className="qm-label">Altitude</span>
                          <span className="qm-val text-cyan">
                            {altitudeKm !== null ? `${altitudeKm.toFixed(1)} km` : '—'}
                          </span>
                        </div>
                        <div className="q-metric-item">
                          <span className="qm-label">Inclination</span>
                          <span className="qm-val">
                            {satellite.last_inc_deg !== null ? `${satellite.last_inc_deg.toFixed(2)}°` : '—'}
                          </span>
                        </div>
                        <div className="q-metric-item">
                          <span className="qm-label">Period</span>
                          <span className="qm-val">{periodStr}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Tab 2: ORBITAL HISTORY */}
            {activeTab === 'history' && (
              <div className="dossier-tab-pane">
                <section className="profile-section" aria-label="Observed Ephemeris History">
                  <div className="section-title-row">
                    <h2 className="section-title font-editorial">Observed Ephemeris History</h2>
                    <span className="section-notes mono">Gap-preserving historical Brouwer mean trajectory</span>
                  </div>
                  <OrbitalHistoryChart history={satellite.history} metric="alt_km" />
                </section>
              </div>
            )}

            {/* Tab 3: CONFORMAL FORECAST */}
            {activeTab === 'forecast' && (
              <div className="dossier-tab-pane">
                <section className="profile-section" aria-label="Trajectory Forecasts">
                  <div className="section-title-row">
                    <h2 className="section-title font-editorial">Multi-Horizon Conformal Forecasts</h2>
                    <span className="section-notes mono">90% Marginal Coverage Intervals (+1d, +7d, +14d, +30d)</span>
                  </div>
                  <ConformalForecastChart
                    forecasts={satellite.forecast}
                    lastObsDate={satellite.last_obs || satellite.as_of}
                    notes={satellite.notes}
                    supported={satellite.status === 'ok'}
                  />
                </section>
              </div>
            )}

            {/* Tab 4: MANEUVERS */}
            {activeTab === 'maneuvers' && (
              <div className="dossier-tab-pane">
                <section className="profile-section" aria-label="Detected Maneuver Events">
                  <div className="section-title-row">
                    <h2 className="section-title font-editorial">Detected Maneuver Events</h2>
                    <span className="section-count-tag mono">
                      {satellite.events.length} EVENTS IN SURVEILLANCE WINDOW
                    </span>
                  </div>

                  {satellite.events.length === 0 ? (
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
                          {satellite.events.map((ev, i) => (
                            <tr key={i} className="event-row mono">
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
                                  className="inspect-event-btn"
                                  onClick={() => {
                                    setSelectedEvent(ev);
                                    setInspectorOpen(true);
                                  }}
                                >
                                  Details
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </div>
            )}

            {/* Tab 5: DATA SOURCES */}
            {activeTab === 'sources' && (
              <div className="dossier-tab-pane">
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
                      <span className="p-val">{satellite.model_version || 'sputnik-centinela-v3'}</span>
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

          {/* Right Context Inspector */}
          <ContextInspector
            isOpen={inspectorOpen}
            onClose={() => setInspectorOpen(false)}
            satellite={satellite}
            selectedEvent={selectedEvent}
          />
        </div>
      </main>

      <PublicFooter />
    </div>
  );
};
