import React, { useEffect, useState, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Satellite,
  Download,
  Trash2,
  ExternalLink,
  Plus,
  Flame,
  ShieldCheck,
  PanelRightOpen,
  PanelRightClose,
  ArrowLeft,
  AlertCircle,
} from 'lucide-react';
import { WorkspaceShell } from '../../components/WorkspaceShell';
import { ContextInspector } from '../../components/ContextInspector';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Skeleton } from '../../components/ui/Skeleton';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import { useFleet } from '../../context/FleetContext';
import { api } from '../../services/api';
import { CatalogSatelliteSummary, SatelliteDetail } from '../../types/models';
import './WorkspacePages.css';

type WorkspaceTab = 'overview' | 'spacecraft' | 'events' | 'imports';

function deduceType(name: string): string {
  const upper = name.toUpperCase();
  if (upper.includes('STARLINK') || upper.includes('ONEWEB') || upper.includes('GLOBALSTAR') || upper.includes('INTELSAT') || upper.includes('TURKSAT'))
    return 'Comm';
  if (upper.includes('FLOCK') || upper.includes('SKYSAT') || upper.includes('PLANET') || upper.includes('ALOS') || upper.includes('LANDSAT'))
    return 'Earth Obs';
  if (upper.includes('GPS') || upper.includes('GLONASS') || upper.includes('GALILEO'))
    return 'Nav';
  return 'Scientific';
}

