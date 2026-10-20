import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Satellite,
  Compass,
  Activity,
  Layers,
  ArrowRight,
  ShieldCheck,
  Building,
  Plus,
} from 'lucide-react';
import { WorkspaceShell } from '../../components/WorkspaceShell';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Skeleton } from '../../components/ui/Skeleton';
import { useAuth } from '../../context/AuthContext';
import { useFleet } from '../../context/FleetContext';
import { api } from '../../services/api';
import { Organization, Spacecraft, AnomalyEvent } from '../../types/models';
import './WorkspacePages.css';

export const MissionOverviewPage: React.FC = () => {
  const { user } = useAuth();
  const { count: fleetCount } = useFleet();
  const navigate = useNavigate();

  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [spacecraftList, setSpacecraftList] = useState<Spacecraft[]>([]);
  const [recentEvents, setRecentEvents] = useState<AnomalyEvent[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;
    async function loadOverview() {
      try {
        const [orgsData, scData, evData] = await Promise.allSettled([
          api.listOrganizations(),
          api.listSpacecraft(),
          api.fetchEvents({ limit: 5 }),
        ]);

        if (isMounted) {
          if (orgsData.status === 'fulfilled') setOrgs(orgsData.value);
          if (scData.status === 'fulfilled') setSpacecraftList(scData.value);
          if (evData.status === 'fulfilled') setRecentEvents(evData.value);
          setIsLoading(false);
        }
      } catch (err) {
        console.warn('Overview load warning:', err);
        if (isMounted) setIsLoading(false);
      }
    }

    loadOverview();
    return () => {
      isMounted = false;
    };
  }, []);

  return (
    <WorkspaceShell
      title="Mission Overview"
      actions={
        <Button
          variant="primary"
          size="sm"
          onClick={() => navigate('/workspace/spacecraft')}
          icon={<Plus size={14} />}
        >
          Register Spacecraft
        </Button>
      }
    >
      <div className="workspace-overview-content">
        {/* User Welcome Banner */}
        <div className="overview-welcome-card">
          <div className="welcome-text-col">
            <span className="section-kicker mono">AUTHENTICATED CONSOLE</span>
            <h2 className="welcome-title font-editorial">
              Welcome, {user?.email?.split('@')[0] || 'Mission Operator'}
            </h2>
            <p className="welcome-subtitle">
              Sputnik Centinela workspace isolated under Supabase RLS security policies. Your fleet watchlists and private telemetry are encrypted and protected by role-based authorization.
            </p>
          </div>
          <div className="welcome-meta-col mono">
            <div className="welcome-meta-item">
              <span className="k">ACTIVE ROLE</span>
              <span className="v text-cyan">OPERATOR / OWNER</span>
            </div>
            <div className="welcome-meta-item">
              <span className="k">ORGANIZATIONS</span>
              <span className="v">{orgs.length} TEAM(S)</span>
            </div>
          </div>
        </div>

        {/* Atheneum Archival Status Ledger */}
        <div className="archival-ledger-panel">
          <div className="ledger-header-strip mono">
            <span className="ledger-idx">REG 04-A // ORBITAL ARCHIVE TELEMETRY LEDGER</span>
            <span className="ledger-status"><span className="status-dot-cyan" /> RLS ISOLATION ACTIVE</span>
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
                <span className="m-value">{recentEvents.length}</span>
                <span className="m-badge">OBSERVED</span>
              </div>
              <span className="m-caption text-muted">Recent orbital delta-v events</span>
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

        {/* Quick Links & Recent Activity */}
        <div className="overview-split-layout">
          {/* Left Column: Quick Actions & Registered Spacecraft */}
          <div className="overview-col-left">
            <h3 className="subhead-title font-editorial">Registered Fleet Spacecraft</h3>
            {isLoading ? (
              <Skeleton height="120px" />
            ) : spacecraftList.length === 0 ? (
              <div className="empty-panel-card mono">
                <p>No proprietary spacecraft registered yet.</p>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => navigate('/workspace/spacecraft')}
                  className="mt-2"
                >
                  Register First Spacecraft
                </Button>
              </div>
            ) : (
              <div className="spacecraft-quick-list">
                {spacecraftList.slice(0, 5).map((sc) => (
                  <div key={sc.id} className="spacecraft-quick-row mono">
                    <div>
                      <strong className="sc-name font-editorial">{sc.name}</strong>
                      <span className="sc-id text-muted"> {sc.custom_id || `ID: ${sc.id.slice(0, 8)}`}</span>
                    </div>
                    <Badge variant="ok">{sc.status}</Badge>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Right Column: Recent Maneuver Detections */}
          <div className="overview-col-right">
            <h3 className="subhead-title font-editorial">Recent Surveillance Events</h3>
            {isLoading ? (
              <Skeleton height="120px" />
            ) : recentEvents.length === 0 ? (
              <div className="empty-panel-card mono">No recent events recorded.</div>
            ) : (
              <div className="events-quick-list mono">
                {recentEvents.map((ev, i) => (
                  <div key={ev.id || i} className="event-quick-row">
                    <div className="ev-left">
                      <span className="ev-kind text-cyan">{ev.kind.toUpperCase()}</span>
                      <span className="ev-name font-editorial">{ev.name || `NORAD ${ev.norad_id}`}</span>
                    </div>
                    <div className="ev-right">
                      <span className="ev-dv">Δv {ev.dv_ms.toFixed(2)} m/s</span>
                      <span className="ev-date text-muted">{ev.date}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </WorkspaceShell>
  );
};
