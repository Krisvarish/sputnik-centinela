import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Flame, Filter, ExternalLink, RefreshCw } from 'lucide-react';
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

export const EventsPage: React.FC = () => {
  const [events, setEvents] = useState<AnomalyEvent[]>([]);
  const [selectedRegime, setSelectedRegime] = useState<string>('ALL');
  const [selectedKind, setSelectedKind] = useState<string>('ALL');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const loadEvents = async () => {
    setIsLoading(true);
    setError(null);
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

  return (
    <div className="events-page-wrapper">
      <PublicHeader />

      <main className="events-main" role="main">
        <div className="events-container">
          <header className="events-header">
            <span className="section-kicker mono">SURVEILLANCE INTELLIGENCE</span>
            <h1 className="events-title font-editorial">Public Maneuver Events</h1>
            <p className="events-subtitle">
              Verified orbit-raising, descent burns, and inclination adjustments detected via residual conformal analysis.
            </p>
          </header>

          {/* Filter Bar */}
          <div className="events-controls-card">
            <div className="filter-group">
              <span className="control-label mono">REGIME:</span>
              <div className="filter-pills" role="tablist">
                {['ALL', 'LEO', 'MEO', 'GEO'].map((r) => (
                  <button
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
              <div className="filter-pills" role="tablist">
                {['ALL', 'orbit raise', 'lowering', 'inclination'].map((k) => (
                  <button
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

          {/* Results Summary */}
          <div className="events-summary-bar mono">
            <span>
              SHOWING <strong>{events.length}</strong> DETECTED MANEUVERS
              {selectedRegime !== 'ALL' && ` · ${selectedRegime}`}
            </span>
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
          ) : events.length === 0 ? (
            <EmptyState
              title="No Maneuvers Found"
              description={`No orbit-change events match regime "${selectedRegime}" and kind "${selectedKind}".`}
            />
          ) : (
            <div className="events-feed-card">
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
                  {events.map((ev, idx) => (
                    <tr key={ev.id || idx} className="event-feed-row mono">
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
                        <Badge variant={ev.regime === 'LEO' ? 'regime-leo' : ev.regime === 'GEO' ? 'regime-geo' : 'regime-meo'}>
                          {ev.regime || '—'}
                        </Badge>
                      </td>

                      <td>{ev.date}</td>

                      <td className={ev.delta_a_km >= 0 ? 'text-ok' : 'text-danger'}>
                        {ev.delta_a_km > 0 ? '+' : ''}{ev.delta_a_km.toFixed(2)} km
                      </td>

                      <td className="text-cyan font-bold">{ev.dv_ms.toFixed(2)} m/s</td>

                      <td>z = {ev.z.toFixed(1)}</td>

                      <td>
                        <Badge variant={ev.confirmed ? 'ok' : 'warning'}>
                          {ev.confirmed ? 'CONFIRMED' : 'UNCONFIRMED'}
                        </Badge>
                      </td>

                      <td>
                        {ev.norad_id && (
                          <Link to={`/satellite/${ev.norad_id}`} className="event-link-btn" title="Inspect Spacecraft Dossier">
                            <ExternalLink size={14} />
                          </Link>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>

      <PublicFooter />
    </div>
  );
};
