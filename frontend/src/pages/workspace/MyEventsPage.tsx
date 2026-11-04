import React, { useEffect, useState } from 'react';
import { Flame, CheckCircle, XCircle, AlertTriangle, RefreshCw } from 'lucide-react';
import { WorkspaceShell } from '../../components/WorkspaceShell';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Skeleton } from '../../components/ui/Skeleton';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import { api } from '../../services/api';
import { AnomalyEvent } from '../../types/models';
import './WorkspacePages.css';

export const MyEventsPage: React.FC = () => {
  const [events, setEvents] = useState<AnomalyEvent[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const loadEvents = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await api.fetchEvents({ limit: 50 });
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

  const handleAcknowledge = async (eventId: string) => {
    setUpdatingId(eventId);
    try {
      await api.acknowledgeEvent(eventId);
      await loadEvents();
    } catch (err: any) {
      alert(`Acknowledgment note: ${err?.message || 'Action requires operator permissions'}`);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleUpdateReview = async (eventId: string, state: 'reviewed' | 'dismissed') => {
    setUpdatingId(eventId);
    try {
      await api.updateEventReview(eventId, state, 'Status updated via Mission Workspace');
      await loadEvents();
    } catch (err: any) {
      alert(`Update note: ${err?.message || 'Action requires operator permissions'}`);
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <WorkspaceShell
      title="My Orbit Events &amp; Anomalies"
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
          Organization surveillance events. Review, dismiss, or acknowledge detected burns and inclination alterations.
        </p>

        {isLoading ? (
          <div className="workspace-skeleton-list">
            <Skeleton height="60px" />
            <Skeleton height="60px" />
            <Skeleton height="60px" />
          </div>
        ) : error ? (
          <ErrorState title="Event Feed Error" message={error} onRetry={loadEvents} />
        ) : events.length === 0 ? (
          <EmptyState
            title="No Anomaly Events Detected"
            description="All spacecraft in your monitored fleet are tracking nominal ballistic trajectories with zero anomalous burns detected."
          />
        ) : (
          <div className="events-workspace-table-card">
            <table className="events-workspace-table mono">
              <thead>
                <tr>
                  <th scope="col">Event Kind</th>
                  <th scope="col">Target Object</th>
                  <th scope="col">Epoch</th>
                  <th scope="col">Δa (km)</th>
                  <th scope="col">Est. Δv</th>
                  <th scope="col">Z-Score</th>
                  <th scope="col">Verification</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {events.map((ev, i) => {
                  const evId = ev.id || `${ev.norad_id}-${ev.date}`;
                  const isUpdating = updatingId === evId;

                  return (
                    <tr key={evId} className="event-workspace-row">
                      <td className="ev-kind-cell">
                        <Flame size={14} className="text-cyan" />
                        <strong>{ev.kind.toUpperCase()}</strong>
                      </td>
                      <td className="font-editorial ev-name-cell">
                        {ev.name || `NORAD ${ev.norad_id}`}
                      </td>
                      <td>{ev.date}</td>
                      <td className={ev.delta_a_km >= 0 ? 'text-ok' : 'text-danger'}>
                        {ev.delta_a_km > 0 ? '+' : ''}{ev.delta_a_km.toFixed(2)} km
                      </td>
                      <td className="text-cyan font-bold">{ev.dv_ms.toFixed(2)} m/s</td>
                      <td>z = {ev.z.toFixed(1)}</td>
                      <td>
                        <Badge variant={ev.confirmed ? 'ok' : 'warning'}>
                          {ev.review_state ? ev.review_state.toUpperCase() : ev.confirmed ? 'CONFIRMED' : 'UNCONFIRMED'}
                        </Badge>
                      </td>
                      <td className="ev-actions-cell">
                        <button
                          className="action-btn ack mono"
                          disabled={isUpdating}
                          onClick={() => handleAcknowledge(evId)}
                          title="Acknowledge Event"
                        >
                          <CheckCircle size={13} /> Ack
                        </button>
                        <button
                          className="action-btn dismiss mono"
                          disabled={isUpdating}
                          onClick={() => handleUpdateReview(evId, 'dismissed')}
                          title="Dismiss Event"
                        >
                          <XCircle size={13} /> Dismiss
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </WorkspaceShell>
  );
};
