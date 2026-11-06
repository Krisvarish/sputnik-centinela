import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Search,
  Filter,
  ArrowUpDown,
  Star,
  ExternalLink,
  Flame,
  RotateCcw,
  SlidersHorizontal,
  ChevronLeft,
  ChevronRight,
  X,
  Radio,
} from 'lucide-react';
import { PublicHeader } from '../components/PublicHeader';
import { PublicFooter } from '../components/PublicFooter';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Skeleton } from '../components/ui/Skeleton';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import { OrbitalOrientationVisualizer } from '../components/OrbitalOrientationVisualizer';
import { api } from '../services/api';
import { useFleet } from '../context/FleetContext';
import { CatalogSatelliteSummary, CatalogStats } from '../types/models';
import './CatalogPage.css';

// Astrodynamics calculation helper: Keplerian orbital period in minutes
// T = 2 * pi * sqrt(a^3 / mu) / 60
const MU = 398600.8; // km^3 / s^2
function calculatePeriodMin(a_km: number | null | undefined): string {
  if (!a_km || a_km <= 6378.135) return '—';
  const periodSec = 2 * Math.PI * Math.sqrt(Math.pow(a_km, 3) / MU);
  return `${(periodSec / 60).toFixed(1)} min`;
}

// Helper to deduce operator and type from satellite name
function deduceSatelliteTypeAndOperator(name: string): { type: string; operator: string } {
  const upper = name.toUpperCase();
  if (upper.includes('STARLINK')) return { type: 'Comm', operator: 'SpaceX' };
  if (upper.includes('ONEWEB')) return { type: 'Comm', operator: 'OneWeb' };
  if (upper.includes('FLOCK') || upper.includes('SKYSAT') || upper.includes('PLANET'))
    return { type: 'Earth Obs', operator: 'Planet' };
  if (upper.includes('GLOBALSTAR') || upper.includes('IRIDIUM') || upper.includes('INTELSAT') || upper.includes('SES') || upper.includes('TURKSAT') || upper.includes('ABS'))
    return { type: 'Comm', operator: 'Commercial' };
  if (upper.includes('GPS') || upper.includes('GLONASS') || upper.includes('GALILEO') || upper.includes('BEIDOU'))
    return { type: 'Nav', operator: 'Civil/Nav' };
  if (upper.includes('NOAA') || upper.includes('METEOR') || upper.includes('GOES') || upper.includes('SENTINEL') || upper.includes('LANDSAT') || upper.includes('ALOS'))
    return { type: 'Weather/Obs', operator: 'Earth Obs' };
  return { type: 'Scientific', operator: 'Other' };
}

const ITEMS_PER_PAGE = 20;

