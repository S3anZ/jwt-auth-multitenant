import React, { useState } from 'react';
import { ShieldAlert, RefreshCw, LogIn, Clock, Lock } from 'lucide-react';

interface SessionExpiredViewProps {
  onAttemptRefresh: () => Promise<void>;
  onSignOut: () => void;
}

export const SessionExpiredView: React.FC<SessionExpiredViewProps> = ({
  onAttemptRefresh,
  onSignOut,
}) => {
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleRefreshClick = async () => {
    setIsRefreshing(true);
    setErrorMsg(null);
    try {
      await onAttemptRefresh();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Refresh token expired or invalid.';
      setErrorMsg(msg);
    } finally {
      setIsRefreshing(false);
    }
  };

  return (
    <div className="min-h-[80vh] flex flex-col items-center justify-center px-4 py-12 animate-in fade-in zoom-in-95">
      <div className="w-full max-w-md p-8 space-y-6 text-center">
        {/* Lock Icon Header */}
        <div className="flex flex-col items-center">
          <div className="w-16 h-16 bg-[#FF4D4D]/10 border border-[#FF4D4D]/30 flex items-center justify-center mb-4">
            <Lock className="w-8 h-8 text-[#FF4D4D]" />
          </div>
          <h2 className="text-2xl font-light font-serif italic text-[#E5E5E5] tracking-tight">
            Session Expired
          </h2>
          <p className="text-xs text-[#888888] mt-2 leading-relaxed">
            Your JWT access token has expired because silent auto-refresh was disabled.
            Please attempt a token refresh using your httpOnly cookie or sign in again.
          </p>
        </div>

        {errorMsg && (
          <div className="p-3 bg-[#FF4D4D]/10 border border-[#FF4D4D]/30 text-[#FF4D4D] text-xs text-left flex items-start space-x-2">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Action Buttons */}
        <div className="space-y-3 pt-2">
          <button
            onClick={handleRefreshClick}
            disabled={isRefreshing}
            className="w-full py-2.5 px-4 bg-[#C5A059] hover:bg-[#D4B06A] text-[#050505] font-semibold text-xs transition-all flex items-center justify-center space-x-2 disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>{isRefreshing ? 'Restoring Session...' : 'Attempt Refresh Token'}</span>
          </button>

          <button
            onClick={onSignOut}
            className="w-full py-2.5 px-4 bg-[#151515] hover:bg-white/10 text-[#E5E5E5] border border-white/10 font-medium text-xs transition-all flex items-center justify-center space-x-2"
          >
            <LogIn className="w-4 h-4 text-[#888888]" />
            <span>Sign In Again</span>
          </button>
        </div>

        <div className="pt-2 border-t border-white/5 flex items-center justify-center space-x-1.5 text-[11px] text-[#666] font-mono">
          <Clock className="w-3.5 h-3.5 text-[#C5A059]" />
          <span>Security Protocol: RS256 Auth Enforcement</span>
        </div>
      </div>
    </div>
  );
};
