import React, { useState, useEffect } from 'react';
import { fetchRateLimitTelemetryApi, unlockIpApi, simulateAttackApi } from '../lib/api';
import { 
  ShieldAlert, ShieldCheck, Lock, Unlock, Zap, AlertTriangle, 
  RefreshCw, CheckCircle2, Clock, Server, ArrowRight, Activity
} from 'lucide-react';

interface LockoutRecord {
  ip: string;
  email?: string;
  failedCount: number;
  lockedUntil: string;
  lastAttemptAt: string;
  reason: string;
}

interface TelemetryData {
  stats: {
    totalBlockedAttempts: number;
    activeLockoutsCount: number;
    maxAttemptsAllowed: number;
    lockoutWindowMinutes: number;
  };
  activeLockouts: LockoutRecord[];
}

interface RateLimiterViewProps {
  onNotifyToast: (title: string, message: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
}

export const RateLimiterView: React.FC<RateLimiterViewProps> = ({ onNotifyToast }) => {
  const [telemetry, setTelemetry] = useState<TelemetryData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSimulating, setIsSimulating] = useState(false);
  const [unlockingIp, setUnlockingIp] = useState<string | null>(null);

  const loadTelemetry = async () => {
    try {
      const data = await fetchRateLimitTelemetryApi();
      if (data) {
        setTelemetry(data);
      }
    } catch (err: unknown) {
      console.warn('Failed to fetch rate-limit telemetry:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadTelemetry();
    const interval = setInterval(loadTelemetry, 5000);
    return () => clearInterval(interval);
  }, []);

  const handleUnlockIp = async (ip: string) => {
    setUnlockingIp(ip);
    try {
      await unlockIpApi(ip);
      onNotifyToast('IP Unlocked', `Successfully cleared lockout for ${ip}`, 'success');
      await loadTelemetry();
    } catch (err: unknown) {
      onNotifyToast('Unlock Failed', (err as Error).message || 'Could not unlock IP', 'error');
    } finally {
      setUnlockingIp(null);
    }
  };

  const handleSimulateAttack = async () => {
    setIsSimulating(true);
    try {
      const res = await simulateAttackApi('192.168.1.105', 'attacker@bruteforce-sim.io');
      onNotifyToast('Brute-Force Attack Simulated', res.message, 'warning');
      await loadTelemetry();
    } catch (err: unknown) {
      onNotifyToast('Simulation Failed', (err as Error).message || 'Failed to simulate attack', 'error');
    } finally {
      setIsSimulating(false);
    }
  };

  const stats = telemetry?.stats || {
    totalBlockedAttempts: 0,
    activeLockoutsCount: 0,
    maxAttemptsAllowed: 5,
    lockoutWindowMinutes: 15,
  };

  const lockouts = telemetry?.activeLockouts || [];

  return (
    <div className="space-y-6 max-w-6xl mx-auto my-4 pb-12 font-mono">
      {/* Top Banner Header */}
      <div className="border-b border-white/10 pb-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="flex items-center space-x-4">
          <div className="w-12 h-12 bg-amber-500/10 border border-amber-500/30 text-amber-400 flex items-center justify-center">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h2 className="text-xl font-light font-serif italic text-[#E5E5E5]">Rate Limiting & Brute-Force Shield</h2>
              <span className="text-[10px] text-emerald-400 font-mono">
                🟢 Active Protection
              </span>
            </div>
            <p className="text-xs text-[#888888] mt-1">
              Automated IP & account lockout defense preventing credential stuffing on authentication endpoints.
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center space-x-3">
          <button
            onClick={handleSimulateAttack}
            disabled={isSimulating}
            className="px-3.5 py-2 text-xs font-mono bg-amber-500/10 text-amber-400 hover:bg-amber-500/20 border border-amber-500/30 transition-all flex items-center space-x-2"
          >
            <Zap className={`w-3.5 h-3.5 ${isSimulating ? 'animate-pulse' : ''}`} />
            <span>{isSimulating ? 'Simulating Attack...' : 'Simulate Attack Test'}</span>
          </button>

          <button
            onClick={loadTelemetry}
            className="p-2 text-xs font-mono bg-[#050505] text-[#888888] hover:text-white border border-white/10 transition-all"
            title="Refresh Telemetry"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Metrics Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 border-b border-white/10 pb-6">
        
        {/* Card 1: Active Lockouts */}
        <div className="p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-[#888888]">
            <span>ACTIVE LOCKOUTS</span>
            <Lock className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl font-bold text-white font-mono">{stats.activeLockoutsCount}</div>
          <p className="text-[10px] text-[#888888]">IPs & Accounts Blocked</p>
        </div>

        {/* Card 2: Total Blocked Attempts */}
        <div className="p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-[#888888]">
            <span>BLOCKED ATTACKS</span>
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-bold text-white font-mono">{stats.totalBlockedAttempts}</div>
          <p className="text-[10px] text-[#888888]">Failed Attempts Intercepted</p>
        </div>

        {/* Card 3: Max Threshold */}
        <div className="p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-[#888888]">
            <span>ATTEMPT THRESHOLD</span>
            <AlertTriangle className="w-4 h-4 text-[#C5A059]" />
          </div>
          <div className="text-2xl font-bold text-white font-mono">{stats.maxAttemptsAllowed} Failed</div>
          <p className="text-[10px] text-[#888888]">Within 15-Minute Window</p>
        </div>

        {/* Card 4: Lockout Duration */}
        <div className="p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-[#888888]">
            <span>LOCKOUT DURATION</span>
            <Clock className="w-4 h-4 text-sky-400" />
          </div>
          <div className="text-2xl font-bold text-white font-mono">{stats.lockoutWindowMinutes} Minutes</div>
          <p className="text-[10px] text-[#888888]">Cooloff Period</p>
        </div>

      </div>

      {/* Active Lockout Manager Table */}
      <div className="space-y-4 pt-2">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center space-x-2">
            <ShieldAlert className="w-4 h-4 text-amber-400" />
            <h3 className="text-sm font-semibold text-[#E5E5E5]">Active Brute-Force Lockout Manager</h3>
          </div>
          <span className="text-xs text-[#888888]">{lockouts.length} Active Restrictions</span>
        </div>

        {lockouts.length === 0 ? (
          <div className="p-8 text-center space-y-3 bg-[#050505] border border-white/5 rounded-lg">
            <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto opacity-80" />
            <p className="text-xs text-[#E5E5E5]">No Active IP Lockouts</p>
            <p className="text-[11px] text-[#888888]">
              All client IP addresses and user accounts are operating normally with 0 restrictions.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto border border-white/10 rounded-lg bg-[#050505]">
            <table className="w-full text-left text-xs font-mono">
              <thead>
                <tr className="border-b border-white/10 text-[#888888] text-[10px] uppercase bg-[#080808]">
                  <th className="py-2.5 px-3">IP Address</th>
                  <th className="py-2.5 px-3">Target Email</th>
                  <th className="py-2.5 px-3">Failed Attempts</th>
                  <th className="py-2.5 px-3">Locked Until</th>
                  <th className="py-2.5 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {lockouts.map((item, idx) => (
                  <tr key={idx} className="hover:bg-white/[0.02]">
                    <td className="py-2.5 px-3 font-semibold text-amber-400 flex items-center space-x-2">
                      <Lock className="w-3.5 h-3.5 text-amber-400" />
                      <span>{item.ip}</span>
                    </td>
                    <td className="py-2.5 px-3 text-[#E5E5E5]">{item.email || 'N/A'}</td>
                    <td className="py-2.5 px-3 text-emerald-400">{item.failedCount} / 5</td>
                    <td className="py-2.5 px-3 text-[#888888]">
                      {new Date(item.lockedUntil).toLocaleTimeString()}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        onClick={() => handleUnlockIp(item.ip)}
                        disabled={unlockingIp === item.ip}
                        className="px-2.5 py-1 rounded text-[10px] bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 border border-emerald-500/30 transition-all flex items-center space-x-1 ml-auto"
                      >
                        <Unlock className="w-3 h-3" />
                        <span>{unlockingIp === item.ip ? 'Unlocking...' : 'Unlock IP'}</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

    </div>
  );
};
