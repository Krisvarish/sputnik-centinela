import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Flame, ExternalLink, Search, RotateCcw, Orbit, Compass } from 'lucide-react';
import { PublicHeader } from '../components/PublicHeader';
import { PublicFooter } from '../components/PublicFooter';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Skeleton } from '../components/ui/Skeleton';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import { api } from '../services/api';
import { AnomalyEvent } from '../types/models';
import './EventsPage.css';

type SortOption = 'date-desc' | 'dv-desc' | 'z-desc';

export const EventsPage: React.FC = () => {
  const [events, setEvents] = useState<AnomalyEvent[]>([]);
  const [selectedRegime, setSelectedRegime] = useState<string>('ALL');
  const [selectedKind, setSelectedKind] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortBy, setSortBy] = useState<SortOption>('date-desc');
  const [expandedIdx, setExpandedIdx] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const loadEvents = async () => {
    setIsLoading(true);
    setError(null);
    setExpandedIdx(null);
    try {
      const data = await api.fetchEvents({
        limit: 100,
        regime: selectedRegime !== 'ALL' ? selectedRegime : undefined,
        kind: selectedKind !== 'ALL' ? selectedKind : undefined,
      });
      setEvents(data);
    } catch (err: any) {
      setError(err?.message || 'Failed to retrieve maneuver events');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadEvents();
  }, [selectedRegime, selectedKind]);

  const visibleEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = q
      ? events.filter(
          (ev) =>
            (ev.name || '').toLowerCase().includes(q) ||
            String(ev.norad_id || '').includes(q) ||
            (ev.kind || '').toLowerCase().includes(q)
        )
      : events;

    const sorted = [...filtered];
    if (sortBy === 'dv-desc') {
      sorted.sort((a, b) => Math.abs(b.dv_ms) - Math.abs(a.dv_ms));
    } else if (sortBy === 'z-desc') {
      sorted.sort((a, b) => Math.abs(b.z) - Math.abs(a.z));
    } else {
      sorted.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    }
    return sorted;
  }, [events, searchQuery, sortBy]);

  const metrics = useMemo(() => {
    const total = visibleEvents.length;
    const confirmed = visibleEvents.filter((e) => e.confirmed).length;
    const confirmedPct = total > 0 ? Math.round((confirmed / total) * 100) : 0;
    const absDvs = visibleEvents.map((e) => Math.abs(e.dv_ms));
    const maxDv = absDvs.length > 0 ? Math.max(...absDvs) : 0;
    const meanDv = absDvs.length > 0 ? absDvs.reduce((a, b) => a + b, 0) / absDvs.length : 0;
    const leoCount = visibleEvents.filter((e) => e.regime === 'LEO').length;
    const meoCount = visibleEvents.filter((e) => e.regime === 'MEO').length;
    const geoCount = visibleEvents.filter((e) => e.regime === 'GEO').length;
    return { total, confirmed, confirmedPct, maxDv, meanDv, leoCount, meoCount, geoCount };
  }, [visibleEvents]);

  const handleResetFilters = () => {
    setSelectedRegime('ALL');
    setSelectedKind('ALL');
    setSearchQuery('');
    setSortBy('date-desc');
    setExpandedIdx(null);
  };

  const hasActiveFilters =
    selectedRegime !== 'ALL' || selectedKind !== 'ALL' || searchQuery.trim() !== '';

  return (
    <div className="events-page-wrapper">
      <PublicHeader />

      <main className="events-main page-route-enter" role="main">
        <div className="events-container">
          {/* Masthead + 4-Cell Surveillance Ledger */}
          <header className="events-header">
            <div className="events-header-top">
              <div className="events-header-titles">
                <span className="section-kicker mono">SURVEILLANCE INTELLIGENCE · PERSISTENT-STEP DETECTOR</span>
                <h1 className="events-title font-editorial">Public Maneuver Events</h1>
                <p className="events-subtitle">
                  Verified orbit-raising, descent burns, and inclination adjustments detected via robust drift-and-step residual analysis.
                </p>
              </div>

              <div className="events-header-actions">
                <Link to="/catalog" className="events-pill-link mono">
                  <Orbit size={14} className="text-cyan" />
                  <span>Satellite Catalogue</span>
                </Link>
                <Link to="/science" className="events-pill-link mono">
                  <Compass size={14} className="text-cyan" />
                  <span>Detection Method</span>
                </Link>
              </div>
            </div>

            <div className="events-ledger-strip mono" aria-label="Maneuver Feed Summary Telemetry">
              <div className="el-cell">
                <span className="el-label">DETECTED BURNS</span>
                <span className="el-value">{metrics.total}</span>
                <span className="el-sub">
                  {selectedRegime === 'ALL' ? 'Across LEO, MEO & GEO' : `Filtered to ${selectedRegime}`}
                </span>
              </div>
              <div className="el-cell">
                <span className="el-label">CONFIRMED EVENTS</span>
                <span className="el-value text-ok">{metrics.confirmed}</span>
                <span className="el-sub">{metrics.confirmedPct}% persistence verified</span>
              </div>
              <div className="el-cell">
                <span className="el-label">PEAK Δv IMPULSE</span>
                <span className="el-value text-cyan">{metrics.maxDv.toFixed(2)} m/s</span>
                <span className="el-sub">Mean {metrics.meanDv.toFixed(2)} m/s per burn</span>
              </div>
              <div className="el-cell">
                <span className="el-label">REGIME DISTRIBUTION</span>
                <span className="el-value">
                  {metrics.leoCount} · {metrics.meoCount} · {metrics.geoCount}
                </span>
                <span className="el-sub">LEO · MEO · GEO breakdown</span>
              </div>
            </div>
          </header>

          {/* Unified Filter & Search Console */}
          <div className="events-controls-card">
            <div className="events-pills-row">
              <div className="filter-group">
                <span className="control-label mono">REGIME:</span>
                <div className="filter-pills" role="tablist" aria-label="Filter by orbital regime">
                  {['ALL', 'LEO', 'MEO', 'GEO'].map((r) => (
                    <button
                      type="button"
                      key={r}
                      role="tab"
                      aria-selected={selectedRegime === r}
                      className={`pill-btn mono ${selectedRegime === r ? 'active' : ''}`}
                      onClick={() => setSelectedRegime(r)}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>

              <div className="filter-group">
                <span className="control-label mono">EVENT KIND:</span>
                <div className="filter-pills" role="tablist" aria-label="Filter by maneuver kind">
                  {['ALL', 'orbit raise', 'lowering', 'inclination'].map((k) => (
                    <button
                      type="button"
                      key={k}
                      role="tab"
                      aria-selected={selectedKind === k}
                      className={`pill-btn mono ${selectedKind === k ? 'active' : ''}`}
                      onClick={() => setSelectedKind(k)}
                    >
                      {k.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="events-search-sort-row">
              <div className="events-search-wrapper">
                <Search size={15} className="events-search-icon" aria-hidden="true" />
                <input
                  type="text"
                  className="events-search-input mono"
                  placeholder="Filter by spacecraft name or NORAD ID..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  aria-label="Filter maneuvers by spacecraft"
                />
              </div>

              <div className="events-sort-actions mono">
                <label className="control-label" htmlFor="events-sort-select">
                  SORT:
                </label>
                <select
                  id="events-sort-select"
                  className="events-sort-select"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                >
                  <option value="date-desc">Newest Epoch</option>
                  <option value="dv-desc">Largest Δv (m/s)</option>
                  <option value="z-desc">Highest Significance (z)</option>
                </select>

                {hasActiveFilters && (
                  <button
                    type="button"
                    className="events-reset-btn"
                    onClick={handleResetFilters}
                  >
                    <RotateCcw size={13} />
                    <span>Reset</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Content */}
          {isLoading ? (
            <div className="events-loading-box">
              <Skeleton height="3rem" />
              <Skeleton height="3rem" />
              <Skeleton height="3rem" />
            </div>
          ) : error ? (
            <ErrorState title="Maneuver Feed Interrupted" message={error} onRetry={loadEvents} />
          ) : visibleEvents.length === 0 ? (
            <EmptyState
              title="No Maneuvers Found"
              description={`No orbit-change events match regime "${selectedRegime}" and kind "${selectedKind}".`}
              action={
                hasActiveFilters ? (
                  <Button variant="secondary" size="md" onClick={handleResetFilters}>
                    Reset Filters
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="events-feed-card">
              <div className="events-feed-bar mono">
                <span>
                  SHOWING <strong>{visibleEvents.length}</strong> DETECTED MANEUVERS
                  {selectedRegime !== 'ALL' && ` · ${selectedRegime}`}
                  {selectedKind !== 'ALL' && ` · ${selectedKind.toUpperCase()}`}
                </span>
                <span className="events-threshold-hint">Step threshold: |z| &ge; 3.5 · Δv &ge; 0.10 m/s</span>
              </div>

              <div className="events-table-scroll">
                <table className="events-feed-table">
                  <thead>
                    <tr className="mono">
                      <th scope="col">Event Kind</th>
                      <th scope="col">Spacecraft</th>
                      <th scope="col">Regime</th>
                      <th scope="col">Detection Epoch</th>
                      <th scope="col">Δa (km)</th>
                      <th scope="col">Est. Δv</th>
                      <th scope="col">Significance</th>
                      <th scope="col">Verification</th>
                      <th scope="col"><span className="sr-only">Inspect</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleEvents.map((ev, idx) => {
                      const isExpanded = expandedIdx === idx;
                      return (
                        <React.Fragment key={ev.id || idx}>
                          <tr className={`event-feed-row mono ${isExpanded ? 'is-expanded' : ''}`}>
                            <td className="td-kind">
                              <Flame size={14} className="text-cyan" />
                              <span className="kind-text">{ev.kind.toUpperCase()}</span>
                            </td>

                            <td className="td-spacecraft font-editorial">
                              {ev.norad_id ? (
                                <Link to={`/satellite/${ev.norad_id}`} className="spacecraft-link">
                                  {ev.name || `NORAD ${ev.norad_id}`}
                                </Link>
                              ) : (
                                <span>{ev.name || 'Private Object'}</span>
                              )}
                            </td>

                            <td>
                              <Badge
                                variant={
                                  ev.regime === 'LEO'
                                    ? 'regime-leo'
                                    : ev.regime === 'GEO'
                                    ? 'regime-geo'
                                    : 'regime-meo'
                                }
                              >
                                {ev.regime || '—'}
                              </Badge>
                            </td>

                            <td>{ev.date}</td>

                            <td className={ev.delta_a_km >= 0 ? 'text-ok' : 'text-danger'}>
                              {ev.delta_a_km > 0 ? '+' : ''}
                              {ev.delta_a_km.toFixed(2)} km
                            </td>

                            <td className="text-cyan font-bold">{ev.dv_ms.toFixed(2)} m/s</td>

                            <td>z = {ev.z.toFixed(1)}</td>

                            <td>
                              <Badge variant={ev.confirmed ? 'ok' : 'warning'}>
                                {ev.confirmed ? 'CONFIRMED' : 'UNCONFIRMED'}
                              </Badge>
                            </td>

                            <td className="td-event-actions">
                              <button
                                type="button"
                                className={`event-expand-btn ${isExpanded ? 'active' : ''}`}
                                aria-expanded={isExpanded}
                                onClick={() => setExpandedIdx(isExpanded ? null : idx)}
                              >
                                {isExpanded ? 'Hide' : 'Details'}
                              </button>
                              {ev.norad_id && (
                                <Link
                                  to={`/satellite/${ev.norad_id}`}
                                  className="event-link-btn"
                                  title="Inspect Spacecraft Dossier"
                                  aria-label={`Inspect ${ev.name || ev.norad_id}`}
                                >
                                  <ExternalLink size={14} />
                                </Link>
                              )}
                            </td>
                          </tr>
                          {isExpanded && (
                            <tr className="event-detail-row mono">
                              <td colSpan={9}>
                                <div className="events-inline-detail-grid">
                                  <div className="eid-cell">
                                    <span className="eid-k">DETECTION WINDOW</span>
                                    <span className="eid-v">
                                      {ev.prev_obs_date ? `${ev.prev_obs_date} → ${ev.date}` : ev.date}
                                    </span>
                                  </div>
                                  <div className="eid-cell">
                                    <span className="eid-k">INCLINATION SHIFT (Δi)</span>
                                    <span className="eid-v">
                                      {ev.delta_inc_deg !== undefined && ev.delta_inc_deg !== 0
                                        ? `${ev.delta_inc_deg > 0 ? '+' : ''}${ev.delta_inc_deg.toFixed(4)}°`
                                        : '0.0000°'}
                                    </span>
                                  </div>
                                  <div className="eid-cell">
                                    <span className="eid-k">ESTIMATED Δv</span>
                                    <span className="eid-v">{Math.abs(ev.dv_ms).toFixed(2)} m/s</span>
                                  </div>
                                  <div className="eid-cell">
                                    <span className="eid-k">STATISTICAL SCORE</span>
                                    <span className="eid-v">z = {ev.z.toFixed(2)}</span>
                                  </div>
                                  {ev.note && (
                                    <div className="eid-cell eid-wide">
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
            </div>
          )}
        </div>
      </main>

      <PublicFooter />
    </div>
  );
};
