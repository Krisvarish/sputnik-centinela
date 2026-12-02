import React, { useEffect, useState, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Satellite,
  Compass,
  Activity,
  Layers,
  ArrowRight,
  ArrowUpRight,
  ArrowDownRight,
  ChevronRight,
  Plus,
  Flame,
  LogIn,
} from 'lucide-react';
import { WorkspaceShell } from '../../components/WorkspaceShell';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Skeleton } from '../../components/ui/Skeleton';
import { useAuth } from '../../context/AuthContext';
import { useFleet } from '../../context/FleetContext';
import { api } from '../../services/api';
import {
  Organization,
  Spacecraft,
  AnomalyEvent,
  CatalogStats,
  CatalogSatelliteSummary,
} from '../../types/models';
import './WorkspacePages.css';

type EventFilter = 'all' | 'confirmed';

function formatOrbitalDelta(ev: AnomalyEvent): { text: string; tone: 'positive' | 'negative' | 'neutral' } {
  if (Math.abs(ev.delta_a_km) >= 0.01) {
    const sign = ev.delta_a_km > 0 ? '+' : '';
    return {
      text: `${sign}${ev.delta_a_km.toFixed(2)} km Δa`,
      tone: ev.delta_a_km >= 0 ? 'positive' : 'negative',
    };
  }
  if (Math.abs(ev.delta_inc_deg) >= 0.0001) {
    const sign = ev.delta_inc_deg > 0 ? '+' : '';
    return {
      text: `${sign}${ev.delta_inc_deg.toFixed(3)}° Δi`,
      tone: 'neutral',
    };
  }
  return { text: 'Orbital step', tone: 'neutral' };
}

function getEventKindMeta(kind: string): { label: string; tone: 'raise' | 'lower' | 'inc' } {
  const lower = kind.toLowerCase();
  if (lower.includes('raise')) return { label: 'ORBIT RAISE', tone: 'raise' };
  if (lower.includes('lower')) return { label: 'ORBIT LOWERING', tone: 'lower' };
  if (lower.includes('inc')) return { label: 'INCLINATION', tone: 'inc' };
  return { label: kind.toUpperCase(), tone: 'inc' };
}

function getRegimeVariant(regime?: string | null): 'regime-leo' | 'regime-meo' | 'regime-geo' | 'neutral' {
  if (regime === 'LEO') return 'regime-leo';
  if (regime === 'MEO') return 'regime-meo';
  if (regime === 'GEO') return 'regime-geo';
  return 'neutral';
}

