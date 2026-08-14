import React, { useState, useEffect } from 'react';
import { User, JwtClaims, CommitItem, EnvVarItem, SubTab } from '../types';
import { fetchTelemetryApi, fetchActivityLogsApi, API_BASE_URL } from '../lib/api';
import { ErrorBoundary } from './ErrorBoundary';
import { PasskeysView } from './PasskeysView';
import { TwoFactorView } from './TwoFactorView';
import { ConnectedAccountsView } from './ConnectedAccountsView';
import { RateLimiterView } from './RateLimiterView';
import { ActivityStreamView } from './ActivityStreamView';
import { DatabaseInspectorView } from './DatabaseInspectorView';
import { 
  ExternalLink, Plus, GitBranch, RefreshCw, Copy, Check, 
  Clock, Key, Eye, EyeOff, Lock, Sparkles, Activity, CheckCircle2, AlertTriangle, Cpu
} from 'lucide-react';

interface DashboardViewProps {
  user: User;
  rawToken: string;
  jwtClaims: JwtClaims;
  onRefreshToken: () => void;
  commits: CommitItem[];
  envVars: EnvVarItem[];
  onAddEnvVar: (name: string, value: string, isSecret: boolean) => void;
  onToggleEnvMask: (id: string) => void;
  activeSubTab: SubTab;
  setActiveSubTab: (tab: SubTab) => void;
  onTriggerNewDeployment: () => void;
  autoRefreshEnabled: boolean;
  setAutoRefreshEnabled: (val: boolean) => void;
  lastAutoRefreshTime: string | null;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  user,
  rawToken,
  jwtClaims,
  onRefreshToken,
  commits,
  envVars,
  onAddEnvVar,
  onToggleEnvMask,
  activeSubTab,
  setActiveSubTab,
  onTriggerNewDeployment,
  autoRefreshEnabled,
  setAutoRefreshEnabled,
  lastAutoRefreshTime,
}) => {
  const [copiedToken, setCopiedToken] = useState(false);
  const [copiedVarId, setCopiedVarId] = useState<string | null>(null);
  const [showAddEnvModal, setShowAddEnvModal] = useState(false);
  const [newEnvName, setNewEnvName] = useState('');
  const [newEnvValue, setNewEnvValue] = useState('');
  const [newEnvSecret, setNewEnvSecret] = useState(true);

  const [showConfigModal, setShowConfigModal] = useState(false);
  const [sysConfig, setSysConfig] = useState<Record<string, any>>({
    ACCESS_TOKEN_EXPIRY_MINUTES: 15,
    REFRESH_TOKEN_EXPIRY_DAYS: 7,
    RATE_LIMIT_MAX_ATTEMPTS: 5,
    RATE_LIMIT_LOCKOUT_MINUTES: 15,
    JWT_ISSUER: 'DeployCore Auth Engine',
    JWT_AUDIENCE: 'DeployCore Cluster',
  });
  const [isSavingConfig, setIsSavingConfig] = useState(false);

  const loadSysConfig = async () => {
    try {
      const { fetchSystemConfigApi } = await import('../lib/api');
      const data = await fetchSystemConfigApi();
      if (data?.config) setSysConfig(data.config);
    } catch (err) {
      console.warn('Failed to load system config:', err);
    }
  };

  const handleOpenConfigModal = () => {
    loadSysConfig();
    setShowConfigModal(true);
  };

  const handleSaveSysConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingConfig(true);
    try {
      const { updateSystemConfigApi } = await import('../lib/api');
      await updateSystemConfigApi(sysConfig);
      setShowConfigModal(false);
    } catch (err: unknown) {
      console.warn('Failed to update system config:', err);
    } finally {
      setIsSavingConfig(false);
    }
  };

  // Live Server Telemetry State
  const [telemetry, setTelemetry] = useState<{
    status: string;
    nodeVersion: string;
    platform: string;
    uptimeFormatted: string;
    totalRequests: number;
    memory: { heapUsedMb: string; rssMb: string };
    databaseStatus: string;
    averageLatencyMs: string;
  }>({
    status: 'ONLINE',
    nodeVersion: 'v20.x',
    platform: 'win32',
    uptimeFormatted: '1m 20s',
    totalRequests: 12,
    memory: { heapUsedMb: '42 MB', rssMb: '85 MB' },
    databaseStatus: 'CONNECTED (PostgreSQL)',
    averageLatencyMs: '1.8 ms',
  });

  // Live Activity Logs State
  const [realActivityLogs, setRealActivityLogs] = useState<Array<{
    id: string;
    event: string;
    email: string;
    ip: string;
    status: 'success' | 'warning' | 'danger';
    timestamp: string;
  }>>([]);

  // Fetch Live Backend Telemetry & Activity Logs
  useEffect(() => {
    let isMounted = true;
    const loadTelemetry = async () => {
      try {
        const telemetryData = await fetchTelemetryApi();
        const activityData = await fetchActivityLogsApi();
        if (isMounted) {
          setTelemetry(telemetryData);
          setRealActivityLogs(activityData.logs || []);
        }
      } catch (err) {
        console.warn('Telemetry fetch error:', err);
      }
    };

    loadTelemetry();
    const interval = setInterval(loadTelemetry, 4000); // Poll every 4s
    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, []);

  // Countdown timer for JWT token expiration
  const [secondsRemaining, setSecondsRemaining] = useState<number>(0);

  useEffect(() => {
    const updateCountdown = () => {
      const now = Math.floor(Date.now() / 1000);
      const remaining = Math.max(0, (jwtClaims.exp || (now + 600)) - now);
      setSecondsRemaining(remaining);
    };

    updateCountdown();
    const interval = setInterval(updateCountdown, 1000);
    return () => clearInterval(interval);
  }, [jwtClaims.exp]);

  const handleCopyToken = () => {
    navigator.clipboard.writeText(rawToken);
    setCopiedToken(true);
    setTimeout(() => setCopiedToken(false), 2000);
  };

  const handleCopyEnvValue = (id: string, val: string) => {
    navigator.clipboard.writeText(val);
    setCopiedVarId(id);
    setTimeout(() => setCopiedVarId(null), 2000);
  };

  const handleCreateEnvVar = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEnvName.trim() || !newEnvValue.trim()) return;
    onAddEnvVar(newEnvName.trim(), newEnvValue.trim(), newEnvSecret);
    setNewEnvName('');
    setNewEnvValue('');
    setShowAddEnvModal(false);
  };

  // Format seconds to mm:ss
  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  // Dynamic calculation based on token claims
  const totalDuration = (jwtClaims.exp && jwtClaims.iat) 
    ? Math.max(1, jwtClaims.exp - jwtClaims.iat) 
    : 600;

  const expiryProgress = Math.min(100, Math.max(0, (secondsRemaining / totalDuration) * 100));

  return (
    <div className="space-y-8 pb-16">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2">
        <div>
          <div className="flex items-center space-x-3">
            <h1 className="text-3xl font-light font-serif italic text-[#E5E5E5] tracking-tight">DeployCore Auth Service</h1>
            <span className="inline-flex items-center space-x-1.5 text-xs font-mono text-[#C5A059]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#C5A059] animate-pulse"></span>
              <span>Fastify + PostgreSQL Live</span>
            </span>
          </div>

          <p className="text-xs text-[#888888] mt-1">
            Self-hosted cluster running on <code className="text-[#E5E5E5] font-mono">{API_BASE_URL}</code>
          </p>
        </div>

        <div className="flex items-center space-x-3">
          <a
            href={`${API_BASE_URL}/me`}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3.5 py-1.5 bg-[#151515] hover:bg-white/10 text-xs font-medium text-[#E5E5E5] border border-white/10 transition-colors flex items-center space-x-1.5"
          >
            <span>Visit /me Endpoint</span>
            <ExternalLink className="w-3.5 h-3.5 text-[#888888]" />
          </a>
        </div>
      </div>

      {/* Sub-navigation tabs */}
      <div className="flex items-center border-b border-white/10 space-x-6 text-xs font-medium overflow-x-auto scrollbar-none">
        {[
          { id: 'overview', label: 'Overview' },
          { id: 'sessions', label: 'Active Sessions' },
          { id: '2fa', label: 'Two-Factor Auth' },
          { id: 'passkeys', label: 'Passkeys' },
          { id: 'accounts', label: 'Connected Accounts' },
          { id: 'logs', label: 'Security Log' },
        ].map((subTab) => (
          <button
            key={subTab.id}
            onClick={() => setActiveSubTab(subTab.id as SubTab)}
            className={`pb-3 transition-colors relative whitespace-nowrap ${
              activeSubTab === subTab.id
                ? 'text-[#E5E5E5] font-semibold'
                : 'text-[#888888] hover:text-[#E5E5E5]'
            }`}
          >
            {subTab.label}
            {activeSubTab === subTab.id && (
              <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#C5A059]" />
            )}
          </button>
        ))}
      </div>

      {/* Subtab Content Routing */}
      {activeSubTab === 'passkeys' && (
        <PasskeysView rawToken={rawToken} onNotifyToast={() => {}} />
      )}
      {activeSubTab === '2fa' && (
        <TwoFactorView rawToken={rawToken} onNotifyToast={() => {}} />
      )}
      {activeSubTab === 'accounts' && (
        <ConnectedAccountsView rawToken={rawToken} onNotifyToast={() => {}} />
      )}
      {activeSubTab === 'logs' && (
        <ActivityStreamView onNotifyToast={() => {}} />
      )}
      {activeSubTab === 'overview' && (
        <>
          {/* Primary Grid Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Left Column: Production Cluster Telemetry & Env Vars (5 cols) */}
        <div className="lg:col-span-5 space-y-6">
          
          {/* Card 1: Production Cluster Telemetry */}
          <div className="border-b border-white/10 pb-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-serif italic text-[#E5E5E5]">Production Node Telemetry</h3>
              <span className="inline-flex items-center space-x-1.5 text-[11px] font-mono text-[#C5A059] font-medium">
                <span className="w-1.5 h-1.5 rounded-full bg-[#C5A059]"></span>
                <span>{telemetry.status}</span>
              </span>
            </div>

            <div className="space-y-3 pt-1 text-xs font-mono">
              <div className="flex items-center justify-between border-b border-white/5 pb-2.5">
                <span className="text-[#888888]">Database Engine</span>
                <span className="text-[#E5E5E5] font-medium">{telemetry.databaseStatus}</span>
              </div>
              <div className="flex items-center justify-between border-b border-white/5 pb-2.5">
                <span className="text-[#888888]">Node.js Runtime</span>
                <span className="text-[#E5E5E5] font-medium">{telemetry.nodeVersion} ({telemetry.platform})</span>
              </div>
              <div className="flex items-center justify-between border-b border-white/5 pb-2.5">
                <span className="text-[#888888]">Server Uptime</span>
                <span className="text-[#C5A059] font-medium">{telemetry.uptimeFormatted}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#888888]">Memory (Heap / RSS)</span>
                <span className="text-[#E5E5E5]">{telemetry.memory?.heapUsedMb || '40 MB'} / {telemetry.memory?.rssMb || '80 MB'}</span>
              </div>
            </div>
          </div>

          {/* Card 2: Environment Variables */}
          <div className="border-b border-white/10 pb-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-serif italic text-[#E5E5E5]">Environment Secrets</h3>
              <button
                onClick={() => setShowAddEnvModal(true)}
                className="p-1 text-[#888888] hover:text-[#E5E5E5] transition-colors"
                title="Add Environment Variable"
              >
                <Plus className="w-4 h-4 text-[#C5A059]" />
              </button>
            </div>

            <div className="space-y-2 font-mono text-xs">
              {envVars.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between py-2 border-b border-white/5 group hover:border-[#C5A059]/30 transition-colors"
                >
                  <div className="truncate mr-2">
                    <span className="text-[#E5E5E5] font-medium block truncate">{item.name}</span>
                    <span className="text-[11px] text-[#888888] block truncate mt-0.5">
                      {item.masked ? '********************' : item.value}
                    </span>
                  </div>

                  <div className="flex items-center space-x-1 shrink-0 opacity-80 group-hover:opacity-100">
                    <button
                      onClick={() => onToggleEnvMask(item.id)}
                      className="p-1 text-[#888888] hover:text-[#E5E5E5] transition-colors"
                      title={item.masked ? 'Show value' : 'Hide value'}
                    >
                      {item.masked ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      onClick={() => handleCopyEnvValue(item.id, item.value)}
                      className="p-1 text-[#888888] hover:text-[#E5E5E5] transition-colors"
                      title="Copy Value"
                    >
                      {copiedVarId === item.id ? (
                        <Check className="w-3.5 h-3.5 text-[#C5A059]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

        </div>

        {/* Right Column: Real Metrics & Real Activity Log (7 cols) */}
        <div className="lg:col-span-7 space-y-6">

          {/* Metrics Row: Real Total Requests & Latency */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            
            {/* Real Total Requests Card */}
            <div className="border-b border-white/10 pb-6 flex flex-col justify-between relative overflow-hidden">
              <div>
                <span className="text-xs text-[#888888] font-medium uppercase tracking-wider font-mono">Total API Requests</span>
                <div className="mt-1 flex items-baseline space-x-2">
                  <span className="text-3xl font-light font-serif text-[#E5E5E5] tracking-tight">{telemetry.totalRequests}</span>
                  <span className="text-xs text-[#C5A059] font-mono">HTTP calls</span>
                </div>
              </div>
              <div className="mt-4 h-16 w-full flex items-end justify-between space-x-1">
                {[20, 35, 50, 65, 80, 95, 60, 75, 90, 85, 100].map((val, idx) => (
                  <div
                    key={idx}
                    className="flex-1 bg-[#151515] hover:bg-[#C5A059] transition-colors"
                    style={{ height: `${val}%` }}
                  />
                ))}
              </div>
            </div>

            {/* Average Latency Card */}
            <div className="border-b border-white/10 pb-6 flex flex-col justify-between relative overflow-hidden">
              <div>
                <span className="text-xs text-[#888888] font-medium uppercase tracking-wider font-mono">Response Latency</span>
                <div className="mt-1 flex items-baseline space-x-2">
                  <span className="text-3xl font-light font-serif text-[#E5E5E5] tracking-tight">{telemetry.averageLatencyMs}</span>
                  <span className="text-xs text-[#C5A059] font-mono">argon2 + db</span>
                </div>
              </div>
              <div className="mt-4 h-16 w-full flex items-end">
                <svg className="w-full h-full text-[#C5A059]" viewBox="0 0 200 50" preserveAspectRatio="none">
                  <path
                    d="M 0 35 Q 30 10 60 25 T 120 15 T 180 30 L 200 10 L 200 50 L 0 50 Z"
                    fill="currentColor"
                    fillOpacity="0.1"
                  />
                  <path
                    d="M 0 35 Q 30 10 60 25 T 120 15 T 180 30 L 200 10"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  />
                </svg>
              </div>
            </div>

          </div>

          {/* Card 3: Real Security & Auth Activity Log */}
          <div className="border-b border-white/10 pb-6">
            <div className="py-2 border-b border-white/10 flex items-center justify-between mb-2">
              <h3 className="text-sm font-serif italic text-[#E5E5E5]">Real Security & Auth Activity Log</h3>
              <span className="text-xs text-[#C5A059] font-mono">{realActivityLogs.length} events logged</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs font-mono">
                <thead>
                  <tr className="border-b border-white/10 text-[#888888] uppercase text-[10px] tracking-wider">
                    <th className="py-2.5 px-2 font-normal">Event</th>
                    <th className="py-2.5 px-2 font-normal">Account / User</th>
                    <th className="py-2.5 px-2 font-normal">Client IP</th>
                    <th className="py-2.5 px-2 font-normal text-right">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {realActivityLogs.slice(0, 8).map((log) => (
                    <tr key={log.id} className="hover:bg-white/[0.02] transition-colors">
                      <td className="py-2.5 px-2 text-[#E5E5E5] font-medium flex items-center space-x-2">
                        {log.status === 'success' && <CheckCircle2 className="w-3.5 h-3.5 text-[#C5A059]" />}
                        {log.status === 'warning' && <AlertTriangle className="w-3.5 h-3.5 text-[#F5A623]" />}
                        {log.status === 'danger' && <AlertTriangle className="w-3.5 h-3.5 text-[#FF4D4D]" />}
                        <span>{log.event}</span>
                      </td>
                      <td className="py-2.5 px-2 text-[#888888] max-w-[150px] truncate">
                        {log.email}
                      </td>
                      <td className="py-2.5 px-2 text-[#888888]">
                        {log.ip}
                      </td>
                      <td className="py-2.5 px-2 text-right text-[#888888]">
                        {new Date(log.timestamp).toLocaleTimeString()}
                      </td>
                    </tr>
                  ))}
                  {realActivityLogs.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-4 text-center text-[#888888]">
                        No auth events logged yet. Perform login/register to see live events.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

        </div>

      </div>

      {/* DETAILED JWT TOKEN LIFECYCLE & CLAIMS SECTION */}
      <div className="border-t border-white/10 pt-6 space-y-6 mt-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <div className="flex items-center space-x-2">
              <Key className="w-4 h-4 text-[#C5A059]" />
              <h2 className="text-base font-serif italic text-[#E5E5E5]">JWT Auth Token & Claims Inspector</h2>
            </div>
            <p className="text-xs text-[#888888] mt-0.5">
              Live RS256 JWT access token signed by Fastify backend with 10-minute expiry.
            </p>
          </div>

          {/* Token Refresh Actions */}
          <div className="flex items-center space-x-3">
            <button
              onClick={() => {
                if (user.role === 'Owner') {
                  handleOpenConfigModal();
                } else {
                  alert(`Access Denied: Live System Configuration editing requires Owner role permissions. Your current role is '${user.role}'.`);
                }
              }}
              className={`px-3.5 py-1.5 font-semibold text-xs transition-colors flex items-center space-x-1.5 border ${
                user.role === 'Owner'
                  ? 'bg-white/5 hover:bg-white/10 text-[#C5A059] border-[#C5A059]/30'
                  : 'bg-white/5 text-[#888888] border-white/10 opacity-60'
              }`}
              title={user.role === 'Owner' ? 'Edit Live System Configuration' : 'Requires Owner Role'}
            >
              <Cpu className="w-3.5 h-3.5 text-[#C5A059]" />
              <span>Live System Config {user.role !== 'Owner' && '(Owner Only)'}</span>
            </button>

            <label className="flex items-center space-x-2 text-xs text-[#888888] cursor-pointer">
              <input
                type="checkbox"
                checked={autoRefreshEnabled}
                onChange={(e) => setAutoRefreshEnabled(e.target.checked)}
                className="bg-[#050505] border-white/20 text-[#C5A059] focus:ring-0"
              />
              <span>Auto Silent Refresh</span>
            </label>

            <button
              onClick={onRefreshToken}
              className="px-3.5 py-1.5 bg-[#C5A059] hover:bg-[#D4B06A] text-[#050505] font-semibold text-xs transition-colors flex items-center space-x-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Manual Refresh Token</span>
            </button>
          </div>
        </div>

        {/* Live Countdown & Progress Bar */}
        <div className="border-b border-white/10 pb-4 space-y-2">
          <div className="flex items-center justify-between text-xs font-mono">
            <span className="text-[#888888] flex items-center space-x-1.5">
              <Clock className="w-3.5 h-3.5 text-[#C5A059]" />
              <span>Token Expiry Countdown:</span>
              <strong className="text-[#E5E5E5] text-sm font-semibold">{formatTime(secondsRemaining)}</strong>
            </span>

            {lastAutoRefreshTime && (
              <span className="text-[11px] text-[#C5A059] bg-[#C5A059]/10 px-2 py-0.5 border border-[#C5A059]/20">
                Last refreshed: {lastAutoRefreshTime}
              </span>
            )}
          </div>

          <div className="w-full h-1.5 bg-[#151515] overflow-hidden">
            <div
              className="h-full bg-[#C5A059] transition-all duration-1000 ease-linear"
              style={{ width: `${expiryProgress}%` }}
            />
          </div>
        </div>

        {/* Raw Encoded Token */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-medium text-[#888888]">Raw Signed RS256 JWT Token</label>
            <button
              onClick={handleCopyToken}
              className="text-xs text-[#C5A059] hover:underline flex items-center space-x-1"
            >
              {copiedToken ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedToken ? 'Copied Token!' : 'Copy String'}</span>
            </button>
          </div>

          <div className="p-3 bg-[#050505] border border-white/10 font-mono text-xs text-[#C5A059] break-all select-all leading-relaxed">
            {rawToken}
          </div>
        </div>

        {/* Decoded Claims Payload Grid */}
        <div className="space-y-2">
          <h3 className="text-xs font-medium text-[#888888] uppercase tracking-wider font-mono">
            Decoded Claims Payload (JSON)
          </h3>
          <div className="bg-[#050505] border border-white/10 p-4 font-mono text-xs text-[#E5E5E5] overflow-x-auto">
            <pre className="text-xs leading-relaxed text-[#E5E5E5]">
              {JSON.stringify(jwtClaims, null, 2)}
            </pre>
          </div>
        </div>
      </div>
      </>
      )}

      {/* Add Env Variable Modal */}
      {showAddEnvModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#080808] border border-white/10 rounded-xl w-full max-w-md p-6 space-y-4 shadow-2xl animate-in fade-in zoom-in-95">
            <h3 className="text-base font-serif italic text-[#E5E5E5]">Add Environment Variable</h3>
            
            <form onSubmit={handleCreateEnvVar} className="space-y-4 text-xs">
              <div>
                <label className="block text-[#888888] mb-1 font-medium">Variable Key Name</label>
                <input
                  type="text"
                  value={newEnvName}
                  onChange={(e) => setNewEnvName(e.target.value.toUpperCase().replace(/\s+/g, '_'))}
                  placeholder="STRIPE_SECRET_KEY"
                  required
                  className="w-full bg-[#050505] border border-white/10 rounded px-3 py-2 text-[#E5E5E5] font-mono focus:outline-none focus:border-[#C5A059]"
                />
              </div>

              <div>
                <label className="block text-[#888888] mb-1 font-medium">Value</label>
                <input
                  type="text"
                  value={newEnvValue}
                  onChange={(e) => setNewEnvValue(e.target.value)}
                  placeholder="sk_test_51Mz..."
                  required
                  className="w-full bg-[#050505] border border-white/10 rounded px-3 py-2 text-[#E5E5E5] font-mono focus:outline-none focus:border-[#C5A059]"
                />
              </div>

              <div className="flex items-center space-x-2 pt-1">
                <input
                  type="checkbox"
                  id="secCheck"
                  checked={newEnvSecret}
                  onChange={(e) => setNewEnvSecret(e.target.checked)}
                  className="rounded bg-[#050505] border-white/20 text-[#C5A059]"
                />
                <label htmlFor="secCheck" className="text-[#E5E5E5] cursor-pointer">
                  Secret (Mask value in UI logs)
                </label>
              </div>

              <div className="flex items-center justify-end space-x-3 pt-4 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setShowAddEnvModal(false)}
                  className="px-3 py-1.5 rounded hover:bg-white/5 text-[#888888] hover:text-[#E5E5E5]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-[#C5A059] text-[#050505] font-semibold rounded hover:bg-[#D4B06A] transition-colors"
                >
                  Save Variable
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Live System & Environment Config Editor Modal */}
      {showConfigModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#080808] border border-white/10 rounded-xl w-full max-w-lg p-6 space-y-4 shadow-2xl animate-in fade-in zoom-in-95 font-mono text-xs">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center space-x-2">
                <Cpu className="w-5 h-5 text-[#C5A059]" />
                <h3 className="text-base font-serif italic text-[#E5E5E5]">Live System Config Editor</h3>
              </div>
              <span className="px-2 py-0.5 rounded text-[10px] bg-[#C5A059]/10 text-[#C5A059] border border-[#C5A059]/30">
                Runtime Hot-Reload
              </span>
            </div>

            <form onSubmit={handleSaveSysConfig} className="space-y-4">
              {/* Note Banner */}
              <div className="p-3 bg-[#C5A059]/10 border border-[#C5A059]/30 rounded-lg text-[#C5A059] text-[11px] font-sans flex items-start space-x-2">
                <Sparkles className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  <strong>Note:</strong> Modified Access Token Expiry durations will take effect on the <em>next issued token</em> when refreshed or signed in.
                </span>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[#888888] mb-1 font-medium">Access Token Expiry (Minutes)</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    value={sysConfig.ACCESS_TOKEN_EXPIRY_MINUTES ?? ''}
                    onChange={(e) => setSysConfig({ ...sysConfig, ACCESS_TOKEN_EXPIRY_MINUTES: e.target.value })}
                    required
                    className="w-full bg-[#050505] border border-white/10 rounded px-3 py-2 text-[#E5E5E5] focus:outline-none focus:border-[#C5A059] font-mono text-xs overflow-hidden"
                  />
                </div>

                <div>
                  <label className="block text-[#888888] mb-1 font-medium">Refresh Token Expiry (Days)</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    value={sysConfig.REFRESH_TOKEN_EXPIRY_DAYS ?? ''}
                    onChange={(e) => setSysConfig({ ...sysConfig, REFRESH_TOKEN_EXPIRY_DAYS: e.target.value })}
                    required
                    className="w-full bg-[#050505] border border-white/10 rounded px-3 py-2 text-[#E5E5E5] focus:outline-none focus:border-[#C5A059] font-mono text-xs overflow-hidden"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[#888888] mb-1 font-medium">Rate Limit Max Attempts</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    value={sysConfig.RATE_LIMIT_MAX_ATTEMPTS ?? ''}
                    onChange={(e) => setSysConfig({ ...sysConfig, RATE_LIMIT_MAX_ATTEMPTS: e.target.value })}
                    required
                    className="w-full bg-[#050505] border border-white/10 rounded px-3 py-2 text-[#E5E5E5] focus:outline-none focus:border-[#C5A059] font-mono text-xs overflow-hidden"
                  />
                </div>

                <div>
                  <label className="block text-[#888888] mb-1 font-medium">Lockout Window (Minutes)</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    value={sysConfig.RATE_LIMIT_LOCKOUT_MINUTES ?? ''}
                    onChange={(e) => setSysConfig({ ...sysConfig, RATE_LIMIT_LOCKOUT_MINUTES: e.target.value })}
                    required
                    className="w-full bg-[#050505] border border-white/10 rounded px-3 py-2 text-[#E5E5E5] focus:outline-none focus:border-[#C5A059] font-mono text-xs overflow-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[#888888] mb-1 font-medium">JWT Issuer Claim</label>
                <input
                  type="text"
                  value={sysConfig.JWT_ISSUER ?? ''}
                  onChange={(e) => setSysConfig({ ...sysConfig, JWT_ISSUER: e.target.value })}
                  required
                  className="w-full bg-[#050505] border border-white/10 rounded px-3 py-2 text-[#E5E5E5] focus:outline-none focus:border-[#C5A059] font-mono text-xs overflow-hidden"
                />
              </div>

              <div>
                <label className="block text-[#888888] mb-1 font-medium">JWT Audience Claim</label>
                <input
                  type="text"
                  value={sysConfig.JWT_AUDIENCE ?? ''}
                  onChange={(e) => setSysConfig({ ...sysConfig, JWT_AUDIENCE: e.target.value })}
                  required
                  className="w-full bg-[#050505] border border-white/10 rounded px-3 py-2 text-[#E5E5E5] focus:outline-none focus:border-[#C5A059] font-mono text-xs overflow-hidden"
                />
              </div>

              <div className="flex items-center justify-end space-x-3 pt-4 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setShowConfigModal(false)}
                  className="px-3 py-1.5 rounded hover:bg-white/5 text-[#888888] hover:text-[#E5E5E5]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingConfig}
                  className="px-4 py-1.5 bg-[#C5A059] text-[#050505] font-semibold rounded hover:bg-[#D4B06A] transition-colors"
                >
                  {isSavingConfig ? 'Saving Config...' : 'Apply Live Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