export const CatalogPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { isWatchlisted, toggleWatchlist } = useFleet();

  const qParam = searchParams.get('q') || '';
  const regimeParam = searchParams.get('regime') || 'ALL';
  const operatorParam = searchParams.get('operator') || 'ALL';
  const hasEventsParam = searchParams.get('has_events') === 'true';
  const sortByParam = searchParams.get('sort_by') || 'name';
  const sortDirParam = searchParams.get('sort_dir') || 'asc';
  const pageParam = parseInt(searchParams.get('page') || '1', 10);

  const [searchQuery, setSearchQuery] = useState(qParam);
  const [selectedRegime, setSelectedRegime] = useState(regimeParam);
  const [selectedOperator, setSelectedOperator] = useState(operatorParam);
  const [onlyEvents, setOnlyEvents] = useState(hasEventsParam);
  const [sortBy, setSortBy] = useState(sortByParam);
  const [sortDir, setSortDir] = useState(sortDirParam);
  const [currentPage, setCurrentPage] = useState(isNaN(pageParam) ? 1 : pageParam);

  const [satellites, setSatellites] = useState<CatalogSatelliteSummary[]>([]);
  const [stats, setStats] = useState<CatalogStats | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState<boolean>(false);
  const [previewSat, setPreviewSat] = useState<CatalogSatelliteSummary | null>(null);

  // Sync state to URL params
  const updateUrlParams = useCallback(
    (q: string, regime: string, operator: string, events: boolean, sort: string, dir: string, page: number) => {
      const params: Record<string, string> = {};
      if (q) params.q = q;
      if (regime !== 'ALL') params.regime = regime;
      if (operator !== 'ALL') params.operator = operator;
      if (events) params.has_events = 'true';
      if (sort !== 'name') params.sort_by = sort;
      if (dir !== 'asc') params.sort_dir = dir;
      if (page > 1) params.page = String(page);
      setSearchParams(params, { replace: true });
    },
    [setSearchParams]
  );

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [searchResults, statsResult] = await Promise.all([
        api.searchSatellites({
          q: searchQuery,
          regime: selectedRegime !== 'ALL' ? selectedRegime : undefined,
          has_events: onlyEvents ? true : undefined,
          sort_by: sortBy,
          sort_dir: sortDir,
          limit: 100,
        }),
        api.fetchStats().catch(() => null),
      ]);
      setSatellites(searchResults);
      if (statsResult) setStats(statsResult);
    } catch (err: any) {
      setError(err?.message || 'Failed to query catalog satellites');
    } finally {
      setIsLoading(false);
    }
  }, [searchQuery, selectedRegime, onlyEvents, sortBy, sortDir]);

  useEffect(() => {
    loadData();
    updateUrlParams(searchQuery, selectedRegime, selectedOperator, onlyEvents, sortBy, sortDir, currentPage);
  }, [searchQuery, selectedRegime, selectedOperator, onlyEvents, sortBy, sortDir, currentPage, loadData, updateUrlParams]);

  // Client-side operator filtering
  const filteredSatellites = useMemo(() => {
    if (selectedOperator === 'ALL') return satellites;
    return satellites.filter((sat) => {
      const { operator } = deduceSatelliteTypeAndOperator(sat.name);
      return operator.toLowerCase() === selectedOperator.toLowerCase();
    });
  }, [satellites, selectedOperator]);

  // Pagination calculation
  const totalItems = filteredSatellites.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / ITEMS_PER_PAGE));
  const paginatedSatellites = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredSatellites.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredSatellites, currentPage]);

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedRegime('ALL');
    setSelectedOperator('ALL');
    setOnlyEvents(false);
    setSortBy('name');
    setSortDir('asc');
    setCurrentPage(1);
  };

  return (
    <div className="catalog-page-wrapper">
      <PublicHeader theme="paper" />

      <main className="catalog-main" role="main">
        <div className="catalog-container">
          {/* Header Row */}
          <header className="catalog-masthead">
            <div className="catalog-masthead-titles">
              <span className="section-eyebrow mono">EXPLORE EARTH ORBITING SPACECRAFT</span>
              <h1 className="catalog-title font-editorial">Satellite Catalogue</h1>
            </div>

            <div className="catalog-masthead-meta mono">
              <span className="total-spacecraft-label">
                <strong>{stats?.total_satellites ?? 445}</strong> spacecraft
              </span>
              <span className="meta-sep">|</span>
              <span className="last-updated-label">
                Last updated {stats?.generated_utc ? stats.generated_utc.slice(0, 10) : '03 Oct 2026'}
              </span>
            </div>
          </header>

          {/* Mobile Filter Toggle */}
          <div className="mobile-filter-bar">
            <button
              className="mobile-filter-toggle-btn mono"
              onClick={() => setMobileFiltersOpen(!mobileFiltersOpen)}
            >
              <SlidersHorizontal size={15} />
              <span>{mobileFiltersOpen ? 'Hide Filters' : 'Filter Options'}</span>
            </button>
          </div>

          {/* Two-Column Concept Board Layout: Left Filter Rail + Right Table */}
          <div className="catalog-split-layout">
            {/* Left Filter Rail */}
            <aside
              className={`catalog-filter-rail ${mobileFiltersOpen ? 'mobile-open' : ''}`}
              aria-label="Catalogue Filters"
            >
              <div className="rail-header">
                <span className="rail-title mono">FILTERS</span>
                <button
                  className="rail-close-mobile"
                  onClick={() => setMobileFiltersOpen(false)}
                  aria-label="Close filters"
                >
                  <X size={16} />
                </button>
              </div>

              {/* Orbit Regime Filter Group */}
              <div className="filter-group">
                <span className="filter-group-title mono">Orbit regime</span>
                <div className="filter-options-list">
                  {[
                    { id: 'ALL', label: 'All Regimes', count: stats?.total_satellites ?? 445 },
                    { id: 'LEO', label: 'LEO', count: stats?.regimes?.LEO ?? 256 },
                    { id: 'MEO', label: 'MEO', count: stats?.regimes?.MEO ?? 64 },
                    { id: 'GEO', label: 'GEO', count: stats?.regimes?.GEO ?? 125 },
                  ].map((r) => (
                    <label key={r.id} className="filter-option-label mono">
                      <input
                        type="radio"
                        name="regime"
                        checked={selectedRegime === r.id}
                        onChange={() => {
                          setSelectedRegime(r.id);
                          setCurrentPage(1);
                        }}
                      />
                      <span className="opt-name">{r.label}</span>
                      <span className="opt-count">({r.count})</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Operator Filter Group */}
              <div className="filter-group">
                <span className="filter-group-title mono">Operator / Constellation</span>
                <div className="filter-options-list">
                  {[
                    { id: 'ALL', label: 'All Operators' },
                    { id: 'SpaceX', label: 'SpaceX (Starlink)' },
                    { id: 'OneWeb', label: 'OneWeb' },
                    { id: 'Planet', label: 'Planet (Flock/SkySat)' },
                    { id: 'Earth Obs', label: 'Earth Obs / Weather' },
                    { id: 'Commercial', label: 'Commercial Comm' },
                  ].map((op) => (
                    <label key={op.id} className="filter-option-label mono">
                      <input
                        type="radio"
                        name="operator"
                        checked={selectedOperator === op.id}
                        onChange={() => {
                          setSelectedOperator(op.id);
                          setCurrentPage(1);
                        }}
                      />
                      <span className="opt-name">{op.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Maneuvers Checkbox */}
              <div className="filter-group">
                <span className="filter-group-title mono">Maneuver Activity</span>
                <label className="filter-checkbox-label mono">
                  <input
                    type="checkbox"
                    checked={onlyEvents}
                    onChange={(e) => {
                      setOnlyEvents(e.target.checked);
                      setCurrentPage(1);
                    }}
                  />
                  <span>Has detected maneuvers ({stats?.satellites_with_events ?? 101})</span>
                </label>
              </div>

              {/* Reset Action */}
              <div className="filter-reset-action">
                <button className="reset-filters-btn mono" onClick={handleResetFilters}>
                  <RotateCcw size={13} />
                  <span>Reset filters</span>
                </button>
              </div>
            </aside>

            {/* Right Data Table Panel */}
            <div className="catalog-content-panel">
              {/* Search Bar & Sort Row */}
              <div className="catalog-toolbar-row">
                <div className="search-bar-wrapper">
                  <Search size={16} className="search-icon" aria-hidden="true" />
                  <input
                    type="text"
                    className="search-input mono"
                    placeholder="Search satellites by name or NORAD ID..."
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setCurrentPage(1);
                    }}
                    aria-label="Search satellites"
                  />
                  {searchQuery && (
                    <button
                      className="clear-search-btn mono"
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear search"
                    >
                      CLEAR
                    </button>
                  )}
                </div>

                <div className="sort-wrapper mono">
                  <span className="sort-label">SORT:</span>
                  <select
                    value={`${sortBy}-${sortDir}`}
                    onChange={(e) => {
                      const [field, dir] = e.target.value.split('-');
                      setSortBy(field);
                      setSortDir(dir);
                    }}
                    className="sort-dropdown"
                    aria-label="Sort satellites"
                  >
                    <option value="name-asc">Name (A → Z)</option>
                    <option value="name-desc">Name (Z → A)</option>
                    <option value="norad_id-asc">NORAD ID (Low → High)</option>
                    <option value="norad_id-desc">NORAD ID (High → Low)</option>
                    <option value="altitude-desc">Altitude (Highest)</option>
                    <option value="altitude-asc">Altitude (Lowest)</option>
                    <option value="events-desc">Maneuvers (Most)</option>
                  </select>
                </div>
              </div>

              {/* Table / Results State */}
              {isLoading ? (
                <div className="catalog-table-card">
                  <div className="loading-rows-wrapper">
                    {[...Array(8)].map((_, i) => (
                      <div key={i} className="skeleton-row">
                        <Skeleton height="1.8rem" width="100%" />
                      </div>
                    ))}
                  </div>
                </div>
              ) : error ? (
                <ErrorState
                  title="Catalog Retrieval Error"
                  message={error}
                  onRetry={loadData}
                />
              ) : filteredSatellites.length === 0 ? (
                <EmptyState
                  title="No Spacecraft Found"
                  description="No satellites matched the chosen query or filter criteria. Try clearing search keywords or resetting filters."
                  action={
                    <Button variant="secondary" size="md" onClick={handleResetFilters}>
                      Reset Filters
                    </Button>
                  }
                />
              ) : (
                <div className="catalog-table-card">
                  <table className="catalog-table" aria-label="Satellite Catalog Results">
                    <thead>
                      <tr className="mono">
                        <th className="th-watch" scope="col"><span className="sr-only">Fleet</span></th>
                        <th className="th-norad" scope="col">NORAD ID</th>
                        <th className="th-name" scope="col">NAME</th>
                        <th className="th-type" scope="col">TYPE</th>
                        <th className="th-regime" scope="col">REGIME</th>
                        <th className="th-incl" scope="col">INCL.</th>
                        <th className="th-period" scope="col">PERIOD</th>
                        <th className="th-maneuver" scope="col">LAST MANEUVER</th>
                        <th className="th-action" scope="col"><span className="sr-only">Dossier</span></th>
                      </tr>
                    </thead>
                    <tbody>
                      {paginatedSatellites.map((sat) => {
                        const noradStr = String(sat.norad_id);
                        const watchlisted = isWatchlisted(noradStr);
                        const { type, operator } = deduceSatelliteTypeAndOperator(sat.name);
                        const periodStr = calculatePeriodMin(sat.last_a_km);
                        const inclStr =
                          sat.last_inc_deg !== null && sat.last_inc_deg !== undefined
                            ? `${sat.last_inc_deg.toFixed(1)}°`
                            : '—';

                        const regimeVariant =
                          sat.regime === 'LEO'
                            ? 'regime-leo'
                            : sat.regime === 'MEO'
                            ? 'regime-meo'
                            : sat.regime === 'GEO'
                            ? 'regime-geo'
                            : 'neutral';

                        return (
                          <tr key={sat.id} className="catalog-data-row">
                            <td className="td-watch">
                              <button
                                className={`watch-star-btn ${watchlisted ? 'active' : ''}`}
                                onClick={() => toggleWatchlist(noradStr, sat.name)}
                                title={watchlisted ? 'Remove from Fleet' : 'Add to Fleet'}
                                aria-label={watchlisted ? `Remove ${sat.name} from Fleet` : `Add ${sat.name} to Fleet`}
                              >
                                <Star size={14} fill={watchlisted ? 'var(--color-signal-cyan)' : 'none'} />
                              </button>
                            </td>

                            <td className="td-norad mono">{sat.norad_id}</td>

                            <td className="td-name">
                              <Link to={`/satellite/${sat.norad_id}`} className="sat-link font-editorial">
                                {sat.name}
                              </Link>
                              {operator !== 'Other' && (
                                <span className="sat-operator-hint mono">{operator}</span>
                              )}
                            </td>

                            <td className="td-type mono">{type}</td>

                            <td className="td-regime">
                              <Badge variant={regimeVariant}>{sat.regime}</Badge>
                            </td>

                            <td className="td-incl mono">{inclStr}</td>

                            <td className="td-period mono">{periodStr}</td>

                            <td className="td-maneuver mono">
                              {sat.n_events > 0 ? (
                                <span className="maneuver-active text-cyan">
                                  <Flame size={12} /> {sat.n_events} detected
                                </span>
                              ) : (
                                <span className="text-muted">—</span>
                              )}
                            </td>

                            <td className="td-action">
                              <div className="table-actions-group">
                                <button
                                  type="button"
                                  className={`quick-orbit-btn mono ${previewSat?.norad_id === sat.norad_id ? 'active' : ''}`}
                                  onClick={() => {
                                    if (previewSat?.norad_id === sat.norad_id) {
                                      setPreviewSat(null);
                                    } else {
                                      setPreviewSat(sat);
                                      api.getSatelliteDetail(String(sat.norad_id))
                                        .then((detail: any) => {
                                          if (detail) {
                                            setPreviewSat((prev: any) =>
                                              prev && String(prev.norad_id) === String(sat.norad_id)
                                                ? { ...prev, ...detail }
                                                : prev
                                            );
                                          }
                                        })
                                        .catch(() => {});
                                    }
                                  }}
                                  title={`Inspect 3D orbit & telemetry for ${sat.name}`}
                                  aria-label={`Inspect orbit and telemetry for ${sat.name}`}
                                >
                                  <Radio size={11} className="orbit-icon" />
                                  <span>{previewSat?.norad_id === sat.norad_id ? 'Close' : 'Orbit'}</span>
                                </button>
                                <Link
                                  to={`/satellite/${sat.norad_id}`}
                                  className="dossier-link-btn mono"
                                  aria-label={`View ${sat.name} dossier`}
                                >
                                  Details &rarr;
                                </Link>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>

                  {/* Pagination Footer */}
                  <div className="catalog-pagination-bar mono">
                    <span className="pagination-summary">
                      Showing {(currentPage - 1) * ITEMS_PER_PAGE + 1}–
                      {Math.min(currentPage * ITEMS_PER_PAGE, totalItems)} of {totalItems}
                    </span>

                    <div className="pagination-controls">
                      <button
                        className="pagination-btn"
                        onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                        disabled={currentPage === 1}
                        aria-label="Previous Page"
                      >
                        <ChevronLeft size={15} />
                      </button>

                      <div className="page-numbers-group">
                        {[...Array(Math.min(5, totalPages))].map((_, idx) => {
                          let pageNum = idx + 1;
                          if (totalPages > 5 && currentPage > 3) {
                            pageNum = currentPage - 3 + idx;
                            if (pageNum > totalPages) pageNum = totalPages - 4 + idx;
                          }
                          return (
                            <button
                              key={pageNum}
                              className={`page-num-btn ${currentPage === pageNum ? 'active' : ''}`}
                              onClick={() => setCurrentPage(pageNum)}
                              aria-current={currentPage === pageNum ? 'page' : undefined}
                            >
                              {pageNum}
                            </button>
                          );
                        })}
                      </div>

                      <button
                        className="pagination-btn"
                        onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                        disabled={currentPage === totalPages}
                        aria-label="Next Page"
                      >
                        <ChevronRight size={15} />
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Adaptive Satellite Orbit & Telemetry Inspection Drawer */}
        {previewSat && (
          <div className="catalog-drawer-backdrop" onClick={() => setPreviewSat(null)}>
            <aside
              className="catalog-preview-drawer"
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-label={`Orbit preview for ${previewSat.name}`}
            >
              <div className="drawer-header">
                <div className="drawer-title-group">
                  <span className="drawer-eyebrow mono">NORAD {previewSat.norad_id} // LIVE SATELLITE INSPECTION</span>
                  <h2 className="drawer-sat-name font-editorial">{previewSat.name}</h2>
                  <div className="drawer-tags-row">
                    <Badge variant={
                      previewSat.regime === 'LEO'
                        ? 'regime-leo'
                        : previewSat.regime === 'MEO'
                        ? 'regime-meo'
                        : previewSat.regime === 'GEO'
                        ? 'regime-geo'
                        : 'neutral'
                    }>{previewSat.regime}</Badge>
                    <span className="drawer-op-hint mono">
                      {deduceSatelliteTypeAndOperator(previewSat.name).operator}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  className="drawer-close-btn"
                  onClick={() => setPreviewSat(null)}
                  aria-label="Close orbital inspection drawer"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="drawer-visualizer-body">
                <OrbitalOrientationVisualizer
                  noradId={previewSat.norad_id}
                  name={previewSat.name}
                  regime={previewSat.regime}
                  status={previewSat.status}
                  a_km={previewSat.last_a_km ?? (
                    previewSat.regime === 'GEO' ? 42164 :
                    previewSat.regime === 'MEO' ? 26558 : 6878
                  )}
                  alt_km={previewSat.last_alt_km ?? (
                    previewSat.regime === 'GEO' ? 35786 :
                    previewSat.regime === 'MEO' ? 20180 : 500
                  )}
                  inc_deg={previewSat.last_inc_deg ?? null}
                  period_min={
                    parseFloat(calculatePeriodMin(previewSat.last_a_km)) || (
                      previewSat.regime === 'GEO' ? 1436.1 :
                      previewSat.regime === 'MEO' ? 718.0 : 94.6
                    )
                  }
                />
              </div>

              <div className="drawer-footer-actions">
                <Link
                  to={`/satellite/${previewSat.norad_id}`}
                  className="drawer-dossier-btn mono"
                >
                  Open Full Analytical Dossier &rarr;
                </Link>
              </div>
            </aside>
          </div>
        )}
      </main>

      <PublicFooter />
    </div>
  );
};
