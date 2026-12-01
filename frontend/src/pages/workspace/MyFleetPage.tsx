import React, { useEffect, useState, useMemo } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Satellite,
  Download,
  Trash2,
  ExternalLink,
  Plus,
  Flame,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  ArrowDownRight,
  Compass,
  Activity,
  UploadCloud,
  ShieldCheck,
  ChevronRight,
  Search,
  ServerOff,
} from 'lucide-react';
import { WorkspaceShell } from '../../components/WorkspaceShell';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Skeleton } from '../../components/ui/Skeleton';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import { useAuth } from '../../context/AuthContext';
import { useFleet } from '../../context/FleetContext';
import { api } from '../../services/api';
import { fetchRuntimeConfig } from '../../services/config';
import { AnomalyEvent, SatelliteDetail, Spacecraft } from '../../types/models';
import './WorkspacePages.css';

type WorkspaceTab = 'overview' | 'spacecraft' | 'events' | 'imports';
type EventFilter = 'all' | 'confirmed';
type RegimeFilter = 'ALL' | 'LEO' | 'MEO' | 'GEO';

interface FleetSatelliteRecord {
  id: string;
  norad_id: number;
  name: string;
  regime: string;
  status: string;
  last_a_km?: number | null;
  last_alt_km?: number | null;
  last_inc_deg?: number | null;
  last_obs?: string;
  age_days?: number;
  stale?: boolean;
  n_events: number;
  events: AnomalyEvent[];
}

interface FleetEventRecord extends AnomalyEvent {
  norad_id: string;
  name: string;
  regime: string;
}

const VALID_TABS: WorkspaceTab[] = ['overview', 'spacecraft', 'events', 'imports'];

function deduceType(name: string): string {
  const upper = name.toUpperCase();
  if (
    upper.includes('STARLINK') ||
    upper.includes('ONEWEB') ||
    upper.includes('GLOBALSTAR') ||
    upper.includes('INTELSAT') ||
    upper.includes('TURKSAT') ||
    upper.includes('ABS')
  ) {
    return 'Comm';
  }
  if (
    upper.includes('FLOCK') ||
    upper.includes('SKYSAT') ||
    upper.includes('PLANET') ||
    upper.includes('ALOS') ||
    upper.includes('LANDSAT')
  ) {
    return 'Earth Obs';
  }
  if (upper.includes('GPS') || upper.includes('GLONASS') || upper.includes('GALILEO') || upper.includes('BEIDOU')) {
    return 'Nav';
  }
  return 'Scientific';
}

function getRegimeVariant(regime?: string | null): 'regime-leo' | 'regime-meo' | 'regime-geo' | 'neutral' {
  if (regime === 'LEO') return 'regime-leo';
  if (regime === 'MEO') return 'regime-meo';
  if (regime === 'GEO') return 'regime-geo';
  return 'neutral';
}

function getEventKindMeta(kind: string): { label: string; tone: 'raise' | 'lower' | 'inc' } {
  const lower = kind.toLowerCase();
  if (lower.includes('raise')) return { label: 'ORBIT RAISE', tone: 'raise' };
  if (lower.includes('lower')) return { label: 'ORBIT LOWERING', tone: 'lower' };
  if (lower.includes('inc')) return { label: 'INCLINATION', tone: 'inc' };
  return { label: kind.toUpperCase(), tone: 'inc' };
}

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

