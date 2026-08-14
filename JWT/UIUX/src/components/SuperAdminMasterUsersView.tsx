import React, { useState, useEffect } from 'react';
import { Crown, Users, Search, RefreshCw, ShieldCheck, Trash2, Building2, Lock, Sparkles, Filter, ArrowRight, ShieldAlert, ArrowLeft } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { User, UserRole } from '../types';
import { fetchSuperAdminUsersApi, updateSuperAdminUserRoleApi, deleteSuperAdminUserApi } from '../lib/api';

interface MasterUserItem {
  id: string;
  email: string;
  avatarUrl?: string;
  organization: string;
  role: UserRole;
  totpEnabled?: boolean;
  createdAt: string;
}

interface SuperAdminMasterUsersViewProps {
  user: User;
  rawToken: string;
  onBackToGateway?: () => void;
  onSelectOrganization: (orgName: string, role: UserRole) => void;
  onNotifyToast: (title: string, msg: string, type?: 'info' | 'success' | 'warning' | 'error') => void;
}

export function SuperAdminMasterUsersView({
  user,
  rawToken,
  onBackToGateway,
  onSelectOrganization,
  onNotifyToast,
}: SuperAdminMasterUsersViewProps) {
  const [usersList, setUsersList] = useState<MasterUserItem[]>([]);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [orgFilter, setOrgFilter] = useState<string>('ALL');
  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null);
  const [deletingUserId, setDeletingUserId] = useState<string | null>(null);
  const [userToDelete, setUserToDelete] = useState<MasterUserItem | null>(null);

  const fetchMasterUsers = async () => {
    try {
      setIsLoading(true);
      const data = await fetchSuperAdminUsersApi(rawToken);
      if (data.users && Array.isArray(data.users)) {
        setUsersList(data.users);
      }
    } catch (err: unknown) {
      console.warn('Failed to fetch SuperAdmin master users:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchMasterUsers();
  }, [rawToken]);

  // Master role & organization update
  const handleUpdateUser = async (userId: string, targetEmail: string, newRole?: UserRole, newOrg?: string) => {
    setUpdatingUserId(userId);
    try {
      await updateSuperAdminUserRoleApi(rawToken, userId, newRole || 'Viewer', newOrg);

      setUsersList((prev) =>
        prev.map((u) =>
          u.id === userId
            ? {
                ...u,
                role: newRole || u.role,
                organization: newOrg || u.organization,
              }
            : u
        )
      );

      onNotifyToast(
        'Master User Updated',
        `Updated ${targetEmail} (${newRole ? `Role: ${newRole}` : ''} ${newOrg ? `Org: ${newOrg}` : ''})`,
        'success'
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update user';
      onNotifyToast('Update Error', msg, 'error');
    } finally {
      setUpdatingUserId(null);
    }
  };

  // Master account eviction
  const handleEvictUser = async () => {
    if (!userToDelete) return;

    setDeletingUserId(userToDelete.id);
    try {
      await deleteSuperAdminUserApi(rawToken, userToDelete.id);

      setUsersList((prev) => prev.filter((u) => u.id !== userToDelete.id));
      onNotifyToast('Account Evicted', `Permanently deleted account ${userToDelete.email} from PostgreSQL`, 'success');
      setUserToDelete(null);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Eviction failed';
      onNotifyToast('Eviction Failed', msg, 'error');
    } finally {
      setDeletingUserId(null);
    }
  };

  // Access check: Only SuperAdmin can render this view
  if (user.role !== 'SuperAdmin') {
    return (
      <div className="max-w-xl mx-auto my-12 p-8 bg-[#080808] border border-white/10 text-center font-mono space-y-4">
        <ShieldAlert className="w-12 h-12 text-[#FF4D4D] mx-auto animate-pulse" />
        <h2 className="text-xl font-serif italic text-[#E5E5E5]">Access Restricted</h2>
        <p className="text-xs text-[#888888]">
          This master directory page is served strictly to <strong className="text-[#C5A059]">SuperAdmin</strong> users.
        </p>
      </div>
    );
  }

  const uniqueOrgs = Array.from(new Set(usersList.map((u) => u.organization)));

  const filteredUsers = usersList.filter((u) => {
    const matchesSearch =
      u.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.organization.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesOrg = orgFilter === 'ALL' || u.organization === orgFilter;
    const matchesRole = roleFilter === 'ALL' || u.role === roleFilter;
    return matchesSearch && matchesOrg && matchesRole;
  });

  return (
    <div className="min-h-screen bg-[#050505] text-[#E5E5E5] font-mono p-4 sm:p-8 space-y-6">
      {/* Top Header Bar for Standalone View */}
      <div className="max-w-7xl mx-auto w-full flex items-center justify-between border-b border-white/10 pb-4">
        <div className="flex items-center space-x-4">
          {onBackToGateway && (
            <button
              onClick={onBackToGateway}
              className="px-3.5 py-1.5 bg-[#C5A059] hover:bg-[#D4B06A] text-[#050505] text-xs font-mono font-bold transition-colors flex items-center space-x-2"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>← Back to Gateway</span>
            </button>
          )}

          <div className="flex items-center space-x-3">
            <BrandLogo size={28} />
            <span className="font-serif italic font-semibold text-lg text-[#E5E5E5]">DeployCore</span>
            <span className="text-[10px] font-mono bg-[#C5A059] text-[#050505] px-2 py-0.5 font-bold">
              👑 SuperAdmin Master Mode
            </span>
          </div>
        </div>

        {onBackToGateway && (
          <button
            onClick={onBackToGateway}
            className="px-3.5 py-1.5 bg-[#151515] hover:bg-white/10 text-xs text-[#E5E5E5] border border-white/10 transition-colors flex items-center space-x-2 font-mono"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[#C5A059]" />
            <span>Exit Master View</span>
          </button>
        )}
      </div>

      <div className="max-w-7xl mx-auto space-y-6 pb-16">
      {/* SuperAdmin Master Banner */}
      <div className="border-b border-[#C5A059]/40 pb-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 bg-[#C5A059]/5 p-6 border">
        <div className="flex items-center space-x-4">
          <div className="w-14 h-14 bg-[#C5A059] text-[#050505] font-bold flex items-center justify-center shrink-0">
            <Crown className="w-8 h-8" />
          </div>
          <div>
            <div className="flex items-center space-x-3">
              <h1 className="text-2xl font-light font-serif italic text-[#E5E5E5]">
                Master User Directory (SuperAdmin Only)
              </h1>
              <span className="text-xs font-mono bg-[#C5A059] text-[#050505] px-2 py-0.5 font-bold">
                👑 {usersList.length} Total Users Single View
              </span>
            </div>
            <p className="text-xs text-[#888888] mt-1">
              Centralized platform directory listing EVERY SINGLE USER across all tenant organizations in PostgreSQL.
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-3 shrink-0">
          {onBackToGateway && (
            <button
              onClick={onBackToGateway}
              className="px-3.5 py-2 bg-[#121212] hover:bg-white/10 text-xs text-[#C5A059] border border-white/10 transition-colors flex items-center space-x-1.5 font-mono font-semibold"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Gateway</span>
            </button>
          )}

          <button
            onClick={fetchMasterUsers}
            disabled={isLoading}
            className="px-4 py-2 bg-[#C5A059] hover:bg-[#D4B06A] text-[#050505] text-xs font-semibold transition-colors flex items-center space-x-2"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh All Accounts</span>
          </button>
        </div>
      </div>

      {/* Filter Controls Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-b border-white/10 pb-4">
        {/* Search */}
        <div className="relative">
          <Search className="w-4 h-4 text-[#888888] absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search email, ID, or organization..."
            className="w-full bg-[#050505] border border-white/10 pl-9 pr-3 py-1.5 text-xs text-[#E5E5E5] focus:outline-none focus:border-[#C5A059]"
          />
        </div>

        {/* Filter by Org */}
        <div className="flex items-center space-x-2">
          <label className="text-xs text-[#888888] shrink-0">Organization:</label>
          <select
            value={orgFilter}
            onChange={(e) => setOrgFilter(e.target.value)}
            className="w-full bg-[#050505] border border-white/10 px-2.5 py-1.5 text-xs text-[#E5E5E5] focus:outline-none focus:border-[#C5A059]"
          >
            <option value="ALL">All Workspaces ({uniqueOrgs.length})</option>
            {uniqueOrgs.map((org) => (
              <option key={org} value={org}>
                {org}
              </option>
            ))}
          </select>
        </div>

        {/* Filter by Role */}
        <div className="flex items-center space-x-2">
          <label className="text-xs text-[#888888] shrink-0">Access Role:</label>
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="w-full bg-[#050505] border border-white/10 px-2.5 py-1.5 text-xs text-[#E5E5E5] focus:outline-none focus:border-[#C5A059]"
          >
            <option value="ALL">All Roles</option>
            <option value="SuperAdmin">👑 SuperAdmin</option>
            <option value="Owner">👑 Owner</option>
            <option value="Admin">🛡️ Admin</option>
            <option value="Developer">💻 Developer</option>
            <option value="Viewer">👁️ Viewer</option>
          </select>
        </div>
      </div>

      {/* Master Users Table (EVERY SINGLE USER ON ONE PAGE) */}
      <div className="border border-white/10 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-white/10 text-[#888888] uppercase text-[10px] tracking-wider bg-[#080808]">
              <th className="py-3 px-4 font-normal">Account User</th>
              <th className="py-3 px-4 font-normal">Workspace Organization</th>
              <th className="py-3 px-4 font-normal">Access Role</th>
              <th className="py-3 px-4 font-normal">2FA Security</th>
              <th className="py-3 px-4 font-normal">Joined Date</th>
              <th className="py-3 px-4 font-normal text-right">Master Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5 bg-[#050505]">
            {filteredUsers.map((u) => {
              const isSelf = u.id === user.id;

              return (
                <tr key={u.id} className="hover:bg-white/[0.02] transition-colors">
                  {/* Account Email & ID */}
                  <td className="py-3 px-4 text-[#E5E5E5]">
                    <div className="flex items-center space-x-3">
                      <div className="w-9 h-9 bg-[#C5A059]/10 border border-[#C5A059]/30 text-[#C5A059] font-mono text-xs font-bold flex items-center justify-center shrink-0">
                        {u.avatarUrl ? (
                          <img src={u.avatarUrl} alt={u.email} className="w-full h-full object-cover" />
                        ) : (
                          u.email.substring(0, 2).toUpperCase()
                        )}
                      </div>
                      <div>
                        <div className="flex items-center space-x-2">
                          <span className="font-semibold text-[#E5E5E5]">{u.email}</span>
                          {isSelf && <span className="text-[10px] text-[#C5A059] font-mono">(You)</span>}
                        </div>
                        <span className="text-[10px] text-[#888888] font-mono block">ID: {u.id}</span>
                      </div>
                    </div>
                  </td>

                  {/* Organization Workspace */}
                  <td className="py-3 px-4">
                    <span className="text-xs text-[#E5E5E5] px-2 py-0.5 bg-white/5 border border-white/10">
                      {u.organization}
                    </span>
                  </td>

                  {/* Current Role Select */}
                  <td className="py-3 px-4">
                    <div className="inline-flex items-center space-x-2">
                      {updatingUserId === u.id && (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#C5A059]" />
                      )}
                      <select
                        value={u.role}
                        disabled={updatingUserId === u.id}
                        onChange={(e) =>
                          handleUpdateUser(u.id, u.email, e.target.value as UserRole, u.organization)
                        }
                        className="bg-[#121212] border border-white/10 px-2.5 py-1 text-xs text-[#C5A059] font-mono focus:outline-none focus:border-[#C5A059]"
                      >
                        <option value="SuperAdmin">👑 SuperAdmin</option>
                        <option value="Owner">👑 Owner</option>
                        <option value="Admin">🛡️ Admin</option>
                        <option value="Developer">💻 Developer</option>
                        <option value="Viewer">👁️ Viewer</option>
                      </select>
                    </div>
                  </td>

                  {/* 2FA Security */}
                  <td className="py-3 px-4">
                    <span className={`text-[10px] font-mono ${u.totpEnabled ? 'text-emerald-400' : 'text-[#888888]'}`}>
                      {u.totpEnabled ? '🟢 2FA Active' : '⚪ Disabled'}
                    </span>
                  </td>

                  {/* Joined Date */}
                  <td className="py-3 px-4 text-[#888888]">
                    {new Date(u.createdAt).toLocaleDateString()}
                  </td>

                  {/* Master Actions (Switch / Evict) */}
                  <td className="py-3 px-4 text-right">
                    <div className="flex items-center justify-end space-x-2">
                      <button
                        onClick={() => {
                          onSelectOrganization(u.organization, 'SuperAdmin');
                          onNotifyToast('Workspace Switch', `Switched into '${u.organization}' as SuperAdmin`, 'success');
                        }}
                        className="px-2.5 py-1 bg-[#151515] hover:bg-white/10 text-xs text-[#E5E5E5] border border-white/10 transition-colors flex items-center space-x-1"
                        title="Switch into user organization workspace"
                      >
                        <span>Access</span>
                        <ArrowRight className="w-3 h-3 text-[#C5A059]" />
                      </button>

                      {!isSelf && (
                        <button
                          onClick={() => setUserToDelete(u)}
                          className="p-1.5 bg-[#151515] hover:bg-red-500/20 text-[#888888] hover:text-red-400 border border-white/10 transition-colors"
                          title="Evict user permanently from PostgreSQL database"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}

            {filteredUsers.length === 0 && (
              <tr>
                <td colSpan={6} className="py-8 text-center text-[#888888]">
                  No platform users match the current search filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Eviction Confirmation Modal */}
      {userToDelete && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-[#0A0A0A] border border-red-500/30 p-6 max-w-md w-full space-y-4 font-mono">
            <div className="flex items-center space-x-2 text-red-400">
              <Trash2 className="w-5 h-5" />
              <h3 className="text-base font-serif italic text-[#E5E5E5]">Evict Account from Database?</h3>
            </div>

            <p className="text-xs text-[#888888]">
              Are you sure you want to permanently delete account <strong className="text-[#E5E5E5]">{userToDelete.email}</strong>? This action cannot be undone and will cascade delete all associated refresh tokens and security logs.
            </p>

            <div className="flex items-center justify-end space-x-3 pt-2">
              <button
                onClick={() => setUserToDelete(null)}
                className="px-3.5 py-1.5 text-xs text-[#888888] hover:text-white"
              >
                Cancel
              </button>

              <button
                onClick={handleEvictUser}
                disabled={deletingUserId === userToDelete.id}
                className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white text-xs font-semibold transition-colors disabled:opacity-50 flex items-center space-x-1.5"
              >
                {deletingUserId ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Evicting...</span>
                  </>
                ) : (
                  <span>Evict Account Permanently</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
      </div>
    </div>
  );
}