export const MissionOverviewPage: React.FC = () => {
  const { user, profile, displayName } = useAuth();
  const { watchlistIds, count: fleetCount } = useFleet();
  const navigate = useNavigate();

  const welcomeOperatorName =
    displayName?.trim() ||
    profile?.display_name?.trim() ||
    (typeof user?.user_metadata?.display_name === 'string'
      ? user.user_metadata.display_name.trim()
      : '') ||
    user?.email?.split('@')[0] ||
    'Mission Operator';

  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [spacecraftList, setSpacecraftList] = useState<Spacecraft[]>([]);
  const [watchlistSatellites, setWatchlistSatellites] = useState<CatalogSatelliteSummary[]>([]);
  const [recentEvents, setRecentEvents] = useState<AnomalyEvent[]>([]);
  const [stats, setStats] = useState<CatalogStats | null>(null);
  const [eventFilter, setEventFilter] = useState<EventFilter>('all');
  const [isLoading, setIsLoading] = useState(true);

  const watchlistKey = useMemo(() => Array.from(watchlistIds).slice(0, 6).join(','), [watchlistIds]);
  const userKey = user?.id ?? (user ? 'signed-in' : 'anon');

  useEffect(() => {
    let isMounted = true;

    async function loadOverview() {
      try {
        const watchlistArray = watchlistKey ? watchlistKey.split(',') : [];
        const [orgsData, scData, evData, statsData, watchlistResults] = await Promise.all([
          user ? api.listOrganizations().catch(() => []) : Promise.resolve([]),
          user ? api.listSpacecraft().catch(() => []) : Promise.resolve([]),
          api.fetchEvents({ limit: 8 }).catch(() => []),
          api.fetchStats().catch(() => null),
          Promise.allSettled(watchlistArray.map((id) => api.getSatelliteDetail(id))),
        ]);

        if (!isMounted) return;

        setOrgs(orgsData);
        setSpacecraftList(scData);
        setRecentEvents(evData);
        if (statsData) setStats(statsData);

        const loadedWatchlist: CatalogSatelliteSummary[] = [];
        watchlistResults.forEach((res, idx) => {
          if (res.status === 'fulfilled' && res.value) {
            const d = res.value;
            loadedWatchlist.push({
              id: d.id,
              norad_id: parseInt(String(d.norad_id ?? ''), 10) || 0,
              name: d.name,
              regime: d.regime,
              status: d.status,
              last_a_km: d.last_a_km,
              last_alt_km: d.last_alt_km,
              last_inc_deg: d.last_inc_deg,
              n_events: d.events?.length || 0,
            });
          } else {
            const idVal = watchlistArray[idx];
            loadedWatchlist.push({
              id: idVal,
              norad_id: parseInt(idVal, 10) || 0,
              name: `NORAD ${idVal}`,
              regime: 'LEO',
              status: 'ok',
              n_events: 0,
            });
          }
        });
        setWatchlistSatellites(loadedWatchlist);
      } catch (err) {
        console.warn('Overview load warning:', err);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }

    loadOverview();
    return () => {
      isMounted = false;
    };
  }, [userKey, watchlistKey]);

  const filteredEvents = useMemo(() => {
    if (eventFilter === 'confirmed') {
      return recentEvents.filter((ev) => ev.confirmed);
    }
    return recentEvents;
  }, [recentEvents, eventFilter]);

  const confirmedCount = useMemo(
    () => recentEvents.filter((ev) => ev.confirmed).length,
    [recentEvents]
  );

  const totalCatalogEvents = stats?.total_events ?? recentEvents.length;
  const activeEventSatellites = stats?.satellites_with_events ?? null;

  return (
    <WorkspaceShell
      title="Mission Overview"
      actions={
        <div className="workspace-header-actions">
          {!user && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate('/signin')}
              icon={<LogIn size={14} />}
            >
              Sign In
            </Button>
          )}
          <Button
            variant="primary"
            size="sm"
            onClick={() => navigate('/workspace/spacecraft')}
            icon={<Plus size={14} />}
          >
            Register Spacecraft
          </Button>
        </div>
      }
    >
      <div className="workspace-overview-content">
        {/* Operator Welcome & Session Posture Banner */}
        <div className="overview-welcome-card">
          <div className="welcome-text-col">
            <span className="section-kicker mono">
              {user ? 'AUTHENTICATED CONSOLE' : 'LOCAL WORKSPACE PREVIEW'}
            </span>
            <h2 className="welcome-title font-editorial">
              Welcome, {welcomeOperatorName}
            </h2>
            <p className="welcome-subtitle">
              {user
                ? 'Sputnik Centinela workspace isolated under Supabase RLS security policies. Your fleet watchlists and private telemetry are protected by role-based authorization.'
                : 'Exploring workspace in local watchlist preview mode. Sign in to persist proprietary spacecraft registries, organization teams, and private ephemeris imports.'}
            </p>
          </div>
          <div className="welcome-meta-col mono">
            <div className="welcome-meta-item">
              <span className="k">SESSION POSTURE</span>
              <span className="v text-cyan">
                {user ? 'OPERATOR / RLS ACTIVE' : 'LOCAL PREVIEW'}
              </span>
            </div>
            <div className="welcome-meta-item">
              <span className="k">ORGANIZATIONS</span>
              <span className="v">
                {user
                  ? orgs.length > 0
                    ? `${orgs.length} (${orgs[0].name})`
                    : '0 TEAM(S)'
                  : 'SIGN IN REQUIRED'}
              </span>
            </div>
          </div>
        </div>

        {/* Atheneum Archival Status Ledger */}
        <div className="archival-ledger-panel">
          <div className="ledger-header-strip mono">
            <span className="ledger-idx">REG 04-A // ORBITAL ARCHIVE TELEMETRY LEDGER</span>
            <span className="ledger-status">
              <span className="status-dot-cyan" />
              {user ? 'RLS ISOLATION ACTIVE' : 'PUBLIC CATALOGUE FEED'}
            </span>
          </div>
          <div className="workspace-metrics-grid mono">
            <div className="workspace-metric-card" onClick={() => navigate('/workspace/fleet')}>
              <div className="m-header">
                <span className="m-label">[01] FLEET WATCHLIST</span>
                <Satellite size={15} className="text-cyan" />
              </div>
              <div className="m-value-row">
                <span className="m-value">{fleetCount}</span>
                <span className="m-badge">TRACKED</span>
              </div>
              <span className="m-caption text-muted">Curated operational spacecraft</span>
            </div>

            <div className="workspace-metric-card" onClick={() => navigate('/workspace/spacecraft')}>
              <div className="m-header">
                <span className="m-label">[02] PROPRIETARY ASSETS</span>
                <Compass size={15} className="text-cyan" />
              </div>
              <div className="m-value-row">
                <span className="m-value">{spacecraftList.length}</span>
                <span className="m-badge">REGISTERED</span>
              </div>
              <span className="m-caption text-muted">Organization sovereign fleet</span>
            </div>

            <div className="workspace-metric-card" onClick={() => navigate('/workspace/events')}>
              <div className="m-header">
                <span className="m-label">[03] DETECTED MANEUVERS</span>
                <Activity size={15} className="text-cyan" />
              </div>
              <div className="m-value-row">
                <span className="m-value">{totalCatalogEvents}</span>
                <span className="m-badge">OBSERVED</span>
              </div>
              <span className="m-caption text-muted">
                {activeEventSatellites !== null
                  ? `Across ${activeEventSatellites} active spacecraft`
                  : 'Recent orbital delta-v events'}
              </span>
            </div>

            <div className="workspace-metric-card ledger-static-card">
              <div className="m-header">
                <span className="m-label">[04] INFERENCE ENGINE</span>
                <Layers size={15} className="text-cyan" />
              </div>
              <div className="m-value-row">
                <span className="m-value">90%</span>
                <span className="m-badge badge-coverage">CONFORMAL</span>
              </div>
              <span className="m-caption text-muted">Brouwer-Lyddane calibrated bounds</span>
            </div>
          </div>
        </div>

        {/* Two-Column Console Panels: Fleet Roster + Structured Surveillance Feed */}
        <div className="overview-split-layout">
          {/* Left Column: Watchlist & Registered Spacecraft */}
          <section className="overview-section-panel" aria-label="Tracked Fleet & Spacecraft">
            <header className="panel-header-bar">
              <div className="panel-title-group">
                <span className="panel-eyebrow mono">FLEET ROSTER</span>
                <h3 className="panel-title font-editorial">Tracked &amp; Registered Spacecraft</h3>
              </div>
              <Link to="/workspace/fleet" className="panel-action-link mono">
                Manage Fleet <ArrowRight size={13} />
              </Link>
            </header>

            <div className="panel-body-list">
              {isLoading ? (
                <div className="panel-loading-stack">
                  <Skeleton height="56px" />
                  <Skeleton height="56px" />
                  <Skeleton height="56px" />
                </div>
              ) : watchlistSatellites.length === 0 && spacecraftList.length === 0 ? (
                <div className="panel-empty-state mono">
                  <p>No spacecraft tracked or registered yet.</p>
                  <div className="panel-empty-actions">
                    <Button variant="primary" size="sm" onClick={() => navigate('/catalog')}>
                      Browse Catalogue
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => navigate('/workspace/spacecraft')}
                    >
                      Register Asset
                    </Button>
                  </div>
                </div>
              ) : (
                <>
                  {watchlistSatellites.map((sat) => (
                    <Link
                      key={`wl-${sat.norad_id}`}
                      to={`/satellite/${sat.norad_id}`}
                      className="fleet-overview-row"
                    >
                      <div className="fo-main">
                        <div className="fo-name-line">
                          <span className="fo-name font-editorial">{sat.name}</span>
                          <Badge variant={getRegimeVariant(sat.regime)}>{sat.regime}</Badge>
                        </div>
                        <span className="fo-meta mono text-muted">
                          NORAD {sat.norad_id}
                          {sat.last_alt_km ? ` · ${sat.last_alt_km.toFixed(0)} km alt` : ''}
                        </span>
                      </div>
                      <div className="fo-right mono">
                        {sat.n_events > 0 ? (
                          <span className="fo-events-pill text-cyan">
                            <Flame size={12} /> {sat.n_events}
                          </span>
                        ) : (
                          <span className="fo-nominal text-muted">Nominal</span>
                        )}
                        <ChevronRight size={14} className="row-chevron" />
                      </div>
                    </Link>
                  ))}

                  {spacecraftList.slice(0, 4).map((sc) => (
                    <div
                      key={`sc-${sc.id}`}
                      className="fleet-overview-row fleet-overview-row-static"
                      onClick={() => navigate(`/satellite/${sc.id}`)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          navigate(`/satellite/${sc.id}`);
                        }
                      }}
                    >
                      <div className="fo-main">
                        <div className="fo-name-line">
                          <span className="fo-name font-editorial">{sc.name}</span>
                          <Badge variant={getRegimeVariant(sc.regime)}>{sc.regime || 'UNSET'}</Badge>
                        </div>
                        <span className="fo-meta mono text-muted">
                          PROPRIETARY · {sc.custom_id || `ID ${sc.id.slice(0, 8)}`}
                          {typeof sc.last_alt_km === 'number' ? ` · ${sc.last_alt_km.toFixed(0)} km alt` : ''}
                        </span>
                      </div>
                      <div className="fo-right mono">
                        <Badge variant="ok">{sc.status}</Badge>
                        <ChevronRight size={14} className="row-chevron" />
                      </div>
                    </div>
                  ))}
                </>
              )}
            </div>

            <footer className="panel-footer-bar mono">
              <span>
                {watchlistSatellites.length} watchlisted · {spacecraftList.length} proprietary
              </span>
              <Link to="/workspace/spacecraft" className="panel-footer-link">
                + Register spacecraft
              </Link>
            </footer>
          </section>

          {/* Right Column: Structured Recent Surveillance Events */}
          <section className="overview-section-panel" aria-label="Recent Surveillance Events">
            <header className="panel-header-bar">
              <div className="panel-title-group">
                <span className="panel-eyebrow mono">
                  SURVEILLANCE FEED · {confirmedCount} CONFIRMED OF {recentEvents.length} SHOWN
                </span>
                <h3 className="panel-title font-editorial">Recent Surveillance Events</h3>
              </div>

              <div className="panel-header-controls">
                <div className="event-filter-pills mono" role="group" aria-label="Filter recent events">
                  <button
                    type="button"
                    className={`ev-filter-pill ${eventFilter === 'all' ? 'active' : ''}`}
                    onClick={() => setEventFilter('all')}
                  >
                    All ({recentEvents.length})
                  </button>
                  <button
                    type="button"
                    className={`ev-filter-pill ${eventFilter === 'confirmed' ? 'active' : ''}`}
                    onClick={() => setEventFilter('confirmed')}
                  >
                    Confirmed ({confirmedCount})
                  </button>
                </div>
                <Link to="/workspace/events" className="panel-action-link mono">
                  All Events <ArrowRight size={13} />
                </Link>
              </div>
            </header>

            <div className="panel-body-list">
              {isLoading ? (
                <div className="panel-loading-stack">
                  <Skeleton height="68px" />
                  <Skeleton height="68px" />
                  <Skeleton height="68px" />
                </div>
              ) : filteredEvents.length === 0 ? (
                <div className="panel-empty-state mono">
                  {eventFilter === 'confirmed'
                    ? 'No confirmed maneuvers in the latest batch.'
                    : 'No recent surveillance events recorded.'}
                </div>
              ) : (
                <div className="surveillance-event-list">
                  {filteredEvents.map((ev, i) => {
                    const kindMeta = getEventKindMeta(ev.kind);
                    const delta = formatOrbitalDelta(ev);
                    const targetRoute = ev.norad_id
                      ? `/satellite/${ev.norad_id}`
                      : '/workspace/events';

                    return (
                      <Link
                        key={ev.id || `${ev.norad_id}-${ev.date}-${i}`}
                        to={targetRoute}
                        className={`surveillance-event-row tone-${kindMeta.tone}`}
                      >
                        <div className={`sev-icon-badge tone-${kindMeta.tone}`} aria-hidden="true">
                          {kindMeta.tone === 'raise' ? (
                            <ArrowUpRight size={15} />
                          ) : kindMeta.tone === 'lower' ? (
                            <ArrowDownRight size={15} />
                          ) : (
                            <Compass size={15} />
                          )}
                        </div>

                        <div className="sev-identity">
                          <div className="sev-top-line">
                            <span className="sev-sat-name font-editorial">
                              {ev.name || `NORAD ${ev.norad_id}`}
                            </span>
                            <span
                              className={`sev-status-mark mono ${ev.confirmed ? 'is-confirmed' : 'is-pending'}`}
                            >
                              {ev.confirmed ? 'CONFIRMED' : 'PENDING'}
                            </span>
                          </div>

                          <div className="sev-meta-line mono text-muted">
                            <span className="sev-kind-text">{kindMeta.label}</span>
                            {ev.regime && (
                              <>
                                <span className="sev-dot-sep" aria-hidden="true">·</span>
                                <span className={`sev-regime-code regime-${ev.regime.toLowerCase()}`}>
                                  {ev.regime}
                                </span>
                              </>
                            )}
                            {ev.norad_id && (
                              <>
                                <span className="sev-dot-sep" aria-hidden="true">·</span>
                                <span>NORAD {ev.norad_id}</span>
                              </>
                            )}
                            <span className="sev-dot-sep" aria-hidden="true">·</span>
                            <span className="sev-window">
                              {ev.prev_obs_date ? `${ev.prev_obs_date} → ${ev.date}` : ev.date}
                            </span>
                          </div>
                        </div>

                        <div className="sev-telemetry mono">
                          <span className={`sev-delta delta-${delta.tone}`}>{delta.text}</span>
                          <span className="sev-metrics text-muted">
                            Δv {Math.abs(ev.dv_ms).toFixed(2)} m/s · z = {ev.z.toFixed(1)}
                          </span>
                        </div>

                        <ChevronRight size={15} className="row-chevron" aria-hidden="true" />
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>

            <footer className="panel-footer-bar mono">
              <span>Space-Track GP detection window · Δv ≥ 0.10 m/s floor</span>
              <Link to="/workspace/events" className="panel-footer-link">
                Open full event log →
              </Link>
            </footer>
          </section>
        </div>
      </div>
    </WorkspaceShell>
  );
};
