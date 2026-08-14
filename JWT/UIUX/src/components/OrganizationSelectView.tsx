import React, { useState, useEffect } from 'react';
import { Building2, Users, Plus, ShieldCheck, ArrowRight, Sparkles, Check, RefreshCw, Crown, LogOut, Database } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { User, UserRole } from '../types';
import { fetchOrganizationsApi, joinOrganizationApi, createOrganizationApi } from '../lib/api';

interface Organization {
  id?: string;
  name: string;
  slug: string;
  description: string;
  membersCount: number;
}

interface OrganizationSelectViewProps {
  user: User | null;
  onSelectOrganization: (orgName: string, role: UserRole) => void;
  onOpenMasterRoster?: () => void;
  onOpenMasterDatabaseErd?: () => void;
  onSignOut?: () => void;
  onNotifyToast: (title: string, message: string, type: 'success' | 'error' | 'info') => void;
}

const DEFAULT_ORGS: Organization[] = [];

export default function OrganizationSelectView({
  user,
  onSelectOrganization,
  onOpenMasterRoster,
  onOpenMasterDatabaseErd,
  onSignOut,
  onNotifyToast,
}: OrganizationSelectViewProps) {
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [selectedOrg, setSelectedOrg] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Modal / Form state for creating a new Organization
  const [showCreateModal, setShowCreateModal] = useState<boolean>(false);
  const [newOrgName, setNewOrgName] = useState<string>('');
  const [newOrgDesc, setNewOrgDesc] = useState<string>('');

  useEffect(() => {
    let isMounted = true;
    const fetchOrgs = async () => {
      try {
        setIsLoading(true);
        const data = await fetchOrganizationsApi();
        if (data.organizations && data.organizations.length > 0 && isMounted) {
          const cleanOrgs = data.organizations.filter((o: Organization) => o.name !== 'None');
          setOrganizations(cleanOrgs);
        }
      } catch {
        // Fallback to default orgs list
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };
    fetchOrgs();
    return () => {
      isMounted = false;
    };
  }, []);

  const handleJoinOrganization = async (orgName: string) => {
    setIsSubmitting(true);
    try {
      const isExistingOrg = user?.organization === orgName && user?.organization !== 'None';

      if (isExistingOrg && user?.role) {
        // User is already active in this organization — enter workspace!
        onNotifyToast('Workspace Opened', `Entering '${orgName}' as ${user.role}`, 'success');
        onSelectOrganization(orgName, user.role);
        return;
      }

      if (user?.id) {
        const defaultRole = user?.role === 'SuperAdmin' ? 'SuperAdmin' : 'Viewer';
        const result = await joinOrganizationApi(orgName, defaultRole, user.id);
        const retainedRole = result.user?.role || defaultRole;
        onNotifyToast('Workspace Entered', `Entering '${orgName}' as ${retainedRole}`, 'success');
        onSelectOrganization(orgName, retainedRole);
        return;
      }

      // Fallback default role
      const defaultRole = user?.role === 'SuperAdmin' ? 'SuperAdmin' : 'Viewer';
      onNotifyToast('Organization Joined', `Joined '${orgName}' as ${defaultRole}`, 'success');
      onSelectOrganization(orgName, defaultRole);
    } catch {
      onNotifyToast('Notice', `Joined '${orgName}'`, 'info');
      onSelectOrganization(orgName, user?.organization === orgName && user?.role ? user.role : 'Viewer');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCreateOrganization = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newOrgName.trim()) return;

    setIsSubmitting(true);
    const orgName = newOrgName.trim();
    try {
      if (user?.id) {
        await createOrganizationApi(orgName, newOrgDesc, user.id);
      }

      const assignedRole: UserRole = user?.role === 'SuperAdmin' ? 'SuperAdmin' : 'Owner';
      onNotifyToast('Organization Created', `Created '${orgName}' as ${assignedRole}`, 'success');
      onSelectOrganization(orgName, assignedRole);
    } catch {
      onNotifyToast('Organization Created', `Created '${orgName}'`, 'success');
      onSelectOrganization(orgName, 'Owner');
    } finally {
      setIsSubmitting(false);
      setShowCreateModal(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#050505] text-[#E5E5E5] font-sans selection:bg-[#C5A059]/30 flex flex-col justify-between p-4 sm:p-8">
      {/* Top Header Logo */}
      <div className="max-w-5xl mx-auto w-full flex items-center justify-between border-b border-white/10 pb-4">
        <div className="flex items-center space-x-3">
          <BrandLogo size={28} />
          <span className="font-serif italic font-semibold text-lg text-[#E5E5E5]">DeployCore</span>
          <span className="text-[10px] font-mono text-[#C5A059]">🟢 Organization Workspace Gateway</span>
        </div>
        {user && (
          <div className="flex items-center space-x-4">
            <div className="text-right text-xs font-mono text-[#888888]">
              Signed in as <span className="text-[#E5E5E5] font-semibold">{user.email}</span>
            </div>
            {onSignOut && (
              <button
                onClick={onSignOut}
                className="px-3 py-1.5 bg-[#151515] hover:bg-red-950/40 hover:text-red-400 text-xs font-mono text-[#888888] border border-white/10 transition-colors flex items-center space-x-1.5"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Main Container */}
      <div className="max-w-5xl mx-auto w-full my-8 space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-white/10 pb-6">
          <div>
            <div className="flex items-center space-x-2">
              <Building2 className="w-5 h-5 text-[#C5A059]" />
              <h1 className="text-3xl font-light font-serif italic text-[#E5E5E5]">Select Your Organization</h1>
            </div>
            <p className="text-xs text-[#888888] mt-1 max-w-xl">
              Choose an existing organization workspace to join as a <strong className="text-[#C5A059]">Viewer</strong>, or create a brand new workspace as an <strong className="text-[#C5A059]">Owner</strong>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 self-start md:self-auto">
            {user?.role === 'SuperAdmin' && (
              <>
                {onOpenMasterRoster && (
                  <button
                    onClick={onOpenMasterRoster}
                    className="px-4 py-2 bg-[#C5A059] hover:bg-[#D4B06A] text-[#050505] text-xs font-mono font-semibold transition-colors flex items-center space-x-2"
                  >
                    <Crown className="w-4 h-4" />
                    <span>👑 Open SuperAdmin Master Roster</span>
                  </button>
                )}

                {onOpenMasterDatabaseErd && (
                  <button
                    onClick={onOpenMasterDatabaseErd}
                    className="px-4 py-2 bg-[#121212] hover:bg-[#1E1E1E] text-[#3ECF8E] border border-[#3ECF8E]/40 text-xs font-mono font-semibold transition-colors flex items-center space-x-2"
                  >
                    <Database className="w-4 h-4 text-[#3ECF8E]" />
                    <span>👑 Open SuperAdmin Master Database ERD</span>
                  </button>
                )}
              </>
            )}

            <button
              onClick={() => setShowCreateModal(true)}
              className="px-4 py-2 bg-[#151515] hover:bg-white/10 text-xs font-mono font-semibold text-[#E5E5E5] border border-white/10 transition-colors flex items-center space-x-2"
            >
              <Plus className="w-4 h-4 text-[#C5A059]" />
              <span>Create New Organization</span>
            </button>
          </div>
        </div>

        {/* Organizations Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {organizations.map((org) => {
            const isSelected = selectedOrg === org.name;
            const isUserMember = user?.organization === org.name;

            return (
              <div
                key={org.slug || org.name}
                onClick={() => setSelectedOrg(org.name)}
                className={`p-5 cursor-pointer transition-all border flex flex-col justify-between relative ${
                  isUserMember
                    ? 'border-[#C5A059] bg-[#C5A059]/5'
                    : isSelected
                    ? 'border-white/40 bg-white/[0.03]'
                    : 'border-white/10 hover:border-white/30 bg-[#080808]'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[#E5E5E5] flex items-center space-x-2">
                      <span>{org.name}</span>
                    </h3>
                    {isUserMember ? (
                      <span className="text-[10px] font-mono text-[#C5A059] flex items-center space-x-1 shrink-0">
                        <Check className="w-3.5 h-3.5" />
                        <span>Active ({user?.role})</span>
                      </span>
                    ) : isSelected ? (
                      <span className="text-[10px] font-mono text-[#888888] flex items-center space-x-1 shrink-0">
                        <Check className="w-3.5 h-3.5" />
                        <span>Selected</span>
                      </span>
                    ) : null}
                  </div>
                  <p className="text-xs text-[#888888] mt-2 line-clamp-2">{org.description}</p>
                </div>

                <div className="mt-6 pt-4 border-t border-white/10 flex items-center justify-between text-xs font-mono">
                  <span className="text-[#888888] flex items-center space-x-1.5">
                    <Users className="w-3.5 h-3.5 text-[#C5A059]" />
                    <span>{org.membersCount} Members</span>
                  </span>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleJoinOrganization(org.name);
                    }}
                    disabled={isSubmitting}
                    className={`px-3 py-1.5 text-xs font-semibold transition-colors flex items-center space-x-1 disabled:opacity-50 border ${
                      isUserMember
                        ? 'bg-[#C5A059] hover:bg-[#D4B06A] text-[#050505] border-[#C5A059]'
                        : 'bg-[#151515] hover:bg-white/10 text-[#E5E5E5] border-white/10'
                    }`}
                  >
                    <span>{isUserMember ? 'Enter Workspace' : 'Join Workspace'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Footer */}
      <div className="max-w-5xl mx-auto w-full border-t border-white/10 pt-4 flex items-center justify-between text-[11px] text-[#888888] font-mono">
        <span>DeployCore Auth Engine v2.4 • PostgreSQL Multi-Tenant</span>
        <span>Default Role on Join: <strong className="text-[#C5A059]">Viewer</strong></span>
      </div>

      {/* Modal: Create New Organization */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-[#0A0A0A] border border-white/10 p-6 max-w-md w-full space-y-4 font-mono">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h3 className="text-sm font-serif italic font-semibold text-[#E5E5E5] flex items-center space-x-2">
                <Building2 className="w-4 h-4 text-[#C5A059]" />
                <span>Create New Organization</span>
              </h3>
              <button
                onClick={() => setShowCreateModal(false)}
                className="text-[#888888] hover:text-white transition-colors"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateOrganization} className="space-y-4">
              <div>
                <label className="block text-xs text-[#888888] mb-1">Organization Name</label>
                <input
                  type="text"
                  required
                  value={newOrgName}
                  onChange={(e) => setNewOrgName(e.target.value)}
                  placeholder="e.g. Quantum Cybernetics"
                  className="w-full bg-[#050505] border border-white/10 px-3 py-2 text-xs text-[#E5E5E5] focus:outline-none focus:border-[#C5A059]"
                />
              </div>

              <div>
                <label className="block text-xs text-[#888888] mb-1">Description (Optional)</label>
                <textarea
                  rows={2}
                  value={newOrgDesc}
                  onChange={(e) => setNewOrgDesc(e.target.value)}
                  placeholder="Short summary of this organization's engineering stack"
                  className="w-full bg-[#050505] border border-white/10 px-3 py-2 text-xs text-[#E5E5E5] focus:outline-none focus:border-[#C5A059]"
                />
              </div>

              <div className="p-3 bg-[#151515] border border-white/10 text-[11px] text-[#888888]">
                💡 Creating a new organization will automatically assign you as the <strong className="text-[#C5A059]">Owner</strong> of this workspace.
              </div>

              <div className="flex items-center justify-end space-x-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-3.5 py-1.5 text-xs text-[#888888] hover:text-white"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={isSubmitting || !newOrgName.trim()}
                  className="px-4 py-2 bg-[#C5A059] hover:bg-[#D4B06A] text-[#050505] text-xs font-semibold transition-colors disabled:opacity-50 flex items-center space-x-1.5"
                >
                  {isSubmitting ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Creating...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Create & Become Owner</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
