import React, { useState } from 'react';
import { MainTab, User } from '../types';
import { BrandLogo } from './BrandLogo';
import { 
  Bell, HelpCircle, LogOut, Code, UserCheck, Key, ShieldCheck, ChevronDown, 
  Menu, X, LayoutDashboard, Zap, Activity, Database, Settings, ShieldAlert, Sparkles,
  ChevronRight, ChevronLeft, Users, ArrowLeft, Crown
} from 'lucide-react';

interface NavbarProps {
  activeTab: MainTab;
  setActiveTab: (tab: MainTab) => void;
  user: User | null;
  onSignOut: () => void;
  onOpenJwtModal: () => void;
  onSwitchWorkspace?: () => void;
  isExpanded?: boolean;
  setIsExpanded?: (expanded: boolean | ((prev: boolean) => boolean)) => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  setActiveTab,
  user,
  onSignOut,
  onOpenJwtModal,
  onSwitchWorkspace,
  isExpanded: externalIsExpanded,
  setIsExpanded: externalSetIsExpanded,
}) => {
  const [internalExpanded, setInternalExpanded] = useState<boolean>(false);

  const isExpanded = externalIsExpanded !== undefined ? externalIsExpanded : internalExpanded;
  const toggleExpanded = () => {
    if (externalSetIsExpanded) {
      externalSetIsExpanded(!isExpanded);
    } else {
      setInternalExpanded(!internalExpanded);
    }
  };

  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);

  const [notifications, setNotifications] = useState([
    {
      id: 'notif_1',
      title: 'PostgreSQL Audit Event Logged',
      time: 'Just now',
      message: 'Recorded user session activity into PostgreSQL audit_logs table.',
    },
    {
      id: 'notif_2',
      title: 'RS256 Access Token Validated',
      time: '2m ago',
      message: 'Verified Bearer JWT signature via 2048-bit RSA public key.',
    },
    {
      id: 'notif_3',
      title: 'httpOnly Cookie Active',
      time: '5m ago',
      message: 'SameSite refresh token cookie synchronized with browser.',
    },
  ]);
  const [isClearingNotifications, setIsClearingNotifications] = useState(false);

  const handleMarkAllAsRead = () => {
    setIsClearingNotifications(true);
    setTimeout(() => {
      setNotifications([]);
      setIsClearingNotifications(false);
    }, 500);
  };

  const userInitials = (user?.name || user?.email || 'U').substring(0, 2).toUpperCase();

  const navItems = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'members', label: 'Members', icon: Users },
    { id: 'integrations', label: 'Integrations', icon: Zap },
    { id: 'activity', label: 'Activity Audit', icon: Activity },
    { id: 'database', label: 'Database ERD', icon: Database },
    { id: 'security', label: 'Rate Limiting', icon: ShieldAlert },
    { id: 'settings', label: 'Settings & Profile', icon: Settings },
  ];

  return (
    <aside
      className={`fixed top-0 left-0 bottom-0 z-50 bg-[#050505] border-r border-white/10 flex flex-col justify-between transition-all duration-300 font-mono text-xs ${
        isExpanded ? 'w-64' : 'w-16'
      }`}
    >
      {/* Top Header: Logo & Toggle Area */}
      <div 
        onClick={toggleExpanded}
        className="p-3 border-b border-white/10 flex items-center justify-between cursor-pointer hover:bg-white/5 transition-colors select-none"
        title={isExpanded ? 'Click to collapse sidebar' : 'Click to expand sidebar'}
      >
        <div className="flex items-center space-x-3 overflow-hidden text-left min-w-0">
          {/* Logo icon always visible & unobstructed */}
          <div className="shrink-0">
            <BrandLogo size={26} className="w-6.5 h-6.5" />
          </div>
          {/* Name visible ONLY when extended */}
          {isExpanded && (
            <span className="font-serif italic font-semibold text-[#E5E5E5] text-base tracking-tight truncate animate-in fade-in duration-200">
              DeployCore
            </span>
          )}
        </div>
      </div>

      {/* Switch Workspace Back Button */}
      {onSwitchWorkspace && (
        <div className="p-2 border-b border-white/10">
          <button
            onClick={onSwitchWorkspace}
            title="Return to Organization Selection Gateway"
            className={`w-full flex items-center ${
              isExpanded ? 'justify-start space-x-2 px-2.5 py-1.5' : 'justify-center p-2'
            } bg-[#121212] hover:bg-white/10 text-[#C5A059] border border-white/10 text-[11px] font-semibold transition-colors`}
          >
            <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
            {isExpanded && <span className="truncate">Switch Workspace</span>}
          </button>
        </div>
      )}

      {/* Navigation Items */}
      <div className="flex-1 py-4 overflow-y-auto overflow-x-hidden space-y-1 px-2">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;

          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id as MainTab)}
              title={!isExpanded ? item.label : undefined}
              className={`w-full flex items-center ${
                isExpanded ? 'justify-start space-x-3 px-3 py-2.5' : 'justify-center p-2.5'
              } transition-all relative ${
                isActive
                  ? 'bg-white/10 text-[#E5E5E5] font-semibold border-l-2 border-[#C5A059]'
                  : 'text-[#888888] hover:text-[#E5E5E5] hover:bg-white/5'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#C5A059]' : 'text-[#888888]'}`} />
              {isExpanded && <span className="truncate text-xs font-mono">{item.label}</span>}
            </button>
          );
        })}
      </div>

      {/* Bottom Controls: Notifications, User Profile */}
      <div className="p-3 border-t border-white/10 space-y-2 bg-[#080808]">

        {/* Notifications Button & Dropdown */}
        <div className="relative">
          <button
            onClick={() => setShowNotifications(!showNotifications)}
            title="System Notifications"
            className={`w-full flex items-center ${
              isExpanded ? 'justify-between px-3 py-2' : 'justify-center p-2'
            } text-[#888888] hover:text-[#E5E5E5] hover:bg-white/5 transition-colors border border-white/5 relative`}
          >
            <div className="flex items-center space-x-3">
              <div className="relative shrink-0">
                <Bell className="w-4 h-4 text-[#C5A059]" />
                {notifications.length > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 w-2 h-2 bg-[#C5A059] animate-pulse"></span>
                )}
              </div>
              {isExpanded && <span className="text-xs">Notifications</span>}
            </div>

            {isExpanded && notifications.length > 0 && (
              <span className="text-[10px] text-[#C5A059] bg-[#C5A059]/10 px-1.5 py-0.5 border border-[#C5A059]/20 font-mono">
                {notifications.length}
              </span>
            )}
          </button>

          {/* Notifications Modal Overlay / Popover */}
          {showNotifications && (
            <div className={`absolute bottom-12 ${isExpanded ? 'left-0 w-64' : 'left-14 w-72'} bg-[#080808] border border-white/10 shadow-2xl p-4 z-50 animate-in fade-in zoom-in-95 space-y-3`}>
              <div className="flex items-center justify-between pb-2 border-b border-white/10">
                <div className="flex items-center space-x-2">
                  <span className="text-xs font-medium text-[#E5E5E5]">Notifications</span>
                  {notifications.length > 0 && (
                    <span className="text-[10px] text-[#C5A059] bg-[#C5A059]/10 px-1.5 py-0.5 border border-[#C5A059]/20 font-mono">
                      {notifications.length} new
                    </span>
                  )}
                </div>
                {notifications.length > 0 && (
                  <button
                    onClick={handleMarkAllAsRead}
                    className="text-[10px] text-[#C5A059] hover:underline font-mono"
                  >
                    Clear All
                  </button>
                )}
              </div>

              <div className={`space-y-2 text-xs transition-all duration-500 max-h-48 overflow-y-auto ${isClearingNotifications ? 'opacity-0 scale-95' : 'opacity-100'}`}>
                {notifications.map((n) => (
                  <div key={n.id} className="p-2 bg-[#121212] border border-white/5 space-y-1">
                    <div className="flex items-center justify-between text-[#E5E5E5] font-medium text-[11px]">
                      <span className="truncate">{n.title}</span>
                      <span className="text-[9px] text-[#888888] font-mono shrink-0 ml-1">{n.time}</span>
                    </div>
                    <p className="text-[10px] text-[#888888] leading-tight">{n.message}</p>
                  </div>
                ))}
                {notifications.length === 0 && (
                  <div className="py-4 text-center text-[11px] text-[#888888] font-mono">
                    No unread notifications.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* User Profile Card / Menu */}
        {user && (
          <div className="relative pt-1 border-t border-white/10">
            <button
              onClick={() => setShowProfileMenu(!showProfileMenu)}
              className={`w-full flex items-center ${
                isExpanded ? 'justify-between p-2' : 'justify-center p-1.5'
              } hover:bg-white/5 transition-colors group`}
              title={!isExpanded ? `${user.name} (${user.role})` : undefined}
            >
              <div className="flex items-center space-x-2.5 min-w-0">
                {user.avatarUrl ? (
                  <img
                    src={user.avatarUrl}
                    alt={user.name}
                    className="w-7 h-7 object-cover border border-[#C5A059]/60 shrink-0"
                  />
                ) : (
                  <div className="w-7 h-7 bg-[#151515] border border-[#C5A059]/60 flex items-center justify-center font-bold text-[#C5A059] shrink-0 text-[10px]">
                    {userInitials}
                  </div>
                )}

                {isExpanded && (
                  <div className="min-w-0 text-left">
                    <p className="text-[#E5E5E5] font-semibold text-[11px] truncate leading-tight">{user.name}</p>
                    <p className="text-[#888888] text-[9px] truncate font-mono">{user.role}</p>
                  </div>
                )}
              </div>

              {isExpanded && <ChevronDown className="w-3.5 h-3.5 text-[#888888] shrink-0" />}
            </button>

            {/* Profile Context Dropdown */}
            {showProfileMenu && (
              <div className={`absolute bottom-12 ${isExpanded ? 'left-0 w-60' : 'left-14 w-56'} bg-[#080808] border border-white/10 shadow-2xl py-1 z-50 animate-in fade-in zoom-in-95`}>
                <div className="px-3 py-2 border-b border-white/10">
                  <p className="text-xs font-medium text-[#E5E5E5] truncate">{user.name}</p>
                  <p className="text-[11px] text-[#888888] truncate font-mono">{user.email}</p>
                  <div className="mt-1 flex items-center space-x-1.5">
                    <span className="inline-block w-1.5 h-1.5 bg-[#C5A059]"></span>
                    <span className="text-[10px] text-[#888888]">{user.role} • {user.organization}</span>
                  </div>
                </div>

                <button
                  onClick={() => {
                    setActiveTab('settings');
                    setShowProfileMenu(false);
                  }}
                  className="w-full text-left px-3 py-2 text-xs text-[#E5E5E5] hover:bg-white/5 flex items-center space-x-2 transition-colors"
                >
                  <UserCheck className="w-3.5 h-3.5 text-[#C5A059]" />
                  <span>Profile Settings</span>
                </button>

                <button
                  onClick={() => {
                    onOpenJwtModal();
                    setShowProfileMenu(false);
                  }}
                  className="w-full text-left px-3 py-2 text-xs text-[#E5E5E5] hover:bg-white/5 flex items-center space-x-2 transition-colors"
                >
                  <Key className="w-3.5 h-3.5 text-[#888888]" />
                  <span>Inspect JWT Token Claims</span>
                </button>

                <div className="border-t border-white/10 my-1"></div>

                <button
                  onClick={() => {
                    setShowProfileMenu(false);
                    onSignOut();
                  }}
                  className="w-full text-left px-3 py-2 text-xs text-[#FF4D4D] hover:bg-[#FF4D4D]/10 flex items-center space-x-2 transition-colors font-mono"
                >
                  <LogOut className="w-3.5 h-3.5 text-[#FF4D4D]" />
                  <span>Sign Out</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
};
