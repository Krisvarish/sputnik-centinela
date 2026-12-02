import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Building,
  Users,
  ShieldCheck,
  Plus,
  Key,
  Lock,
  LogIn,
  AlertCircle,
  ChevronDown,
  ChevronRight,
  ArrowRight,
  Check,
} from 'lucide-react';
import { WorkspaceShell } from '../../components/WorkspaceShell';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Skeleton } from '../../components/ui/Skeleton';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { Organization } from '../../types/models';
import './WorkspacePages.css';

interface OrgMemberSummary {
  id: string;
  org_id: string;
  user_id: string;
  role: string;
  status: string;
}

export const WorkspaceSettingsPage: React.FC = () => {
  const { user, profile, displayName, updateDisplayName } = useAuth();
  const navigate = useNavigate();

  const resolvedUsername =
    displayName?.trim() ||
    profile?.display_name?.trim() ||
    (typeof user?.user_metadata?.display_name === 'string'
      ? user.user_metadata.display_name.trim()
      : '') ||
    user?.email?.split('@')[0] ||
    '';

  const [usernameInput, setUsernameInput] = useState(resolvedUsername);
  const [isSavingUsername, setIsSavingUsername] = useState(false);
  const [usernameSaved, setUsernameSaved] = useState(false);
  const [usernameError, setUsernameError] = useState<string | null>(null);

  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [expandedOrgId, setExpandedOrgId] = useState<string | null>(null);
  const [membersByOrg, setMembersByOrg] = useState<Record<string, OrgMemberSummary[]>>({});
  const [loadingMembersOrgId, setLoadingMembersOrgId] = useState<string | null>(null);

  // Create Org State
  const [newOrgName, setNewOrgName] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [createSuccess, setCreateSuccess] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const userKey = user?.id ?? (user ? 'signed-in' : 'anon');

  const loadOrgs = async () => {
    if (!user) {
      setOrgs([]);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    try {
      const data = await api.listOrganizations();
      setOrgs(Array.isArray(data) ? data : []);
    } catch (err) {
      console.warn('Failed to load organizations:', err);
      setOrgs([]);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadOrgs();
  }, [userKey]);

  useEffect(() => {
    setUsernameInput(resolvedUsername);
  }, [resolvedUsername, userKey]);

  const handleSaveUsername = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = usernameInput.trim();
    if (!trimmed) {
      setUsernameError('Username cannot be empty.');
      setUsernameSaved(false);
      return;
    }

    setIsSavingUsername(true);
    setUsernameSaved(false);
    setUsernameError(null);
    try {
      if (updateDisplayName) {
        await updateDisplayName(trimmed);
      } else {
        await api.updateMyProfile({ display_name: trimmed });
      }
      setUsernameInput(trimmed);
      setUsernameSaved(true);
    } catch (err: any) {
      setUsernameError(err?.message || 'Failed to update username.');
    } finally {
      setIsSavingUsername(false);
    }
  };

  const handleToggleMembers = async (orgId: string) => {
    if (expandedOrgId === orgId) {
      setExpandedOrgId(null);
      return;
    }
    setExpandedOrgId(orgId);
    if (!membersByOrg[orgId]) {
      setLoadingMembersOrgId(orgId);
      try {
        const list = await api.listOrganizationMembers(orgId);
        setMembersByOrg((prev) => ({ ...prev, [orgId]: list }));
      } catch (err) {
        console.warn('Failed to load org members:', err);
      } finally {
        setLoadingMembersOrgId(null);
      }
    }
  };

  const handleCreateOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newOrgName.trim()) return;

    setIsCreating(true);
    setCreateSuccess(false);
    setCreateError(null);
    try {
      await api.createOrganization(newOrgName.trim());
      setNewOrgName('');
      setCreateSuccess(true);
      await loadOrgs();
    } catch (err: any) {
      setCreateError(err?.message || 'Error creating organization');
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <WorkspaceShell
      title="Workspace Settings"
      actions={
        !user ? (
          <Button
            variant="primary"
            size="sm"
            onClick={() => navigate('/signin')}
            icon={<LogIn size={14} />}
          >
            Sign In
          </Button>
        ) : undefined
      }
    >
      <div className="settings-page-content">
        {/* User Account Card */}
        <section className="settings-card">
          <div className="settings-card-header">
            <span className="section-kicker mono">USER PROFILE</span>
            <h3 className="font-editorial settings-card-title">Session &amp; Account Credentials</h3>
          </div>

          <div className="settings-fields-grid mono">
            <div className="settings-field">
              <span className="k">USERNAME / DISPLAY NAME</span>
              <span className="v">{user ? resolvedUsername : 'Mission Operator (Local Preview)'}</span>
            </div>
            <div className="settings-field">
              <span className="k">AUTHENTICATED EMAIL</span>
              <span className="v">{user?.email || 'Not signed in (Local Preview)'}</span>
            </div>
            <div className="settings-field">
              <span className="k">USER UUID</span>
              <span className="v">{user?.id || '—'}</span>
            </div>
            <div className="settings-field">
              <span className="k">AUTH GATEWAY</span>
              <span className="v text-cyan">
                {user ? 'SUPABASE AUTH (ES256 / JWKS)' : 'UNAUTHENTICATED PREVIEW'}
              </span>
            </div>
            <div className="settings-field">
              <span className="k">ACCESS SCOPE</span>
              <span className="v">{user ? 'authenticated' : 'public-catalog-only'}</span>
            </div>
          </div>

          {user && (
            <form onSubmit={handleSaveUsername} className="create-org-form mono">
              <div className="form-group">
                <label htmlFor="workspace-username-input" className="form-label">
                  UPDATE OPERATOR USERNAME
                </label>
                <div className="create-org-input-row">
                  <input
                    id="workspace-username-input"
                    type="text"
                    required
                    maxLength={80}
                    placeholder="e.g. Commander Kris"
                    className="form-input"
                    value={usernameInput}
                    onChange={(e) => {
                      setUsernameInput(e.target.value);
                      if (usernameSaved) setUsernameSaved(false);
                    }}
                  />
                  <Button
                    variant="primary"
                    size="md"
                    type="submit"
                    isLoading={isSavingUsername}
                    icon={<Check size={14} />}
                  >
                    Save Username
                  </Button>
                </div>
              </div>
              {usernameError && (
                <div className="workspace-inline-alert is-error" role="alert">
                  <AlertCircle size={14} />
                  <span>{usernameError}</span>
                </div>
              )}
              {usernameSaved && (
                <span className="text-ok">
                  ✓ Username updated. Displayed on Mission Overview and workspace navigation.
                </span>
              )}
            </form>
          )}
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

          {!user ? (
            <div className="panel-empty-state mono">
              <p>Sign in to view your organization memberships or create a new team workspace.</p>
              <Button
                variant="primary"
                size="sm"
                onClick={() => navigate('/signin')}
                icon={<LogIn size={14} />}
              >
                Sign In to Manage Teams
              </Button>
            </div>
          ) : (
            <>
              {isLoading ? (
                <Skeleton height="80px" />
              ) : orgs.length === 0 ? (
                <div className="empty-orgs-notice mono text-muted">
                  No organization memberships found. Create an organization below to become the team owner.
                </div>
              ) : (
                <div className="orgs-list mono">
                  {orgs.map((org) => {
                    const isExpanded = expandedOrgId === org.id;
                    const members = membersByOrg[org.id];
                    return (
                      <div key={org.id} className="org-item-block">
                        <div className="org-row">
                          <div className="org-left">
                            <Building size={16} className="text-cyan" />
                            <strong className="org-name font-editorial">{org.name}</strong>
                            <span className="org-slug text-muted">slug: {org.slug}</span>
                          </div>
                          <div className="org-right">
                            <Badge variant="ok">ACTIVE TEAM</Badge>
                            <button
                              type="button"
                              className="sc-utility-btn"
                              onClick={() => handleToggleMembers(org.id)}
                              aria-expanded={isExpanded}
                            >
                              <Users size={13} />
                              <span>Members</span>
                              {isExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                            </button>
                            <Link
                              to={`/workspace/spacecraft?org=${org.id}`}
                              className="sc-utility-link"
                            >
                              Assets <ArrowRight size={13} />
                            </Link>
                          </div>
                        </div>

                        {isExpanded && (
                          <div className="org-members-drawer">
                            {loadingMembersOrgId === org.id ? (
                              <span className="text-muted">Loading team roster...</span>
                            ) : members && members.length > 0 ? (
                              <div className="org-members-list">
                                {members.map((m) => (
                                  <div key={m.id} className="org-member-row">
                                    <span>User {m.user_id.slice(0, 8)}…</span>
                                    <Badge variant="neutral">{m.role}</Badge>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <span className="text-muted">No member records returned.</span>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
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
                {createError && (
                  <div className="workspace-inline-alert is-error" role="alert">
                    <AlertCircle size={14} />
                    <span>{createError}</span>
                  </div>
                )}
                {createSuccess && (
                  <span className="text-ok">✓ Organization created. You have been assigned as Owner.</span>
                )}
              </form>
            </>
          )}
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
                <strong>Supabase RLS Deny-By-Default:</strong> Direct browser queries (<code>supabase.from(...)</code>) to application tables are strictly denied. FastAPI acts as the authoritative multi-tenant gateway.
              </div>
            </div>

            <div className="spec-item">
              <Lock size={18} className="text-ok" />
              <div>
                <strong>Private Storage Bucket (<code>centinela-private-uploads</code>):</strong> File storage bucket is private. Ephemeris uploads and downloads are authenticated through FastAPI endpoints.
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