export const MyFleetPage: React.FC = () => {
  const { user } = useAuth();
  const { watchlistIds, removeFromWatchlist } = useFleet();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const initialTab = searchParams.get('tab') as WorkspaceTab | null;
  const [activeTab, setActiveTabState] = useState<WorkspaceTab>(
    initialTab && VALID_TABS.includes(initialTab) ? initialTab : 'overview'
  );

  const [fleetSatellites, setFleetSatellites] = useState<FleetSatelliteRecord[]>([]);
  const [proprietarySpacecraft, setProprietarySpacecraft] = useState<Spacecraft[]>([]);
  const [workerEnabled, setWorkerEnabled] = useState<boolean>(false);
  const [regimeFilter, setRegimeFilter] = useState<RegimeFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [eventFilter, setEventFilter] = useState<EventFilter>('all');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const setActiveTab = (tab: WorkspaceTab) => {
    setActiveTabState(tab);
    const next = new URLSearchParams(searchParams);
    if (tab === 'overview') {
      next.delete('tab');
    } else {
      next.set('tab', tab);
    }
    setSearchParams(next, { replace: true });
  };

  const watchlistKey = useMemo(() => Array.from(watchlistIds).join(','), [watchlistIds]);
  const userKey = user?.id ?? (user ? 'signed-in' : 'anon');

  useEffect(() => {
    let isMounted = true;

    async function loadFleetDetails() {
      setIsLoading(true);
      setError(null);

      try {
        const idArray = watchlistKey ? watchlistKey.split(',') : [];
        const [configData, scData, detailResults] = await Promise.all([
          fetchRuntimeConfig().catch(() => ({ worker_enabled: false })),
          user ? api.listSpacecraft().catch(() => []) : Promise.resolve([]),
          idArray.length > 0
            ? Promise.allSettled(idArray.map((id) => api.getSatelliteDetail(id)))
            : Promise.resolve([]),
        ]);

        if (!isMounted) return;

        setWorkerEnabled(Boolean((configData as any)?.worker_enabled));
        setProprietarySpacecraft(scData);

        const loaded: FleetSatelliteRecord[] = [];
        detailResults.forEach((res, idx) => {
          if (res.status === 'fulfilled' && res.value) {
            const d: SatelliteDetail = res.value;
            loaded.push({
              id: d.id,
              norad_id: parseInt(d.norad_id, 10) || 0,
              name: d.name,
              regime: d.regime,
              status: d.status,
              last_a_km: d.last_a_km,
              last_alt_km: d.last_alt_km,
              last_inc_deg: d.last_inc_deg,
              last_obs: d.last_obs,
              age_days: d.age_days,
              stale: d.stale,
              n_events: d.events?.length || 0,
              events: d.events || [],
            });
          } else {
            const idVal = idArray[idx];
            loaded.push({
              id: idVal,
              norad_id: parseInt(idVal, 10) || 0,
              name: `Spacecraft [${idVal}]`,
              regime: 'LEO',
              status: 'ok',
              n_events: 0,
              events: [],
            });
          }
        });

        setFleetSatellites(loaded);
        setIsLoading(false);
      } catch (err: any) {
        if (isMounted) {
          setError(err?.message || 'Failed to load fleet details');
          setIsLoading(false);
        }
      }
    }

    loadFleetDetails();
    return () => {
      isMounted = false;
    };
  }, [watchlistKey, userKey]);

  const handleExportDossier = async () => {
    setIsExporting(true);
    try {
      const data = await api.exportFleetReport();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `sputnik_fleet_dossier_${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err: any) {
      alert(`Export note: ${err?.message || 'Export completed with local watchlist fallback'}`);
    } finally {
      setIsExporting(false);
    }
  };

  const fleetEvents = useMemo<FleetEventRecord[]>(() => {
    const collected: FleetEventRecord[] = [];
    fleetSatellites.forEach((sat) => {
      (sat.events || []).forEach((ev) => {
        collected.push({
          ...ev,
          norad_id: String(sat.norad_id),
          name: sat.name,
          regime: sat.regime,
        });
      });
    });
    return collected.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }, [fleetSatellites]);

  const confirmedFleetEvents = useMemo(
    () => fleetEvents.filter((ev) => ev.confirmed),
    [fleetEvents]
  );

  const visibleFleetEvents = useMemo(() => {
    return eventFilter === 'confirmed' ? confirmedFleetEvents : fleetEvents;
  }, [fleetEvents, confirmedFleetEvents, eventFilter]);

  const filteredSpacecraft = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return fleetSatellites.filter((sat) => {
      if (regimeFilter !== 'ALL' && sat.regime !== regimeFilter) return false;
      if (q && !sat.name.toLowerCase().includes(q) && !String(sat.norad_id).includes(q)) {
        return false;
      }
      return true;
    });
  }, [fleetSatellites, regimeFilter, searchQuery]);

  const telemetryHealth = useMemo(() => {
    if (fleetSatellites.length === 0) {
      return { pct: '—', caption: 'No tracked spacecraft' };
    }
    const freshCount = fleetSatellites.filter((s) => s.stale !== true && s.status === 'ok').length;
    const staleCount = fleetSatellites.length - freshCount;
    const pct = Math.round((freshCount / fleetSatellites.length) * 100);
    return {
      pct: `${pct}%`,
      caption: staleCount === 0 ? 'All tracked epochs fresh' : `${staleCount} stale or limited`,
    };
  }, [fleetSatellites]);

  const renderEventRow = (ev: FleetEventRecord, idx: number) => {
    const kindMeta = getEventKindMeta(ev.kind);
    const delta = formatOrbitalDelta(ev);

    return (
      <Link
        key={ev.id || `${ev.norad_id}-${ev.date}-${idx}`}
        to={`/satellite/${ev.norad_id}`}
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
            <span className="sev-sat-name font-editorial">{ev.name}</span>
            <span className={`sev-status-mark mono ${ev.confirmed ? 'is-confirmed' : 'is-pending'}`}>
              {ev.confirmed ? 'CONFIRMED' : 'PENDING'}
            </span>
          </div>

          <div className="sev-meta-line mono text-muted">
            <span className="sev-kind-text">{kindMeta.label}</span>
            <span className="sev-dot-sep" aria-hidden="true">·</span>
            <span className={`sev-regime-code regime-${ev.regime.toLowerCase()}`}>{ev.regime}</span>
            <span className="sev-dot-sep" aria-hidden="true">·</span>
            <span>NORAD {ev.norad_id}</span>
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
  };

  const renderSpacecraftTable = (rows: FleetSatelliteRecord[]) => (
    <div className="fleet-table-card">
      <table className="fleet-table" aria-label="Fleet spacecraft roster">
        <thead>
          <tr className="mono">
            <th scope="col">NAME</th>
            <th scope="col">NORAD ID</th>
            <th scope="col">TYPE</th>
            <th scope="col">REGIME</th>
            <th scope="col">ALTITUDE</th>
            <th scope="col">LAST MANEUVER</th>
            <th scope="col">TELEMETRY</th>
            <th scope="col"><span className="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((sat) => {
            const typeStr = deduceType(sat.name);
            return (
              <tr
                key={sat.id}
                className="fleet-row mono"
                onClick={() => navigate(`/satellite/${sat.norad_id}`)}
              >
                <td className="sat-cell-name font-editorial">
                  <span className="sat-name-text">{sat.name}</span>
                </td>

                <td className="sat-cell-norad">{sat.norad_id}</td>

                <td className="sat-cell-type">{typeStr}</td>

                <td className="sat-cell-regime">
                  <Badge variant={getRegimeVariant(sat.regime)}>{sat.regime}</Badge>
                </td>

                <td className="sat-cell-alt">
                  {sat.last_alt_km ? `${sat.last_alt_km.toFixed(0)} km` : '—'}
                </td>

                <td className="sat-cell-maneuver">
                  {sat.n_events > 0 ? (
                    <span className="fleet-maneuver-count">
                      <Flame size={12} /> {sat.n_events} detected
                    </span>
                  ) : (
                    <span className="text-muted">—</span>
                  )}
                </td>

                <td className="sat-cell-status">
                  <Badge variant={sat.stale ? 'warning' : 'ok'}>
                    {sat.stale ? 'Stale' : 'Nominal'}
                  </Badge>
                </td>

                <td className="sat-cell-actions" onClick={(e) => e.stopPropagation()}>
                  <div className="row-action-btns">
                    <Link
                      to={`/satellite/${sat.norad_id}`}
                      className="row-inspect-icon"
                      title="Open Full Dossier"
                    >
                      <ExternalLink size={14} />
                    </Link>
                    <button
                      type="button"
                      className="row-delete-icon"
                      onClick={() => removeFromWatchlist(String(sat.norad_id))}
                      title="Remove from fleet"
                      aria-label={`Remove ${sat.name} from fleet`}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  return (
    <WorkspaceShell
      title="My Fleet"
      actions={
        <div className="workspace-header-actions">
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportDossier}
            isLoading={isExporting}
            icon={<Download size={14} />}
          >
            Export Dossier (JSON)
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => navigate('/catalog')}
            icon={<Plus size={14} />}
          >
            Add From Catalogue
          </Button>
        </div>
      }
    >
      <div className="fleet-page-content">
        {/* Breadcrumb & Section Header */}
        <div className="fleet-section-masthead">
          <div className="fleet-breadcrumb mono">
            <Link to="/workspace/overview" className="fleet-back-crumb">
              <ArrowLeft size={13} /> Mission Overview
            </Link>
            <span className="crumb-sep">/</span>
            <span>My Fleet</span>
          </div>

          <p className="fleet-subtitle mono text-muted">
            Monitor tracked spacecraft, inspect fleet maneuvers, and manage ephemeris exports.
          </p>
        </div>

        {/* Functional Subnav Tabs */}
        <nav className="workspace-subnav-tabs mono" role="tablist" aria-label="My Fleet sections">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'overview'}
            className={`ws-tab-btn ${activeTab === 'overview' ? 'active' : ''}`}
            onClick={() => setActiveTab('overview')}
          >
            Overview
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'spacecraft'}
            className={`ws-tab-btn ${activeTab === 'spacecraft' ? 'active' : ''}`}
            onClick={() => setActiveTab('spacecraft')}
          >
            Spacecraft ({fleetSatellites.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'events'}
            className={`ws-tab-btn ${activeTab === 'events' ? 'active' : ''}`}
            onClick={() => setActiveTab('events')}
          >
            Events ({fleetEvents.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'imports'}
            className={`ws-tab-btn ${activeTab === 'imports' ? 'active' : ''}`}
            onClick={() => setActiveTab('imports')}
          >
            Imports ({proprietarySpacecraft.length})
          </button>
        </nav>

        {/* Unified Archival Fleet Ledger (matching Mission Overview) */}
        <div className="archival-ledger-panel">
          <div className="ledger-header-strip mono">
            <span className="ledger-idx">FLEET LEDGER // WATCHLIST &amp; TELEMETRY POSTURE</span>
            <span className="ledger-status">
              <span className="status-dot-cyan" />
              {user ? 'SYNCED WATCHLIST' : 'LOCAL WATCHLIST'}
            </span>
          </div>
          <div className="workspace-metrics-grid mono">
            <div
              className="workspace-metric-card"
              role="button"
              tabIndex={0}
              onClick={() => setActiveTab('spacecraft')}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setActiveTab('spacecraft');
                }
              }}
            >
              <div className="m-header">
                <span className="m-label">[01] SPACECRAFT</span>
                <Satellite size={15} className="text-cyan" />
              </div>
              <div className="m-value-row">
                <span className="m-value">{fleetSatellites.length}</span>
                <span className="m-badge">WATCHLIST</span>
              </div>
              <span className="m-caption text-muted">Click to filter roster</span>
            </div>

            <div
              className="workspace-metric-card"
              role="button"
              tabIndex={0}
              onClick={() => setActiveTab('events')}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setActiveTab('events');
                }
              }}
            >
              <div className="m-header">
                <span className="m-label">[02] FLEET MANEUVERS</span>
                <Activity size={15} className="text-cyan" />
              </div>
              <div className="m-value-row">
                <span className="m-value">{fleetEvents.length}</span>
                <span className="m-badge">OBSERVED</span>
              </div>
              <span className="m-caption text-muted">
                {confirmedFleetEvents.length} confirmed in fleet
              </span>
            </div>

            <div
              className="workspace-metric-card"
              role="button"
              tabIndex={0}
              onClick={() => setActiveTab('imports')}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setActiveTab('imports');
                }
              }}
            >
              <div className="m-header">
                <span className="m-label">[03] DATA IMPORTS</span>
                <UploadCloud size={15} className="text-cyan" />
              </div>
              <div className="m-value-row">
                <span className="m-value">{proprietarySpacecraft.length}</span>
                <span className="m-badge">{workerEnabled ? 'READY' : 'OFFLINE'}</span>
              </div>
              <span className="m-caption text-muted">
                {workerEnabled ? 'Queue worker active' : 'Worker disabled on free tier'}
              </span>
            </div>

            <div className="workspace-metric-card ledger-static-card">
              <div className="m-header">
                <span className="m-label">[04] TELEMETRY HEALTH</span>
                <ShieldCheck size={15} className="text-cyan" />
              </div>
              <div className="m-value-row">
                <span className="m-value">{telemetryHealth.pct}</span>
                <span className="m-badge badge-coverage">FRESHNESS</span>
              </div>
              <span className="m-caption text-muted">{telemetryHealth.caption}</span>
            </div>
          </div>
        </div>

        {/* Loading / Error / Empty States */}
        {isLoading ? (
          <div className="fleet-skeleton-list">
            <Skeleton height="60px" />
            <Skeleton height="60px" />
            <Skeleton height="60px" />
          </div>
        ) : error ? (
          <ErrorState title="Fleet Retrieval Error" message={error} />
        ) : (
          <div key={activeTab} className="section-panel-enter">
            {/* TAB 1: OVERVIEW */}
            {activeTab === 'overview' && (
              fleetSatellites.length === 0 ? (
                <EmptyState
                  title="Your Fleet Is Empty"
                  description="You have not added any spacecraft to your fleet roster. Browse the public catalogue to track satellites or register proprietary spacecraft."
                  action={
                    <Button
                      variant="primary"
                      size="md"
                      onClick={() => navigate('/catalog')}
                      icon={<Satellite size={16} />}
                    >
                      Browse Satellite Catalogue
                    </Button>
                  }
                />
              ) : (
                <div className="overview-split-layout">
                  <section className="overview-section-panel" aria-label="Fleet Watchlist Summary">
                    <header className="panel-header-bar">
                      <div className="panel-title-group">
                        <span className="panel-eyebrow mono">TRACKED ROSTER</span>
                        <h3 className="panel-title font-editorial">Active Fleet Watchlist</h3>
                      </div>
                      <button
                        type="button"
                        className="panel-action-link mono"
                        onClick={() => setActiveTab('spacecraft')}
                      >
                        Full Table <ArrowRight size={13} />
                      </button>
                    </header>

                    <div className="panel-body-list">
                      {fleetSatellites.map((sat) => (
                        <Link
                          key={sat.id}
                          to={`/satellite/${sat.norad_id}`}
                          className="fleet-overview-row"
                        >
                          <div className="fo-main">
                            <div className="fo-name-line">
                              <span className="fo-name font-editorial">{sat.name}</span>
                              <Badge variant={getRegimeVariant(sat.regime)}>{sat.regime}</Badge>
                            </div>
                            <span className="fo-meta mono text-muted">
                              NORAD {sat.norad_id} · {deduceType(sat.name)}
                              {sat.last_alt_km ? ` · ${sat.last_alt_km.toFixed(0)} km` : ''}
                            </span>
                          </div>
                          <div className="fo-right mono">
                            {sat.n_events > 0 ? (
                              <span className="fleet-maneuver-count">
                                <Flame size={12} /> {sat.n_events}
                              </span>
                            ) : (
                              <span className="fo-nominal text-muted">Nominal</span>
                            )}
                            <ChevronRight size={14} className="row-chevron" />
                          </div>
                        </Link>
                      ))}
                    </div>

                    <footer className="panel-footer-bar mono">
                      <span>Click any spacecraft to open its full dossier</span>
                      <button
                        type="button"
                        className="panel-footer-link"
                        onClick={() => setActiveTab('spacecraft')}
                      >
                        Manage roster →
                      </button>
                    </footer>
                  </section>

                  <section className="overview-section-panel" aria-label="Fleet Maneuver Activity">
                    <header className="panel-header-bar">
                      <div className="panel-title-group">
                        <span className="panel-eyebrow mono">
                          FLEET EVENTS · {confirmedFleetEvents.length} CONFIRMED OF {fleetEvents.length}
                        </span>
                        <h3 className="panel-title font-editorial">Fleet Maneuver Activity</h3>
                      </div>
                      <button
                        type="button"
                        className="panel-action-link mono"
                        onClick={() => setActiveTab('events')}
                      >
                        All Fleet Events <ArrowRight size={13} />
                      </button>
                    </header>

                    <div className="panel-body-list">
                      {fleetEvents.length === 0 ? (
                        <div className="panel-empty-state mono">
                          <p>No maneuver steps detected across your tracked spacecraft.</p>
                          <Link to="/events" className="panel-footer-link">
                            Browse global maneuver atlas →
                          </Link>
                        </div>
                      ) : (
                        <div className="surveillance-event-list">
                          {fleetEvents.slice(0, 6).map((ev, idx) => renderEventRow(ev, idx))}
                        </div>
                      )}
                    </div>

                    <footer className="panel-footer-bar mono">
                      <span>Scoped to spacecraft in your fleet</span>
                      <button
                        type="button"
                        className="panel-footer-link"
                        onClick={() => setActiveTab('events')}
                      >
                        Inspect all ({fleetEvents.length}) →
                      </button>
                    </footer>
                  </section>
                </div>
              )
            )}

            {/* TAB 2: SPACECRAFT */}
            {activeTab === 'spacecraft' && (
              fleetSatellites.length === 0 ? (
                <EmptyState
                  title="No Spacecraft in Watchlist"
                  description="Add satellites from the public catalogue to monitor their orbital elements and maneuver history."
                  action={
                    <Button variant="primary" size="md" onClick={() => navigate('/catalog')}>
                      Browse Satellite Catalogue
                    </Button>
                  }
                />
              ) : (
                <section className="overview-section-panel" aria-label="Fleet Spacecraft Roster">
                  <header className="panel-header-bar">
                    <div className="panel-title-group">
                      <span className="panel-eyebrow mono">
                        ROSTER · {filteredSpacecraft.length} OF {fleetSatellites.length} SHOWN
                      </span>
                      <h3 className="panel-title font-editorial">Tracked Spacecraft</h3>
                    </div>

                    <div className="panel-header-controls">
                      <div className="fleet-inline-search mono">
                        <Search size={13} aria-hidden="true" />
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Filter name or NORAD..."
                          aria-label="Filter fleet spacecraft"
                        />
                      </div>

                      <div className="event-filter-pills mono" role="group" aria-label="Filter by orbital regime">
                        {(['ALL', 'LEO', 'MEO', 'GEO'] as RegimeFilter[]).map((reg) => (
                          <button
                            key={reg}
                            type="button"
                            className={`ev-filter-pill ${regimeFilter === reg ? 'active' : ''}`}
                            onClick={() => setRegimeFilter(reg)}
                          >
                            {reg}
                          </button>
                        ))}
                      </div>
                    </div>
                  </header>

                  {filteredSpacecraft.length === 0 ? (
                    <div className="panel-empty-state mono">
                      No fleet spacecraft match your current filter.
                    </div>
                  ) : (
                    renderSpacecraftTable(filteredSpacecraft)
                  )}
                </section>
              )
            )}

            {/* TAB 3: EVENTS */}
            {activeTab === 'events' && (
              <section className="overview-section-panel" aria-label="Fleet Maneuver Events">
                <header className="panel-header-bar">
                  <div className="panel-title-group">
                    <span className="panel-eyebrow mono">
                      FLEET SURVEILLANCE · {confirmedFleetEvents.length} CONFIRMED OF {fleetEvents.length}
                    </span>
                    <h3 className="panel-title font-editorial">Detected Fleet Maneuvers</h3>
                  </div>

                  <div className="panel-header-controls">
                    <div className="event-filter-pills mono" role="group" aria-label="Filter fleet events">
                      <button
                        type="button"
                        className={`ev-filter-pill ${eventFilter === 'all' ? 'active' : ''}`}
                        onClick={() => setEventFilter('all')}
                      >
                        All ({fleetEvents.length})
                      </button>
                      <button
                        type="button"
                        className={`ev-filter-pill ${eventFilter === 'confirmed' ? 'active' : ''}`}
                        onClick={() => setEventFilter('confirmed')}
                      >
                        Confirmed ({confirmedFleetEvents.length})
                      </button>
                    </div>
                    <Link to="/workspace/events" className="panel-action-link mono">
                      Global Feed <ArrowRight size={13} />
                    </Link>
                  </div>
                </header>

                <div className="panel-body-list">
                  {visibleFleetEvents.length === 0 ? (
                    <div className="panel-empty-state mono">
                      <p>
                        {eventFilter === 'confirmed'
                          ? 'No confirmed maneuvers detected for your tracked fleet.'
                          : 'No maneuver events recorded for the spacecraft currently in your fleet.'}
                      </p>
                      <Button variant="outline" size="sm" onClick={() => navigate('/events')}>
                        Explore Public Maneuver Atlas
                      </Button>
                    </div>
                  ) : (
                    <div className="surveillance-event-list">
                      {visibleFleetEvents.map((ev, idx) => renderEventRow(ev, idx))}
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* TAB 4: IMPORTS */}
            {activeTab === 'imports' && (
              <div className="fleet-imports-stack">
                <div className="tier-limitation-banner mono" role="region" aria-label="Ingestion Worker Status">
                  <div className="tier-banner-icon" aria-hidden="true">
                    <ServerOff size={22} />
                  </div>
                  <div className="tier-banner-body">
                    <div className="tier-header-row">
                      <span className="tier-title">
                        BACKGROUND INGESTION WORKER: {workerEnabled ? 'ONLINE' : 'OFFLINE'}
                      </span>
                      <Badge variant={workerEnabled ? 'ok' : 'unsupported'}>
                        {workerEnabled ? 'QUEUE ENABLED' : 'FREE TIER LIMITATION'}
                      </Badge>
                    </div>
                    <p className="tier-text">
                      {workerEnabled
                        ? 'Batch TLE and CSV ephemeris ingestion is enabled for registered proprietary spacecraft.'
                        : 'Live batch TLE/CSV import workers are disabled on the Free tier (WORKER_ENABLED=false). You can still export your fleet dossier as JSON or manage proprietary asset registrations.'}
                    </p>
                  </div>
                </div>

                <section className="overview-section-panel" aria-label="Fleet Data Operations">
                  <header className="panel-header-bar">
                    <div className="panel-title-group">
                      <span className="panel-eyebrow mono">DATA OPERATIONS &amp; EXPORTS</span>
                      <h3 className="panel-title font-editorial">Ephemeris Ingestion &amp; Dossier Export</h3>
                    </div>
                    <div className="panel-header-controls">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={handleExportDossier}
                        isLoading={isExporting}
                        icon={<Download size={14} />}
                      >
                        Export JSON
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => navigate('/workspace/operations')}
                        icon={<UploadCloud size={14} />}
                      >
                        Open Data Operations
                      </Button>
                    </div>
                  </header>

                  <div className="panel-body-list">
                    {proprietarySpacecraft.length === 0 ? (
                      <div className="panel-empty-state mono">
                        <p>
                          {user
                            ? 'No proprietary spacecraft registered for custom ephemeris uploads yet.'
                            : 'Sign in to register proprietary spacecraft and access organization ephemeris uploads.'}
                        </p>
                        <div className="panel-empty-actions">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => navigate(user ? '/workspace/spacecraft' : '/signin')}
                          >
                            {user ? 'Register Spacecraft' : 'Sign In'}
                          </Button>
                        </div>
                      </div>
                    ) : (
                      proprietarySpacecraft.map((sc) => (
                        <div
                          key={sc.id}
                          className="fleet-overview-row fleet-overview-row-static"
                          onClick={() => navigate('/workspace/operations')}
                        >
                          <div className="fo-main">
                            <div className="fo-name-line">
                              <span className="fo-name font-editorial">{sc.name}</span>
                              <Badge variant={getRegimeVariant(sc.regime)}>
                                {sc.regime || 'UNSET'}
                              </Badge>
                            </div>
                            <span className="fo-meta mono text-muted">
                              PROPRIETARY · {sc.custom_id || `ID ${sc.id.slice(0, 8)}`}
                            </span>
                          </div>
                          <div className="fo-right mono">
                            <span className="fo-nominal text-muted">Upload ephemeris</span>
                            <ChevronRight size={14} className="row-chevron" />
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </section>
              </div>
            )}
          </div>
        )}
      </div>
    </WorkspaceShell>
  );
};
