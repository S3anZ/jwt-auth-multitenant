import React, { useState, useEffect } from 'react';
import { Users, Search, ShieldCheck, RefreshCw, Lock, Sparkles, UserCheck, AlertTriangle, ArrowLeft, LogOut } from 'lucide-react';
import { User, UserRole } from '../types';
import { leaveOrganizationApi, fetchOrgMembersApi, updateMemberRoleApi } from '../lib/api';

interface MemberItem {
  id: string;
  email: string;
  avatarUrl?: string;
  organization?: string;
  role: UserRole;
  createdAt: string;
}

interface MembersViewProps {
  user: User;
  rawToken: string;
  onSwitchWorkspace?: () => void;
  onLeaveOrganization?: () => void;
  onNotifyToast: (title: string, msg: string, type?: 'info' | 'success' | 'warning' | 'error') => void;
}

export function MembersView({ user, rawToken, onSwitchWorkspace, onLeaveOrganization, onNotifyToast }: MembersViewProps) {
  const [members, setMembers] = useState<MemberItem[]>([]);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [updatingMemberId, setUpdatingMemberId] = useState<string | null>(null);
  const [showLeaveModal, setShowLeaveModal] = useState<boolean>(false);
  const [isLeaving, setIsLeaving] = useState<boolean>(false);

  const isManagementAllowed = ['SuperAdmin', 'Owner', 'Admin'].includes(user.role);

  const handleLeaveOrg = async () => {
    try {
      setIsLeaving(true);
      await leaveOrganizationApi(rawToken, user.id);
      onNotifyToast('Left Organization', `You have left ${user.organization}. Active sessions cleared. Audit logs retained.`, 'warning');
      setShowLeaveModal(false);
      if (onLeaveOrganization) {
        onLeaveOrganization();
      } else if (onSwitchWorkspace) {
        onSwitchWorkspace();
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to leave organization';
      onNotifyToast('Action Failed', msg, 'error');
    } finally {
      setIsLeaving(false);
    }
  };

  const fetchMembers = async () => {
    try {
      setIsLoading(true);
      const data = await fetchOrgMembersApi(rawToken);
      if (data.members && Array.isArray(data.members)) {
        setMembers(data.members as MemberItem[]);
      }
    } catch (err: unknown) {
      console.warn('Failed to load organization members:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchMembers();
  }, [rawToken]);

  const handleRoleChange = async (memberId: string, memberEmail: string, newRole: UserRole) => {
    if (!isManagementAllowed) {
      onNotifyToast('Access Restricted', 'Only Owner or Admin can update member roles.', 'warning');
      return;
    }

    setUpdatingMemberId(memberId);
    try {
      await updateMemberRoleApi(rawToken, memberId, newRole);

      setMembers((prev) =>
        prev.map((m) => (m.id === memberId ? { ...m, role: newRole } : m))
      );

      onNotifyToast('Role Updated', `Updated role for ${memberEmail} to ${newRole}`, 'success');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update member role';
      onNotifyToast('Update Failed', msg, 'error');
    } finally {
      setUpdatingMemberId(null);
    }
  };

  const filteredMembers = members.filter(
    (m) =>
      m.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      m.role.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="space-y-6 max-w-6xl mx-auto my-4 font-mono pb-12">
      {/* Header Banner */}
      <div className="border-b border-white/10 pb-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="flex items-center space-x-4">
          <div className="w-12 h-12 bg-[#C5A059]/10 border border-[#C5A059]/30 text-[#C5A059] flex items-center justify-center">
            <Users className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h2 className="text-xl font-light font-serif italic text-[#E5E5E5]">
                Organization Members & Access Control
              </h2>
              <span className="text-[10px] text-[#C5A059]">
                🟢 {user.organization} • {members.length} Members
              </span>
            </div>
            <p className="text-xs text-[#888888] mt-1">
              Manage organization team members, assign access privileges, and review role permissions.
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-3 shrink-0">
          <button
            onClick={() => setShowLeaveModal(true)}
            className="px-3.5 py-2 bg-red-950/20 hover:bg-red-900/30 text-xs text-red-400 border border-red-900/40 transition-colors flex items-center space-x-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Leave Organization</span>
          </button>

          {onSwitchWorkspace && (
            <button
              onClick={onSwitchWorkspace}
              className="px-3.5 py-2 bg-[#121212] hover:bg-white/10 text-xs text-[#C5A059] border border-white/10 transition-colors flex items-center space-x-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Switch Workspace</span>
            </button>
          )}

          <button
            onClick={fetchMembers}
            disabled={isLoading}
            className="px-4 py-2 bg-[#151515] hover:bg-white/10 text-xs text-[#E5E5E5] border border-white/10 transition-colors flex items-center space-x-2"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#C5A059] ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh Roster</span>
          </button>
        </div>
      </div>

      {/* Search Filter & Role Permission Notice */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div className="relative max-w-md w-full">
          <Search className="w-4 h-4 text-[#888888] absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search team members by email or role..."
            className="w-full bg-[#050505] border border-white/10 pl-9 pr-3 py-1.5 text-xs text-[#E5E5E5] focus:outline-none focus:border-[#C5A059]"
          />
        </div>

        <div className="text-xs text-[#888888] flex items-center space-x-1.5">
          {isManagementAllowed ? (
            <span className="text-[#C5A059] flex items-center space-x-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>You have Role Management permissions ({user.role})</span>
            </span>
          ) : (
            <span className="text-[#888888] flex items-center space-x-1">
              <Lock className="w-3.5 h-3.5 text-[#888888]" />
              <span>Read-Only View ({user.role} role cannot alter access)</span>
            </span>
          )}
        </div>
      </div>

      {/* Members List Table */}
      <div className="border border-white/10 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-white/10 text-[#888888] uppercase text-[10px] tracking-wider bg-[#080808]">
              <th className="py-3 px-4 font-normal">Member</th>
              <th className="py-3 px-4 font-normal">Joined Date</th>
              <th className="py-3 px-4 font-normal">Access Role</th>
              <th className="py-3 px-4 font-normal text-right">Role Management</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5 bg-[#050505]">
            {filteredMembers.map((m) => {
              const isCurrentUser = m.id === user.id;
              const isTargetOwner = m.role === 'Owner';
              const canEditThisMember =
                isManagementAllowed &&
                !isCurrentUser &&
                (user.role === 'SuperAdmin' || !isTargetOwner);

              return (
                <tr key={m.id} className="hover:bg-white/[0.02] transition-colors">
                  {/* Member Name / Email */}
                  <td className="py-3 px-4 text-[#E5E5E5]">
                    <div className="flex items-center space-x-3">
                      <div className="w-8 h-8 bg-[#151515] border border-white/10 font-mono text-xs text-[#C5A059] font-bold flex items-center justify-center shrink-0">
                        {m.avatarUrl ? (
                          <img src={m.avatarUrl} alt={m.email} className="w-full h-full object-cover" />
                        ) : (
                          m.email.substring(0, 2).toUpperCase()
                        )}
                      </div>
                      <div>
                        <div className="flex items-center space-x-2">
                          <span className="font-semibold text-[#E5E5E5]">{m.email}</span>
                          {isCurrentUser && (
                            <span className="text-[10px] text-[#C5A059] font-mono">(You)</span>
                          )}
                        </div>
                        <span className="text-[10px] text-[#888888] block">{m.organization}</span>
                      </div>
                    </div>
                  </td>

                  {/* Joined Date */}
                  <td className="py-3 px-4 text-[#888888]">
                    {new Date(m.createdAt).toLocaleDateString()}
                  </td>

                  {/* Access Role Badge */}
                  <td className="py-3 px-4">
                    <span className="text-xs text-[#C5A059] font-mono">
                      {m.role === 'SuperAdmin' && '👑 SuperAdmin'}
                      {m.role === 'Owner' && '👑 Owner'}
                      {m.role === 'Admin' && '🛡️ Admin'}
                      {m.role === 'Developer' && '💻 Developer'}
                      {m.role === 'Viewer' && '👁️ Viewer'}
                    </span>
                  </td>

                  {/* Role Selection Dropdown */}
                  <td className="py-3 px-4 text-right">
                    {canEditThisMember ? (
                      <div className="inline-flex items-center space-x-2">
                        {updatingMemberId === m.id && (
                          <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#C5A059]" />
                        )}
                        <select
                          value={m.role}
                          disabled={updatingMemberId === m.id}
                          onChange={(e) =>
                            handleRoleChange(m.id, m.email, e.target.value as UserRole)
                          }
                          className="bg-[#121212] border border-white/10 px-2.5 py-1 text-xs text-[#E5E5E5] focus:outline-none focus:border-[#C5A059]"
                        >
                          <option value="Owner">Owner</option>
                          <option value="Admin">Admin</option>
                          <option value="Developer">Developer</option>
                          <option value="Viewer">Viewer</option>
                        </select>
                      </div>
                    ) : (
                      <span className="text-[11px] text-[#888888] italic">
                        {isCurrentUser
                          ? 'Self-role immutable'
                          : isTargetOwner
                          ? 'Owner protected'
                          : 'Read-only'}
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}

            {filteredMembers.length === 0 && (
              <tr>
                <td colSpan={4} className="py-8 text-center text-[#888888]">
                  No organization members match search query.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Leave Organization Confirmation Modal */}
      {showLeaveModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#0D0D0D] border border-red-900/50 max-w-md w-full p-6 space-y-4 shadow-2xl font-mono">
            <div className="flex items-center space-x-3 text-red-400">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h3 className="text-base font-medium">Leave Organization '{user.organization}'?</h3>
            </div>

            <div className="space-y-2 text-xs text-[#AAAAAA] leading-relaxed">
              <p>
                Are you sure you want to leave <strong className="text-white">{user.organization}</strong>?
              </p>
              <ul className="list-disc list-inside space-y-1 text-[#888888]">
                <li>Your organization membership access will be revoked.</li>
                <li>Your active sessions, passkeys, and connected OAuth accounts will be cleared.</li>
                <li className="text-emerald-400 font-semibold">SECURITY AUDIT LOGS WILL BE KEPT INTACT for compliance.</li>
              </ul>
            </div>

            <div className="flex items-center justify-end space-x-3 pt-3 border-t border-white/10">
              <button
                onClick={() => setShowLeaveModal(false)}
                disabled={isLeaving}
                className="px-4 py-2 bg-[#181818] hover:bg-white/10 text-xs text-[#E5E5E5] border border-white/10 transition-colors"
              >
                Cancel
              </button>

              <button
                onClick={handleLeaveOrg}
                disabled={isLeaving}
                className="px-4 py-2 bg-red-900 hover:bg-red-800 text-xs text-white transition-colors flex items-center space-x-2 font-semibold"
              >
                {isLeaving ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Leaving...</span>
                  </>
                ) : (
                  <>
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Confirm & Leave Organization</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
