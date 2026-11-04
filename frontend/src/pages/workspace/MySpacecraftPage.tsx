import React, { useEffect, useState } from 'react';
import {
  Compass,
  Plus,
  Trash2,
  Edit2,
  Calendar,
  Building,
  AlertCircle,
  CheckCircle,
} from 'lucide-react';
import { WorkspaceShell } from '../../components/WorkspaceShell';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Skeleton } from '../../components/ui/Skeleton';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import { api } from '../../services/api';
import { Spacecraft, Organization } from '../../types/models';
import './WorkspacePages.css';

export const MySpacecraftPage: React.FC = () => {
  const [spacecraft, setSpacecraft] = useState<Spacecraft[]>([]);
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Registration Modal State
  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [regName, setRegName] = useState('');
  const [regCustomId, setRegCustomId] = useState('');
  const [regNoradId, setRegNoradId] = useState('');
  const [regRegime, setRegRegime] = useState('LEO');
  const [regOrgId, setRegOrgId] = useState('');
  const [regDesc, setRegDesc] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const loadData = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [scList, orgList] = await Promise.all([
        api.listSpacecraft(),
        api.listOrganizations(),
      ]);
      setSpacecraft(scList);
      setOrgs(orgList);
      if (orgList.length > 0 && !regOrgId) {
        setRegOrgId(orgList[0].id);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to retrieve proprietary spacecraft roster');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!regOrgId) {
      setFormError('An organization must be selected. Create one in Settings if needed.');
      return;
    }

    setIsSubmitting(true);
    try {
      await api.registerSpacecraft({
        org_id: regOrgId,
        name: regName.trim(),
        custom_id: regCustomId.trim() || undefined,
        norad_id: regNoradId ? parseInt(regNoradId, 10) : undefined,
        regime: regRegime,
        description: regDesc.trim() || undefined,
      });
      setModalOpen(false);
      setRegName('');
      setRegCustomId('');
      setRegNoradId('');
      setRegDesc('');
      await loadData();
    } catch (err: any) {
      setFormError(err?.message || 'Registration failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (id: string, name: string) => {
    if (!window.confirm(`Are you sure you want to delete spacecraft "${name}"? This action requires owner permissions.`)) {
      return;
    }
    try {
      await api.deleteSpacecraft(id);
      await loadData();
    } catch (err: any) {
      alert(`Delete error: ${err?.message || 'Failed to delete spacecraft'}`);
    }
  };

  return (
    <WorkspaceShell
      title="Private Spacecraft Roster"
      actions={
        <Button
          variant="primary"
          size="sm"
          onClick={() => setModalOpen(true)}
          icon={<Plus size={14} />}
        >
          Register Spacecraft
        </Button>
      }
    >
      <div className="spacecraft-page-content">
        <p className="mono text-muted page-subtext">
          Organization-scoped proprietary assets. Protected by Supabase Row-Level Security and FastAPI role checks.
        </p>

        {isLoading ? (
          <div className="spacecraft-grid">
            <Skeleton height="160px" />
            <Skeleton height="160px" />
          </div>
        ) : error ? (
          <ErrorState title="Roster Retrieval Error" message={error} onRetry={loadData} />
        ) : spacecraft.length === 0 ? (
          <EmptyState
            title="No Proprietary Spacecraft Registered"
            description="Your organization has not registered any private spacecraft. Add your assets to upload telemetry and receive custom anomaly detection."
            action={
              <Button
                variant="primary"
                size="md"
                onClick={() => setModalOpen(true)}
                icon={<Plus size={16} />}
              >
                Register First Spacecraft
              </Button>
            }
          />
        ) : (
          <div className="spacecraft-grid">
            {spacecraft.map((sc) => (
              <div key={sc.id} className="spacecraft-card">
                <div className="sc-card-top">
                  <div>
                    <span className="sc-org-label mono">
                      ORG: {orgs.find((o) => o.id === sc.org_id)?.name || 'Team Fleet'}
                    </span>
                    <h3 className="sc-card-name font-editorial">{sc.name}</h3>
                  </div>
                  <Badge variant={sc.status === 'active' || sc.status === 'ok' ? 'ok' : 'neutral'}>
                    {sc.status}
                  </Badge>
                </div>

                <div className="sc-card-fields mono">
                  <div className="sc-field">
                    <span className="k">CUSTOM ID</span>
                    <span className="v">{sc.custom_id || '—'}</span>
                  </div>
                  <div className="sc-field">
                    <span className="k">NORAD CATALOG #</span>
                    <span className="v">{sc.norad_id ? sc.norad_id : 'UNASSIGNED'}</span>
                  </div>
                  <div className="sc-field">
                    <span className="k">REGIME</span>
                    <span className="v text-cyan">{sc.regime || 'LEO'}</span>
                  </div>
                  <div className="sc-field">
                    <span className="k">REGISTERED</span>
                    <span className="v">{sc.created_at ? sc.created_at.slice(0, 10) : '—'}</span>
                  </div>
                </div>

                {sc.description && (
                  <p className="sc-desc mono text-muted">{sc.description}</p>
                )}

                <div className="sc-card-actions">
                  <button
                    className="sc-action-btn text-danger mono"
                    onClick={() => handleDelete(sc.id, sc.name)}
                    title="Delete Spacecraft"
                  >
                    <Trash2 size={14} /> Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Spacecraft Registration Modal */}
        {modalOpen && (
          <div className="modal-backdrop" role="dialog" aria-modal="true">
            <div className="modal-card">
              <h3 className="modal-title font-editorial">Register New Spacecraft</h3>
              <p className="modal-subtitle mono text-muted">
                Requires at least Operator role in the selected organization.
              </p>

              {formError && (
                <div className="auth-error-banner mono" role="alert">
                  <AlertCircle size={16} />
                  <span>{formError}</span>
                </div>
              )}

              <form onSubmit={handleRegister} className="modal-form mono">
                <div className="form-group">
                  <label className="form-label">ORGANIZATION</label>
                  <select
                    className="form-input"
                    value={regOrgId}
                    onChange={(e) => setRegOrgId(e.target.value)}
                    required
                  >
                    {orgs.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">SPACECRAFT NAME *</label>
                  <input
                    type="text"
                    required
                    className="form-input"
                    placeholder="e.g. CENTINELA-ALPHA-1"
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">CUSTOM OPERATOR ID (OPTIONAL)</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="e.g. SC-2026-001"
                    value={regCustomId}
                    onChange={(e) => setRegCustomId(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">PUBLIC NORAD CATALOG ID (IF CROSS-LISTED)</label>
                  <input
                    type="number"
                    className="form-input"
                    placeholder="e.g. 59000"
                    value={regNoradId}
                    onChange={(e) => setRegNoradId(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">ORBITAL REGIME</label>
                  <select
                    className="form-input"
                    value={regRegime}
                    onChange={(e) => setRegRegime(e.target.value)}
                  >
                    <option value="LEO">LEO (Low Earth Orbit)</option>
                    <option value="MEO">MEO (Medium Earth Orbit)</option>
                    <option value="GEO">GEO (Geostationary Orbit)</option>
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">MISSION DESCRIPTION (OPTIONAL)</label>
                  <textarea
                    className="form-input"
                    rows={2}
                    placeholder="Commercial remote sensing payload..."
                    value={regDesc}
                    onChange={(e) => setRegDesc(e.target.value)}
                  />
                </div>

                <div className="modal-actions">
                  <Button
                    variant="outline"
                    size="md"
                    type="button"
                    onClick={() => setModalOpen(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    variant="navy"
                    size="md"
                    type="submit"
                    isLoading={isSubmitting}
                  >
                    Register Asset
                  </Button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </WorkspaceShell>
  );
};
