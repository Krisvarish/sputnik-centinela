import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Compass,
  Plus,
  Trash2,
  Edit2,
  UploadCloud,
  ExternalLink,
  AlertCircle,
  LogIn,
  Building,
} from 'lucide-react';
import { WorkspaceShell } from '../../components/WorkspaceShell';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Skeleton } from '../../components/ui/Skeleton';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { Spacecraft, Organization } from '../../types/models';
import './WorkspacePages.css';

function getRegimeVariant(regime?: string | null): 'regime-leo' | 'regime-meo' | 'regime-geo' | 'neutral' {
  if (regime === 'LEO') return 'regime-leo';
  if (regime === 'MEO') return 'regime-meo';
  if (regime === 'GEO') return 'regime-geo';
  return 'neutral';
}

export const MySpacecraftPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const preselectedOrg = searchParams.get('org') || '';

  const [spacecraft, setSpacecraft] = useState<Spacecraft[]>([]);
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Registration / Edit Modal State
  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [editingSpacecraft, setEditingSpacecraft] = useState<Spacecraft | null>(null);
  const [regName, setRegName] = useState('');
  const [regCustomId, setRegCustomId] = useState('');
  const [regNoradId, setRegNoradId] = useState('');
  const [regRegime, setRegRegime] = useState('LEO');
  const [regOrgId, setRegOrgId] = useState(preselectedOrg);
  const [regDesc, setRegDesc] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const userKey = user?.id ?? (user ? 'signed-in' : 'anon');

  const loadData = async () => {
    if (!user) {
      setSpacecraft([]);
      setOrgs([]);
      setIsLoading(false);
      setError(null);
      return;
    }

    setIsLoading(true);
    setError(null);
    try {
      const [scList, orgList] = await Promise.all([
        api.listSpacecraft(),
        api.listOrganizations(),
      ]);
      const safeScList = Array.isArray(scList) ? scList : [];
      const safeOrgList = Array.isArray(orgList) ? orgList : [];
      setSpacecraft(safeScList);
      setOrgs(safeOrgList);
      if (safeOrgList.length > 0) {
        const preferred = safeOrgList.find((o) => o.id === preselectedOrg) || safeOrgList[0];
        setRegOrgId((prev) => prev || preferred.id);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to retrieve proprietary spacecraft roster');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [userKey]);

  const openCreateModal = () => {
    setEditingSpacecraft(null);
    setFormError(null);
    setRegName('');
    setRegCustomId('');
    setRegNoradId('');
    setRegRegime('LEO');
    setRegDesc('');
    if (orgs.length > 0 && !regOrgId) {
      setRegOrgId(orgs[0].id);
    }
    setModalOpen(true);
  };

  const openEditModal = (sc: Spacecraft) => {
    setEditingSpacecraft(sc);
    setFormError(null);
    setRegName(sc.name);
    setRegCustomId(sc.custom_id || '');
    setRegNoradId(sc.norad_id ? String(sc.norad_id) : '');
    setRegRegime(sc.regime || 'LEO');
    setRegOrgId(sc.org_id);
    setRegDesc(sc.description || '');
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!editingSpacecraft && !regOrgId) {
      setFormError('Create or select an organization in Workspace Settings before registering spacecraft.');
      return;
    }

    setIsSubmitting(true);
    try {
      if (editingSpacecraft) {
        await api.updateSpacecraft(editingSpacecraft.id, {
          name: regName.trim(),
          custom_id: regCustomId.trim() || null,
          norad_id: regNoradId ? parseInt(regNoradId, 10) : null,
          regime: regRegime,
          description: regDesc.trim() || null,
        });
      } else {
        await api.registerSpacecraft({
          org_id: regOrgId,
          name: regName.trim(),
          custom_id: regCustomId.trim() || undefined,
          norad_id: regNoradId ? parseInt(regNoradId, 10) : undefined,
          regime: regRegime,
          description: regDesc.trim() || undefined,
        });
      }
      setModalOpen(false);
      setEditingSpacecraft(null);
      await loadData();
    } catch (err: any) {
      setFormError(err?.message || 'Save failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    setActionError(null);
    try {
      await api.deleteSpacecraft(id);
      setConfirmDeleteId(null);
      await loadData();
    } catch (err: any) {
      setActionError(err?.message || 'Delete requires owner permissions');
      setConfirmDeleteId(null);
    }
  };

  return (
    <WorkspaceShell
      title="Private Spacecraft Roster"
      actions={
        user ? (
          <Button
            variant="primary"
            size="sm"
            onClick={openCreateModal}
            icon={<Plus size={14} />}
          >
            Register Spacecraft
          </Button>
        ) : (
          <Button
            variant="primary"
            size="sm"
            onClick={() => navigate('/signin')}
            icon={<LogIn size={14} />}
          >
            Sign In
          </Button>
        )
      }
    >
      <div className="spacecraft-page-content">
        <p className="mono text-muted page-subtext">
          Organization-scoped proprietary assets protected by Supabase Row-Level Security and FastAPI role checks.
        </p>

        {actionError && (
          <div className="workspace-inline-alert is-error mono" role="alert">
            <AlertCircle size={15} />
            <span>{actionError}</span>
          </div>
        )}

        {!user ? (
          <EmptyState
            title="Sign In Required for Proprietary Assets"
            description="Private spacecraft registration, role-scoped ephemeris uploads, and organization rosters require an authenticated session."
            action={
              <Button
                variant="primary"
                size="md"
                onClick={() => navigate('/signin')}
                icon={<LogIn size={15} />}
              >
                Sign In to Workspace
              </Button>
            }
          />
        ) : isLoading ? (
          <div className="spacecraft-grid">
            <Skeleton height="180px" />
            <Skeleton height="180px" />
          </div>
        ) : error ? (
          <ErrorState title="Roster Retrieval Error" message={error} onRetry={loadData} />
        ) : orgs.length === 0 ? (
          <EmptyState
            title="Create an Organization First"
            description="Proprietary spacecraft belong to an organization team. Create your organization in Workspace Settings to register your first asset."
            action={
              <Button
                variant="primary"
                size="md"
                onClick={() => navigate('/workspace/settings')}
                icon={<Building size={15} />}
              >
                Create Organization in Settings
              </Button>
            }
          />
        ) : spacecraft.length === 0 ? (
          <EmptyState
            title="No Proprietary Spacecraft Registered"
            description="Your organization has not registered any private spacecraft yet. Add your assets to track custom telemetry and cross-link NORAD dossiers."
            action={
              <Button
                variant="primary"
                size="md"
                onClick={openCreateModal}
                icon={<Plus size={16} />}
              >
                Register First Spacecraft
              </Button>
            }
          />
        ) : (
          <div className="spacecraft-grid">
            {spacecraft.map((sc) => {
              const isConfirmingDelete = confirmDeleteId === sc.id;
              return (
                <div key={sc.id} className="spacecraft-card">
                  <div className="sc-card-top">
                    <div>
                      <span className="sc-org-label mono">
                        {orgs.find((o) => o.id === sc.org_id)?.name || 'Team Fleet'}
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
                      <span className="v">
                        <Badge variant={getRegimeVariant(sc.regime)}>{sc.regime || 'UNSET'}</Badge>
                      </span>
                    </div>
                    <div className="sc-field">
                      <span className="k">REGISTERED</span>
                      <span className="v">{sc.created_at ? sc.created_at.slice(0, 10) : '—'}</span>
                    </div>
                    <div className="sc-field">
                      <span className="k">TELEMETRY STATE</span>
                      <span className="v">
                        {typeof sc.last_alt_km === 'number'
                          ? `${sc.last_alt_km.toFixed(1)} km alt · ${
                              typeof sc.last_inc_deg === 'number' ? `${sc.last_inc_deg.toFixed(2)}°` : '—'
                            }`
                          : 'No ephemeris uploaded'}
                      </span>
                    </div>
                    <div className="sc-field">
                      <span className="k">LATEST EPOCH</span>
                      <span className="v">{sc.last_obs_date || '—'}</span>
                    </div>
                  </div>

                  {sc.description && (
                    <p className="sc-desc mono text-muted">{sc.description}</p>
                  )}

                  <div className="sc-card-actions mono">
                    <div className="sc-action-group">
                      <Link to={`/satellite/${sc.id}`} className="sc-utility-link">
                        <ExternalLink size={13} /> Dossier
                      </Link>
                      <Link
                        to={`/workspace/operations?spacecraft=${sc.id}`}
                        className="sc-utility-link"
                      >
                        <UploadCloud size={13} /> Ephemeris
                      </Link>
                    </div>

                    <div className="sc-action-group">
                      <button
                        type="button"
                        className="sc-utility-btn"
                        onClick={() => openEditModal(sc)}
                        aria-label={`Edit ${sc.name}`}
                      >
                        <Edit2 size={13} /> Edit
                      </button>

                      {isConfirmingDelete ? (
                        <div className="sc-delete-confirm">
                          <button
                            type="button"
                            className="sc-action-btn text-danger"
                            onClick={() => handleDelete(sc.id)}
                          >
                            Confirm Delete
                          </button>
                          <button
                            type="button"
                            className="sc-utility-btn"
                            onClick={() => setConfirmDeleteId(null)}
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="sc-action-btn text-danger"
                          onClick={() => setConfirmDeleteId(sc.id)}
                          title="Delete Spacecraft"
                          aria-label={`Delete ${sc.name}`}
                        >
                          <Trash2 size={13} /> Delete
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Spacecraft Registration / Edit Modal */}
        {modalOpen && (
          <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={() => setModalOpen(false)}>
            <div className="modal-card" onClick={(e) => e.stopPropagation()}>
              <h3 className="modal-title font-editorial">
                {editingSpacecraft ? `Edit ${editingSpacecraft.name}` : 'Register New Spacecraft'}
              </h3>
              <p className="modal-subtitle mono text-muted">
                Requires at least Operator role in the owning organization.
              </p>

              {formError && (
                <div className="auth-error-banner mono" role="alert">
                  <AlertCircle size={16} />
                  <span>{formError}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="modal-form mono">
                {!editingSpacecraft && (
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
                )}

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
                    {editingSpacecraft ? 'Save Changes' : 'Register Asset'}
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