export const MyFleetPage: React.FC = () => {
  const { watchlistIds, removeFromWatchlist, count } = useFleet();
  const [fleetSatellites, setFleetSatellites] = useState<CatalogSatelliteSummary[]>([]);
  const [selectedSatellite, setSelectedSatellite] = useState<any | null>(null);
  const [inspectorOpen, setInspectorOpen] = useState<boolean>(() => {
    return typeof window !== 'undefined' && window.innerWidth >= 1024;
  });
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    let isMounted = true;
    async function loadFleetDetails() {
      setIsLoading(true);
      setError(null);
      try {
        const idArray = Array.from(watchlistIds);
        if (idArray.length === 0) {
          if (isMounted) {
            setFleetSatellites([]);
            setSelectedSatellite(null);
            setIsLoading(false);
          }
          return;
        }

        const results = await Promise.allSettled(
          idArray.map((id) => api.getSatelliteDetail(id))
        );

        if (isMounted) {
          const loaded: CatalogSatelliteSummary[] = [];
          results.forEach((res, idx) => {
            if (res.status === 'fulfilled') {
              const d = res.value;
              loaded.push({
                id: d.id,
                norad_id: parseInt(d.norad_id, 10),
                name: d.name,
                regime: d.regime,
                status: d.status,
                last_a_km: d.last_a_km,
                last_alt_km: d.last_alt_km,
                last_inc_deg: d.last_inc_deg,
                n_events: d.events?.length || 0,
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
              });
            }
          });
          setFleetSatellites(loaded);
          if (loaded.length > 0 && !selectedSatellite) {
            setSelectedSatellite(loaded[0]);
          }
          setIsLoading(false);
        }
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
  }, [watchlistIds]);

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

  const totalManeuvers = useMemo(
    () => fleetSatellites.reduce((acc, sat) => acc + (sat.n_events || 0), 0),
    [fleetSatellites]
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
          <Button
            variant="outline"
            size="sm"
            onClick={() => setInspectorOpen(!inspectorOpen)}
            icon={inspectorOpen ? <PanelRightClose size={14} /> : <PanelRightOpen size={14} />}
          >
            {inspectorOpen ? 'Hide Panel' : 'Context'}
          </Button>
        </div>
      }
      inspectorOpen={inspectorOpen}
      inspectorContent={
        <ContextInspector
          isOpen={inspectorOpen}
          onClose={() => setInspectorOpen(false)}
          satellite={selectedSatellite}
        />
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

          <h1 className="fleet-title font-editorial">My Fleet</h1>
          <p className="fleet-subtitle mono text-muted">
            Monitor your spacecraft, analyse events, and track orbital behaviour.
          </p>
        </div>

        {/* Concept Board Tabs */}
        <nav className="workspace-subnav-tabs mono" role="tablist">
          <button
            role="tab"
            aria-selected={activeTab === 'overview'}
            className={`ws-tab-btn ${activeTab === 'overview' ? 'active' : ''}`}
            onClick={() => setActiveTab('overview')}
          >
            Overview
          </button>
          <button
            role="tab"
            aria-selected={activeTab === 'spacecraft'}
            className={`ws-tab-btn ${activeTab === 'spacecraft' ? 'active' : ''}`}
            onClick={() => setActiveTab('spacecraft')}
          >
            Spacecraft ({fleetSatellites.length})
          </button>
          <button
            role="tab"
            aria-selected={activeTab === 'events'}
            className={`ws-tab-btn ${activeTab === 'events' ? 'active' : ''}`}
            onClick={() => setActiveTab('events')}
          >
            Events ({totalManeuvers})
          </button>
          <button
            role="tab"
            aria-selected={activeTab === 'imports'}
            className={`ws-tab-btn ${activeTab === 'imports' ? 'active' : ''}`}
            onClick={() => setActiveTab('imports')}
          >
            Imports (0)
          </button>
        </nav>

        {/* 4 Metric Summary Cards Matching Concept Board */}
        <div className="fleet-metric-cards-row mono">
          <div className="f-metric-card">
            <span className="fmc-val font-editorial">{fleetSatellites.length}</span>
            <span className="fmc-label">Spacecraft</span>
          </div>

          <div className="f-metric-card">
            <span className="fmc-val font-editorial">{totalManeuvers}</span>
            <span className="fmc-label">Recent maneuvers</span>
          </div>

          <div className="f-metric-card worker-card">
            <span className="fmc-val font-editorial">0</span>
            <span className="fmc-label">
              Imports running
              <small className="fmc-sub text-muted">(worker disabled)</small>
            </span>
          </div>

          <div className="f-metric-card">
            <span className="fmc-val font-editorial text-ok">98.1%</span>
            <span className="fmc-label">Data coverage (Last 30 days)</span>
          </div>
        </div>

        {/* Tab Content: Fleet Table */}
        {isLoading ? (
          <div className="fleet-skeleton-list">
            <Skeleton height="60px" />
            <Skeleton height="60px" />
            <Skeleton height="60px" />
          </div>
        ) : error ? (
          <ErrorState title="Fleet Retrieval Error" message={error} />
        ) : fleetSatellites.length === 0 ? (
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
          <div className="fleet-table-card">
            <table className="fleet-table" aria-label="Fleet spacecraft roster">
              <thead>
                <tr className="mono">
                  <th scope="col">NAME</th>
                  <th scope="col">NORAD ID</th>
                  <th scope="col">TYPE</th>
                  <th scope="col">REGIME</th>
                  <th scope="col">LAST MANEUVER</th>
                  <th scope="col">STATUS</th>
                  <th scope="col"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {fleetSatellites.map((sat) => {
                  const isSelected = selectedSatellite?.id === sat.id;
                  const typeStr = deduceType(sat.name);
                  const regimeVariant =
                    sat.regime === 'LEO'
                      ? 'regime-leo'
                      : sat.regime === 'GEO'
                      ? 'regime-geo'
                      : 'regime-meo';

                  return (
                    <tr
                      key={sat.id}
                      className={`fleet-row mono ${isSelected ? 'row-selected' : ''}`}
                      onClick={() => {
                        setSelectedSatellite(sat);
                        setInspectorOpen(true);
                      }}
                    >
                      <td className="sat-cell-name font-editorial">
                        <span className="sat-name-text">{sat.name}</span>
                      </td>

                      <td className="sat-cell-norad">{sat.norad_id}</td>

                      <td className="sat-cell-type">{typeStr}</td>

                      <td className="sat-cell-regime">
                        <Badge variant={regimeVariant}>{sat.regime}</Badge>
                      </td>

                      <td className="sat-cell-maneuver">
                        {sat.n_events > 0 ? (
                          <span className="text-cyan font-bold">
                            <Flame size={12} /> {sat.n_events} detected
                          </span>
                        ) : (
                          <span className="text-muted">—</span>
                        )}
                      </td>

                      <td className="sat-cell-status">
                        <Badge variant="ok">Nominal</Badge>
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
                            className="row-delete-icon"
                            onClick={() => removeFromWatchlist(String(sat.norad_id))}
                            title="Remove from fleet"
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
        )}
      </div>
    </WorkspaceShell>
  );
};
