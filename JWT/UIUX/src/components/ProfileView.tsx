import React, { useState, useRef } from 'react';
import { User, UserRole } from '../types';
import { deleteAccountApi, updateAvatarApi } from '../lib/api';
import { User as UserIcon, ShieldAlert, Trash2, Key, Calendar, Building, Mail, Sparkles, AlertTriangle, Camera, Upload, Users } from 'lucide-react';

interface ProfileViewProps {
  user: User;
  rawToken: string;
  onDeleteAccountSuccess: () => void;
  onUpdateAvatar: (newAvatarUrl: string) => void;
  onNotifyToast: (title: string, message: string, type?: 'success' | 'error' | 'info') => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  user,
  rawToken,
  onDeleteAccountSuccess,
  onUpdateAvatar,
  onNotifyToast,
}) => {
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [organization, setOrganization] = useState(user.organization || 'None');
  const [role, setRole] = useState<UserRole>((user.role as UserRole) || 'Owner');
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  const [orgMembers, setOrgMembers] = useState<Array<{ id: string; email: string; avatarUrl?: string; organization?: string; role?: string; createdAt: string }>>([]);
  const [isLoadingMembers, setIsLoadingMembers] = useState(true);

  React.useEffect(() => {
    if (!rawToken) return;
    const loadOrgMembers = async () => {
      try {
        const { fetchOrgMembersApi } = await import('../lib/api');
        const data = await fetchOrgMembersApi(rawToken);
        if (data && Array.isArray(data.members)) {
          setOrgMembers(data.members);
        }
      } catch (err: unknown) {
        console.warn('Failed to load organization members:', err);
      } finally {
        setIsLoadingMembers(false);
      }
    };
    loadOrgMembers();
  }, [rawToken, user.organization]);

  const handleSaveOrganizationProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rawToken) return;
    setIsSavingProfile(true);
    try {
      const { updateProfileApi } = await import('../lib/api');
      await updateProfileApi(rawToken, organization, role);
      onNotifyToast('Profile Updated', 'Organization name and developer role saved to PostgreSQL.', 'success');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update profile';
      onNotifyToast('Update Error', msg, 'error');
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (confirmText.trim().toLowerCase() !== 'delete') return;

    setIsDeleting(true);
    try {
      await deleteAccountApi(rawToken);
      onNotifyToast('Account Deleted', 'Your account has been permanently removed from PostgreSQL.', 'info');
      onDeleteAccountSuccess();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to delete account';
      onNotifyToast('Error', msg, 'error');
      setIsDeleting(false);
    }
  };

  const handleAvatarFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      onNotifyToast('Invalid File', 'Please select a valid image file (PNG, JPG, SVG, WebP).', 'error');
      return;
    }

    if (file.size > 3 * 1024 * 1024) {
      onNotifyToast('File Too Large', 'Please select an image smaller than 3MB.', 'error');
      return;
    }

    setIsUploading(true);

    const reader = new FileReader();
    reader.onload = async () => {
      const base64Url = reader.result as string;
      try {
        if (rawToken) {
          await updateAvatarApi(rawToken, base64Url);
        }
        onUpdateAvatar(base64Url);
        onNotifyToast('Avatar Photo Updated', 'Your new profile avatar photo was stored in PostgreSQL.', 'success');
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Failed to update avatar photo';
        onNotifyToast('Upload Error', msg, 'error');
      } finally {
        setIsUploading(false);
      }
    };
    reader.onerror = () => {
      setIsUploading(false);
      onNotifyToast('Read Error', 'Failed to read image file.', 'error');
    };
    reader.readAsDataURL(file);
  };

  // Helper to generate initials avatar if user avatarUrl is null
  const userInitials = (user.name || user.email || 'U').substring(0, 2).toUpperCase();

  return (
    <div className="space-y-8 pb-16 max-w-4xl mx-auto pt-2">
      {/* Hidden File Input */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleAvatarFileSelect}
        accept="image/*"
        className="hidden"
      />

      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/10 pb-5">
        <div>
          <div className="flex items-center space-x-3">
            <h1 className="text-3xl font-light font-serif italic text-[#E5E5E5] tracking-tight">User Account & Profile</h1>
            <span className="inline-flex items-center space-x-1.5 px-2.5 py-0.5 rounded-full text-xs font-mono bg-[#C5A059]/10 text-[#C5A059] border border-[#C5A059]/20">
              <Sparkles className="w-3 h-3 text-[#C5A059]" />
              <span>PostgreSQL Account</span>
            </span>
          </div>
          <p className="text-xs text-[#888888] mt-1">
            Manage your custom avatar photo, developer identity, security tokens, and organization profile.
          </p>
        </div>
      </div>

      <div className="border-b border-white/10 pb-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6 pb-6 border-b border-white/10">
          <div className="flex items-center space-x-5">
            <div className="relative group">
              {user.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt={user.name}
                  className="w-20 h-20 border-2 border-[#C5A059]/60 object-cover"
                />
              ) : (
                <div className="w-20 h-20 border-2 border-[#C5A059]/60 bg-[#151515] flex items-center justify-center text-xl font-mono font-bold text-[#C5A059]">
                  {userInitials}
                </div>
              )}
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploading}
                title="Upload custom avatar photo"
                className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white cursor-pointer"
              >
                <Camera className="w-6 h-6 text-[#C5A059]" />
              </button>
            </div>

            <div>
              <h2 className="text-xl font-medium text-[#E5E5E5]">{user.name}</h2>
              <p className="text-xs text-[#888888] font-mono mt-0.5">{user.email}</p>
              <div className="mt-2 flex items-center space-x-2">
                <span className="px-2 py-0.5 text-[10px] font-mono bg-[#C5A059]/10 text-[#C5A059] border border-[#C5A059]/20">
                  {user.role} • {user.organization}
                </span>
              </div>
            </div>
          </div>

          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={isUploading}
            className="px-4 py-2 bg-[#151515] hover:bg-white/10 text-xs font-mono font-medium text-[#E5E5E5] border border-white/10 transition-colors flex items-center space-x-2 self-start sm:self-center"
          >
            <Upload className="w-3.5 h-3.5 text-[#C5A059]" />
            <span>{isUploading ? 'Uploading...' : 'Upload Photo'}</span>
          </button>
        </div>

        <form onSubmit={handleSaveOrganizationProfile} className="space-y-4">
          <div className="flex items-center justify-between border-b border-white/10 pb-2">
            <h3 className="text-xs font-mono font-semibold text-[#E5E5E5] flex items-center space-x-2">
              <Building className="w-3.5 h-3.5 text-[#C5A059]" />
              <span>Edit Developer & Organization Profile</span>
            </h3>
            <button
              type="submit"
              disabled={isSavingProfile}
              className="px-3 py-1 bg-[#C5A059] hover:bg-[#D4B06A] text-[#050505] text-xs font-semibold transition-colors disabled:opacity-50"
            >
              {isSavingProfile ? 'Saving...' : 'Save Profile'}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-mono">
            <div className="border border-white/10 p-3 space-y-1.5">
              <label className="block text-[11px] text-[#888888]">Organization Name</label>
              <input
                type="text"
                value={organization}
                onChange={(e) => setOrganization(e.target.value)}
                placeholder="e.g. Acme Corp Labs"
                className="w-full bg-[#050505] border border-white/10 px-2.5 py-1.5 text-xs text-[#E5E5E5] focus:outline-none focus:border-[#C5A059]"
              />
            </div>

            <div className="border border-white/10 p-3 space-y-1.5">
              <label className="block text-[11px] text-[#888888]">Assigned Role</label>
              <div className="w-full bg-[#050505] border border-white/10 px-2.5 py-1.5 text-xs text-[#C5A059] flex items-center justify-between">
                <span>{user.role}</span>
                <span className="text-[10px] text-[#888888]">Managed via Members Page</span>
              </div>
            </div>
          </div>
        </form>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-mono pt-2">
          <div className="border border-white/10 p-4 space-y-1">
            <div className="flex items-center space-x-2 text-[#888888] text-[11px]">
              <Key className="w-3.5 h-3.5 text-[#C5A059]" />
              <span>User ID</span>
            </div>
            <p className="text-[#E5E5E5] font-mono text-[11px] truncate">{user.id}</p>
          </div>

          <div className="border border-white/10 p-4 space-y-1">
            <div className="flex items-center space-x-2 text-[#888888] text-[11px]">
              <Mail className="w-3.5 h-3.5 text-[#C5A059]" />
              <span>Verified Email</span>
            </div>
            <p className="text-[#E5E5E5] font-mono text-[11px] truncate">{user.email}</p>
          </div>
        </div>
      </div>

      <div className="border-b border-white/10 pb-8 space-y-4">
        <div className="flex items-center justify-between border-b border-white/10 pb-2">
          <h3 className="text-xs font-mono font-semibold text-[#E5E5E5] flex items-center space-x-2">
            <Users className="w-3.5 h-3.5 text-[#C5A059]" />
            <span>Organization Members & Participants ({orgMembers.length})</span>
          </h3>
          <span className="text-[11px] text-[#888888] font-mono">{organization}</span>
        </div>

        {isLoadingMembers ? (
          <p className="text-xs text-[#888888] font-mono py-2">Loading organization teammates...</p>
        ) : orgMembers.length === 0 ? (
          <p className="text-xs text-[#888888] font-mono py-2">No other teammates found in this organization.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono">
            {orgMembers.map((member) => (
              <div
                key={member.id}
                className="flex items-center justify-between p-3 border border-white/10 bg-[#050505] space-x-3"
              >
                <div className="flex items-center space-x-3 min-w-0">
                  <div className="w-8 h-8 bg-[#C5A059]/20 border border-[#C5A059]/40 text-[#C5A059] flex items-center justify-center font-bold text-xs shrink-0 overflow-hidden">
                    {member.avatarUrl ? (
                      <img src={member.avatarUrl} alt="Avatar" className="w-full h-full object-cover" />
                    ) : (
                      (member.email || 'U').substring(0, 2).toUpperCase()
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-[#E5E5E5] font-semibold truncate text-[11px]">{member.email}</p>
                    <p className="text-[10px] text-[#888888]">Joined {new Date(member.createdAt).toLocaleDateString()}</p>
                  </div>
                </div>
                <span className="px-2 py-0.5 text-[10px] bg-white/5 text-[#C5A059] border border-[#C5A059]/30 shrink-0">
                  {member.role || 'Member'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="border-b border-[#FF4D4D]/20 pb-8 space-y-4">
        <div className="flex items-center space-x-3 text-[#FF4D4D]">
          <ShieldAlert className="w-5 h-5" />
          <h3 className="text-base font-semibold">Danger Zone</h3>
        </div>

        <p className="text-xs text-[#888888] leading-relaxed">
          Permanently delete your account and all associated resources from the PostgreSQL database. Once deleted, your custom avatar, active JWT refresh tokens, telemetry events, and audit logs will be permanently erased.
        </p>

        <div className="pt-2">
          <button
            onClick={() => setShowDeleteModal(true)}
            className="px-4 py-2 bg-[#FF4D4D]/10 hover:bg-[#FF4D4D]/20 text-[#FF4D4D] border border-[#FF4D4D]/30 font-semibold text-xs transition-colors flex items-center space-x-2"
          >
            <Trash2 className="w-4 h-4" />
            <span>Delete Account Permanently</span>
          </button>
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#080808] border border-[#FF4D4D]/30 rounded-xl w-full max-w-md p-6 space-y-4 shadow-2xl animate-in fade-in zoom-in-95">
            <div className="flex items-center space-x-3 text-[#FF4D4D]">
              <AlertTriangle className="w-6 h-6" />
              <h3 className="text-lg font-serif italic font-semibold text-[#E5E5E5]">Delete User Account</h3>
            </div>

            <p className="text-xs text-[#888888] leading-relaxed">
              This action is <strong className="text-[#FF4D4D]">IRREVERSIBLE</strong>. Your account record in PostgreSQL (<span className="font-mono text-[#E5E5E5]">{user.email}</span>) and all active refresh tokens will be destroyed immediately.
            </p>

            <div className="space-y-1">
              <label className="block text-xs text-[#888888] font-mono">
                Type <span className="text-[#FF4D4D] font-bold">DELETE</span> to confirm:
              </label>
              <input
                type="text"
                value={confirmText}
                onChange={(e) => setConfirmText(e.target.value)}
                placeholder="DELETE"
                className="w-full bg-[#050505] border border-white/10 rounded px-3 py-2 text-xs text-[#E5E5E5] font-mono focus:outline-none focus:border-[#FF4D4D]"
              />
            </div>

            <div className="flex items-center justify-end space-x-3 pt-4 border-t border-white/10">
              <button
                type="button"
                onClick={() => {
                  setShowDeleteModal(false);
                  setConfirmText('');
                }}
                className="px-3.5 py-1.5 rounded hover:bg-white/5 text-[#888888] hover:text-[#E5E5E5] text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={confirmText.trim().toLowerCase() !== 'delete' || isDeleting}
                onClick={handleDeleteAccount}
                className="px-4 py-1.5 bg-[#FF4D4D] disabled:opacity-40 text-white font-semibold text-xs rounded hover:bg-[#E63939] transition-colors flex items-center space-x-1.5"
              >
                {isDeleting ? (
                  <span>Deleting...</span>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Confirm Delete</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
