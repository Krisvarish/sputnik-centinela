import React, { useEffect, useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  ArrowDownRight,
  Compass,
  CheckCircle,
  XCircle,
  RefreshCw,
  Search,
  ChevronRight,
  AlertCircle,
} from 'lucide-react';
import { WorkspaceShell } from '../../components/WorkspaceShell';
import { Button } from '../../components/ui/Button';
import { Skeleton } from '../../components/ui/Skeleton';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import { useAuth } from '../../context/AuthContext';
import { useFleet } from '../../context/FleetContext';
import { api } from '../../services/api';
import { AnomalyEvent } from '../../types/models';
import './WorkspacePages.css';

type ScopeFilter = 'all' | 'fleet';
type StatusFilter = 'all' | 'confirmed' | 'pending';
type KindFilter = 'ALL' | 'raise' | 'lowering' | 'inclination';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

export const MyEventsPage: React.FC = () => {
  const { user } = useAuth();
  const { watchlistIds } = useFleet();

  const [events, setEvents] = useState<AnomalyEvent[]>([]);
  const [scope, setScope] = useState<ScopeFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [kindFilter, setKindFilter] = useState<KindFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'error' | 'ok'; text: string } | null>(null);

  const loadEvents = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await api.fetchEvents({ limit: 80 });
      setEvents(data);
    } catch (err: any) {
      setError(err?.message || 'Failed to retrieve workspace anomaly events');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadEvents();
  }, []);

  const handleAcknowledge = async (e: React.MouseEvent, eventId: string) => {
    e.preventDefault();
    e.stopPropagation();
    setUpdatingId(eventId);
    setFeedback(null);
    try {
      await api.acknowledgeEvent(eventId);
      setFeedback({ kind: 'ok', text: 'Maneuver acknowledged.' });
      await loadEvents();
    } catch (err: any) {
      setFeedback({
        kind: 'error',
        text: err?.message || 'Acknowledgment requires operator permissions on a database-backed event.',
      });
    } finally {
      setUpdatingId(null);
    }
  };

  const handleUpdateReview = async (
    e: React.MouseEvent,
    eventId: string,
    state: 'reviewed' | 'dismissed'
  ) => {
    e.preventDefault();
    e.stopPropagation();
    setUpdatingId(eventId);
    setFeedback(null);
    try {
      await api.updateEventReview(eventId, state, 'Status updated via Mission Workspace');
      setFeedback({ kind: 'ok', text: `Event marked as ${state}.` });
      await loadEvents();
    } catch (err: any) {
      setFeedback({
        kind: 'error',
        text: err?.message || 'Review update requires operator permissions on a database-backed event.',
      });
    } finally {
      setUpdatingId(null);
    }
  };

  const fleetScopedEvents = useMemo(() => {
    if (scope === 'fleet') {
      return events.filter(
        (ev) => Boolean(ev.spacecraft_id) || (ev.norad_id && watchlistIds.has(String(ev.norad_id)))
      );
    }
    return events;
  }, [events, scope, watchlistIds]);

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return fleetScopedEvents.filter((ev) => {
      if (statusFilter === 'confirmed' && !ev.confirmed) return false;
      if (statusFilter === 'pending' && ev.confirmed) return false;
      if (kindFilter !== 'ALL' && !ev.kind.toLowerCase().includes(kindFilter)) return false;
      if (q) {
        const nameMatch = (ev.name || '').toLowerCase().includes(q);
        const noradMatch = String(ev.norad_id || '').includes(q);
        if (!nameMatch && !noradMatch) return false;
      }
      return true;
    });
  }, [fleetScopedEvents, statusFilter, kindFilter, searchQuery]);

  const confirmedCount = useMemo(
    () => fleetScopedEvents.filter((ev) => ev.confirmed).length,
    [fleetScopedEvents]
  );

  return (
    <WorkspaceShell
      title="Events &amp; Burns"
      actions={
        <Button
          variant="secondary"
          size="sm"
          onClick={loadEvents}
          icon={<RefreshCw size={14} />}
        >
          Refresh Feed
        </Button>
      }
    >
      <div className="workspace-events-content">
        <p className="mono text-muted page-subtext">
          Filter detected orbital raises, lowerings, and inclination shifts across your fleet or the tracked catalog.
        </p>

        {feedback && (
          <div
            className={`workspace-inline-alert ${feedback.kind === 'error' ? 'is-error' : 'is-ok'} mono`}
            role="status"
          >
            <AlertCircle size={15} />
            <span>{feedback.text}</span>
          </div>
        )}

        {isLoading ? (
          <div className="workspace-skeleton-list">
            <Skeleton height="64px" />
            <Skeleton height="64px" />
            <Skeleton height="64px" />
          </div>
        ) : error ? (
          <ErrorState title="Event Feed Error" message={error} onRetry={loadEvents} />
        ) : (
          <section className="overview-section-panel" aria-label="Maneuver Surveillance Feed">
            <header className="panel-header-bar">
              <div className="panel-title-group">
                <span className="panel-eyebrow mono">
                  {confirmedCount} CONFIRMED OF {fleetScopedEvents.length} IN SCOPE
                </span>
                <h3 className="panel-title font-editorial">Surveillance Event Log</h3>
              </div>

              <div className="panel-header-controls">
                <div className="fleet-inline-search mono">
                  <Search size={13} aria-hidden="true" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter spacecraft or NORAD..."
                    aria-label="Filter events by spacecraft or NORAD ID"
                  />
                </div>

                <div className="event-filter-pills mono" role="group" aria-label="Event scope">
                  <button
                    type="button"
                    className={`ev-filter-pill ${scope === 'all' ? 'active' : ''}`}
                    onClick={() => setScope('all')}
                  >
                    All Catalog
                  </button>
                  <button
                    type="button"
                    className={`ev-filter-pill ${scope === 'fleet' ? 'active' : ''}`}
                    onClick={() => setScope('fleet')}
                  >
                    My Fleet
                  </button>
                </div>

                <div className="event-filter-pills mono" role="group" aria-label="Event status">
                  <button
                    type="button"
                    className={`ev-filter-pill ${statusFilter === 'all' ? 'active' : ''}`}
                    onClick={() => setStatusFilter('all')}
                  >
                    All
                  </button>
                  <button
                    type="button"
                    className={`ev-filter-pill ${statusFilter === 'confirmed' ? 'active' : ''}`}
                    onClick={() => setStatusFilter('confirmed')}
                  >
                    Confirmed
                  </button>
                  <button
                    type="button"
                    className={`ev-filter-pill ${statusFilter === 'pending' ? 'active' : ''}`}
                    onClick={() => setStatusFilter('pending')}
                  >
                    Pending
                  </button>
                </div>

                <div className="event-filter-pills mono" role="group" aria-label="Event kind">
                  {([
                    { id: 'ALL', label: 'All Types' },
                    { id: 'raise', label: 'Raise' },
                    { id: 'lowering', label: 'Lowering' },
                    { id: 'inclination', label: 'Inc' },
                  ] as const).map((k) => (
                    <button
                      key={k.id}
                      type="button"
                      className={`ev-filter-pill ${kindFilter === k.id ? 'active' : ''}`}
                      onClick={() => setKindFilter(k.id)}
                    >
                      {k.label}
                    </button>
                  ))}
                </div>
              </div>
            </header>

            <div className="panel-body-list">
              {filteredEvents.length === 0 ? (
                <div className="panel-empty-state mono">
                  <EmptyState
                    title={scope === 'fleet' ? 'No Events in Fleet Scope' : 'No Matching Events'}
                    description={
                      scope === 'fleet'
                        ? 'None of the spacecraft currently in your fleet watchlist match these filters.'
                        : 'No maneuver events match your current search or filter criteria.'
                    }
                  />
                </div>
              ) : (
                <div className="surveillance-event-list">
                  {filteredEvents.map((ev, i) => {
                    const evId = ev.id || `${ev.norad_id}-${ev.date}-${i}`;
                    const kindMeta = getEventKindMeta(ev.kind);
                    const delta = formatOrbitalDelta(ev);
                    const isDbBacked = Boolean(user && ev.id && UUID_REGEX.test(ev.id));
                    const isUpdating = updatingId === evId;
                    const targetRoute = ev.spacecraft_id
                      ? `/satellite/${ev.spacecraft_id}`
                      : ev.norad_id
                      ? `/satellite/${ev.norad_id}`
                      : '/events';

                    return (
                      <Link
                        key={evId}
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
                              {ev.review_state
                                ? ev.review_state.toUpperCase()
                                : ev.confirmed
                                ? 'CONFIRMED'
                                : 'PENDING'}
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

                        <div className="sev-right-cluster">
                          <div className="sev-telemetry mono">
                            <span className={`sev-delta delta-${delta.tone}`}>{delta.text}</span>
                            <span className="sev-metrics text-muted">
                              Δv {Math.abs(ev.dv_ms).toFixed(2)} m/s · z = {ev.z.toFixed(1)}
                            </span>
                          </div>

                          {isDbBacked && (
                            <div className="ev-actions-cell" onClick={(e) => e.preventDefault()}>
                              <button
                                type="button"
                                className="action-btn ack mono"
                                disabled={isUpdating}
                                onClick={(e) => handleAcknowledge(e, evId)}
                                title="Acknowledge Event"
                              >
                                <CheckCircle size={12} /> Ack
                              </button>
                              <button
                                type="button"
                                className="action-btn dismiss mono"
                                disabled={isUpdating}
                                onClick={(e) => handleUpdateReview(e, evId, 'dismissed')}
                                title="Dismiss Event"
                              >
                                <XCircle size={12} /> Dismiss
                              </button>
                            </div>
                          )}
                        </div>

                        <ChevronRight size={15} className="row-chevron" aria-hidden="true" />
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>

            <footer className="panel-footer-bar mono">
              <span>Showing {filteredEvents.length} of {fleetScopedEvents.length} events · Click any row for full orbital dossier</span>
              <Link to="/events" className="panel-footer-link">
                Open public Maneuver Atlas →
              </Link>
            </footer>
          </section>
        )}
      </div>
    </WorkspaceShell>
  );
};
