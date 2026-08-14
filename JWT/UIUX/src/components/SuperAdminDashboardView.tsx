import React, { useState, useEffect } from 'react';
import { ShieldCheck, Crown, Users, Building2, Search, RefreshCw, ArrowRight, Activity, Cpu, Sparkles, Check, Database } from 'lucide-react';
import { User, UserRole } from '../types';
import { fetchSuperAdminStatsApi, fetchSuperAdminUsersApi, updateSuperAdminUserRoleApi } from '../lib/api';

interface SuperAdminUserItem {
  id: string;
  email: string;
  avatarUrl?: string;
  organization: string;
  role: UserRole;
  createdAt: string;
}

interface SuperAdminStats {
  totalUsers: number;
  totalOrganizations: number;
  totalAuditEvents: number;
  nodeEnvironment: string;
  databaseEngine: string;
  jwtIssuer: string;
}

interface SuperAdminDashboardViewProps {
  user: User;
  rawToken: string;
  onSelectOrganization: (orgName: string, role: UserRole) => void;
  onNotifyToast: (title: string, msg: string, type?: 'info' | 'success' | 'warning' | 'error') => void;
}

export function SuperAdminDashboardView({
  user,
  rawToken,
  onSelectOrganization,
  onNotifyToast,
}: SuperAdminDashboardViewProps) {
  const [usersList, setUsersList] = useState<SuperAdminUserItem[]>([]);
  const [stats, setStats] = useState<SuperAdminStats | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null);

  const fetchMasterData = async () => {
    try {
      setIsLoading(true);
      const [statsData, usersData] = await Promise.all([
        fetchSuperAdminStatsApi(rawToken),
        fetchSuperAdminUsersApi(rawToken),
      ]);

      if (statsData?.stats) {
        setStats(statsData.stats);
      }

      if (usersData?.users && Array.isArray(usersData.users)) {
        setUsersList(usersData.users);
      }
    } catch (err: unknown) {
      console.warn('Failed to load SuperAdmin master data:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchMasterData();
  }, [rawToken]);

  const handleMasterUserUpdate = async (userId: string, targetEmail: string, newRole?: UserRole, newOrg?: string) => {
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
        'SuperAdmin Master Update',
        `Updated ${targetEmail} (${newRole ? `Role: ${newRole}` : ''} ${newOrg ? `Org: ${newOrg}` : ''})`,
        'success'
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Master update failed';
      onNotifyToast('Update Failed', msg, 'error');
    } finally {
      setUpdatingUserId(null);
    }
  };

  const filteredUsers = usersList.filter(
    (u) =>
      u.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.organization.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.role.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const uniqueOrgs = Array.from(new Set(usersList.map((u) => u.organization)));

  return (
    <div className="space-y-8 max-w-7xl mx-auto my-4 font-mono pb-16">
      {/* SuperAdmin Master Banner */}
      <div className="border-b border-[#C5A059]/40 pb-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 bg-[#C5A059]/5 p-6 border">
        <div className="flex items-center space-x-4">
          <div className="w-14 h-14 bg-[#C5A059] text-[#050505] font-bold flex items-center justify-center shrink-0">
            <Crown className="w-8 h-8" />
          </div>
          <div>
            <div className="flex items-center space-x-3">
              <h1 className="text-2xl font-light font-serif italic text-[#E5E5E5]">
                SuperAdmin Master Control Center
              </h1>
              <span className="text-xs font-mono bg-[#C5A059] text-[#050505] px-2 py-0.5 font-bold">
                👑 SuperAdmin Master Mode
              </span>
            </div>
            <p className="text-xs text-[#888888] mt-1">
              Global platform administration across all tenant organizations, master role promotion/demotion, and cluster telemetry.
            </p>
          </div>
        </div>

        <button
          onClick={fetchMasterData}
          disabled={isLoading}
          className="px-4 py-2 bg-[#C5A059] hover:bg-[#D4B06A] text-[#050505] text-xs font-semibold transition-colors flex items-center space-x-2 shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          <span>Refresh Master Data</span>
        </button>
      </div>

      {/* Global Platform Metrics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
        <div className="border border-white/10 p-5 bg-[#080808]">
          <span className="text-xs text-[#888888] uppercase tracking-wider block">Total Platform Users</span>
          <div className="mt-2 flex items-baseline space-x-2">
            <span className="text-3xl font-light font-serif text-[#E5E5E5]">{stats?.totalUsers || usersList.length}</span>
            <span className="text-xs text-[#C5A059]">Registered Accounts</span>
          </div>
        </div>

        <div className="border border-white/10 p-5 bg-[#080808]">
          <span className="text-xs text-[#888888] uppercase tracking-wider block">Active Organizations</span>
          <div className="mt-2 flex items-baseline space-x-2">
            <span className="text-3xl font-light font-serif text-[#E5E5E5]">{stats?.totalOrganizations || uniqueOrgs.length}</span>
            <span className="text-xs text-[#C5A059]">Workspaces</span>
          </div>
        </div>

        <div className="border border-white/10 p-5 bg-[#080808]">
          <span className="text-xs text-[#888888] uppercase tracking-wider block">Platform Audit Stream</span>
          <div className="mt-2 flex items-baseline space-x-2">
            <span className="text-3xl font-light font-serif text-[#E5E5E5]">{stats?.totalAuditEvents || 48}</span>
            <span className="text-xs text-[#C5A059]">Security Logs Persisted</span>
          </div>
        </div>
      </div>

      {/* Cross-Organization Quick Switcher */}
      <div className="border-b border-white/10 pb-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-serif italic text-[#E5E5E5] flex items-center space-x-2">
            <Building2 className="w-4 h-4 text-[#C5A059]" />
            <span>Cross-Organization Master Access Switcher</span>
          </h2>
          <span className="text-xs text-[#888888]">1-Click Jump into Any Workspace as SuperAdmin</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {uniqueOrgs.map((orgName) => (
            <div
              key={orgName}
              className="border border-white/10 p-4 bg-[#050505] hover:border-[#C5A059]/40 transition-colors flex items-center justify-between"
            >
              <div>
                <span className="text-xs font-semibold text-[#E5E5E5] block truncate max-w-[150px]">{orgName}</span>
                <span className="text-[10px] text-[#888888]">
                  {usersList.filter((u) => u.organization === orgName).length} Members
                </span>
              </div>

              <button
                onClick={() => {
                  onSelectOrganization(orgName, 'SuperAdmin');
                  onNotifyToast('Workspace Switch', `Switched to workspace '${orgName}' as SuperAdmin`, 'success');
                }}
                className="px-2.5 py-1 bg-[#151515] hover:bg-white/10 text-[11px] text-[#E5E5E5] border border-white/10 transition-colors flex items-center space-x-1"
              >
                <span>Access</span>
                <ArrowRight className="w-3 h-3 text-[#C5A059]" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Global User Roster & Master Management */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-4">
          <h2 className="text-base font-serif italic text-[#E5E5E5] flex items-center space-x-2">
            <Users className="w-4 h-4 text-[#C5A059]" />
            <span>Platform-Wide User & Role Directory</span>
          </h2>

          <div className="relative max-w-md w-full">
            <Search className="w-4 h-4 text-[#888888] absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by user email, role, or organization..."
              className="w-full bg-[#050505] border border-white/10 pl-9 pr-3 py-1.5 text-xs text-[#E5E5E5] focus:outline-none focus:border-[#C5A059]"
            />
          </div>
        </div>

        <div className="border border-white/10 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/10 text-[#888888] uppercase text-[10px] tracking-wider bg-[#080808]">
                <th className="py-3 px-4 font-normal">Account User</th>
                <th className="py-3 px-4 font-normal">Assigned Organization</th>
                <th className="py-3 px-4 font-normal">Current Access Role</th>
                <th className="py-3 px-4 font-normal text-right">SuperAdmin Master Controls</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 bg-[#050505]">
              {filteredUsers.map((u) => (
                <tr key={u.id} className="hover:bg-white/[0.02] transition-colors">
                  {/* Account Email */}
                  <td className="py-3 px-4 text-[#E5E5E5]">
                    <div className="flex items-center space-x-3">
                      <div className="w-8 h-8 bg-[#C5A059]/10 border border-[#C5A059]/30 text-[#C5A059] font-mono text-xs font-bold flex items-center justify-center shrink-0">
                        {u.email.substring(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <span className="font-semibold text-[#E5E5E5] block">{u.email}</span>
                        <span className="text-[10px] text-[#888888] font-mono">ID: {u.id}</span>
                      </div>
                    </div>
                  </td>

                  {/* Organization */}
                  <td className="py-3 px-4 text-[#E5E5E5]">
                    <span className="px-2 py-0.5 bg-white/5 border border-white/10 text-xs">
                      {u.organization}
                    </span>
                  </td>

                  {/* Role */}
                  <td className="py-3 px-4">
                    <span className="text-xs text-[#C5A059] font-mono">
                      {u.role === 'SuperAdmin' && '👑 SuperAdmin'}
                      {u.role === 'Owner' && '👑 Owner'}
                      {u.role === 'Admin' && '🛡️ Admin'}
                      {u.role === 'Developer' && '💻 Developer'}
                      {u.role === 'Viewer' && '👁️ Viewer'}
                    </span>
                  </td>

                  {/* SuperAdmin Master Role & Org Controls */}
                  <td className="py-3 px-4 text-right">
                    <div className="inline-flex items-center space-x-2">
                      {updatingUserId === u.id && (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#C5A059]" />
                      )}
                      <select
                        value={u.role}
                        disabled={updatingUserId === u.id}
                        onChange={(e) =>
                          handleMasterUserUpdate(u.id, u.email, e.target.value as UserRole, u.organization)
                        }
                        className="bg-[#121212] border border-white/10 px-2 py-1 text-xs text-[#E5E5E5] focus:outline-none focus:border-[#C5A059]"
                      >
                        <option value="SuperAdmin">SuperAdmin</option>
                        <option value="Owner">Owner</option>
                        <option value="Admin">Admin</option>
                        <option value="Developer">Developer</option>
                        <option value="Viewer">Viewer</option>
                      </select>
                    </div>
                  </td>
                </tr>
              ))}

              {filteredUsers.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-[#888888]">
                    No accounts match the search query.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
