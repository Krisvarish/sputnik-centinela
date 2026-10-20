import React, { useEffect, useState } from 'react';
import {
  Settings,
  Building,
  Users,
  ShieldCheck,
  Plus,
  Key,
  Lock,
  CheckCircle,
} from 'lucide-react';
import { WorkspaceShell } from '../../components/WorkspaceShell';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Skeleton } from '../../components/ui/Skeleton';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { Organization } from '../../types/models';
import './WorkspacePages.css';

export const WorkspaceSettingsPage: React.FC = () => {
  const { user } = useAuth();
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Create Org State
  const [newOrgName, setNewOrgName] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [createSuccess, setCreateSuccess] = useState(false);

  const loadOrgs = async () => {
    setIsLoading(true);
    try {
      const data = await api.listOrganizations();
      setOrgs(data);
    } catch (err) {
      console.warn('Failed to load organizations:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadOrgs();
  }, []);

  const handleCreateOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newOrgName.trim()) return;

    setIsCreating(true);
    setCreateSuccess(false);
    try {
      await api.createOrganization(newOrgName.trim());
      setNewOrgName('');
      setCreateSuccess(true);
      await loadOrgs();
    } catch (err: any) {
      alert(`Organization creation note: ${err?.message || 'Error creating organization'}`);
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <WorkspaceShell title="Organization &amp; Workspace Settings">
      <div className="settings-page-content">
        {/* User Account Card */}
        <section className="settings-card">
          <div className="settings-card-header">
            <span className="section-kicker mono">USER PROFILE</span>
            <h3 className="font-editorial settings-card-title">Analyst Account Credentials</h3>
          </div>

          <div className="settings-fields-grid mono">
            <div className="settings-field">
              <span className="k">AUTHENTICATED EMAIL</span>
              <span className="v">{user?.email || 'operator@centinela.org'}</span>
            </div>
            <div className="settings-field">
              <span className="k">USER UUID</span>
              <span className="v">{user?.id || '—'}</span>
            </div>
            <div className="settings-field">
              <span className="k">AUTH GATEWAY</span>
              <span className="v text-cyan">SUPABASE AUTH (ES256 / JWKS)</span>
            </div>
            <div className="settings-field">
              <span className="k">AUDIENCE CLAIM</span>
              <span className="v">authenticated</span>
            </div>
          </div>
        </section>

        {/* Organizations & Teams */}
        <section className="settings-card">
          <div className="settings-card-header">
            <span className="section-kicker mono">MULTI-TENANT ISOLATION</span>
            <h3 className="font-editorial settings-card-title">Authorized Organizations</h3>
            <p className="mono text-muted">
              FastAPI verifies tenant membership against all private spacecraft and storage downloads.
            </p>
          </div>

          {isLoading ? (
            <Skeleton height="80px" />
          ) : orgs.length === 0 ? (
            <div className="empty-orgs-notice mono text-muted">
              No organization memberships found. Create an organization below to become the team owner.
            </div>
          ) : (
            <div className="orgs-list mono">
              {orgs.map((org) => (
                <div key={org.id} className="org-row">
                  <div className="org-left">
                    <Building size={16} className="text-cyan" />
                    <strong className="org-name font-editorial">{org.name}</strong>
                    <span className="org-slug text-muted">slug: {org.slug}</span>
                  </div>
                  <div className="org-right">
                    <Badge variant="navy">OWNER / OPERATOR</Badge>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Create Organization Form */}
          <form onSubmit={handleCreateOrg} className="create-org-form mono">
            <div className="form-group">
              <label className="form-label">CREATE NEW ORGANIZATION</label>
              <div className="create-org-input-row">
                <input
                  type="text"
                  required
                  placeholder="e.g. Orbital Analytics Team"
                  className="form-input"
                  value={newOrgName}
                  onChange={(e) => setNewOrgName(e.target.value)}
                />
                <Button
                  variant="primary"
                  size="md"
                  type="submit"
                  isLoading={isCreating}
                  icon={<Plus size={14} />}
                >
                  Create Organization
                </Button>
              </div>
            </div>
            {createSuccess && (
              <span className="text-ok">✓ Organization created. You have been assigned as Owner.</span>
            )}
          </form>
        </section>

        {/* Security Policy Disclosure */}
        <section className="settings-card">
          <div className="settings-card-header">
            <span className="section-kicker mono">SECURITY POSTURE</span>
            <h3 className="font-editorial settings-card-title">Persistent Database &amp; Storage Architecture</h3>
          </div>

          <div className="security-specs-list mono">
            <div className="spec-item">
              <ShieldCheck size={18} className="text-ok" />
              <div>
                <strong>Supabase RLS Deny-By-Default:</strong> Direct browser queries (`supabase.from(...)`) to application tables are strictly denied. FastAPI acts as the authoritative multi-tenant gateway.
              </div>
            </div>

            <div className="spec-item">
              <Lock size={18} className="text-ok" />
              <div>
                <strong>Private Storage Bucket (`centinela-private-uploads`):</strong> File storage bucket is private. Ephemeris uploads and downloads are authenticated through FastAPI endpoints.
              </div>
            </div>

            <div className="spec-item">
              <Key size={18} className="text-ok" />
              <div>
                <strong>Zero Secret Leakage:</strong> Client bundles contain zero database connection strings, service-role keys, or JWT signing secrets.
              </div>
            </div>
          </div>
        </section>
      </div>
    </WorkspaceShell>
  );
};
