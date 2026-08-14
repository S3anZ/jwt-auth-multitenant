import React, { useState, useEffect } from 'react';
import { GoogleLogo } from './GoogleLogo';
import { 
  fetchConnectedOAuthApi, linkOAuthApi, unlinkOAuthApi 
} from '../lib/api';
import { 
  Layers, CheckCircle2, ShieldCheck, Trash2, Plus, ExternalLink, RefreshCw, AlertCircle, Globe
} from 'lucide-react';

interface OAuthAccountItem {
  id: string;
  provider: string;
  providerAccountId: string;
  email: string;
  avatarUrl: string;
  createdAt: string;
}

interface ConnectedAccountsViewProps {
  rawToken: string;
  onNotifyToast: (title: string, message: string, type?: 'success' | 'error' | 'info') => void;
}

export const ConnectedAccountsView: React.FC<ConnectedAccountsViewProps> = ({ rawToken, onNotifyToast }) => {
  const [accounts, setAccounts] = useState<OAuthAccountItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isLinking, setIsLinking] = useState<string | null>(null);

  const loadAccounts = async () => {
    if (!rawToken) return;
    setIsLoading(true);
    try {
      const data = await fetchConnectedOAuthApi(rawToken);
      setAccounts(data.accounts || []);
    } catch (err: unknown) {
      console.warn('Failed to load OAuth accounts:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadAccounts();
  }, [rawToken]);

  const handleLinkProvider = async (provider: 'google' | 'github') => {
    if (!rawToken) return;

    setIsLinking(provider);
    try {
      await linkOAuthApi(rawToken, provider);
      onNotifyToast('Account Connected', `Linked ${provider.toUpperCase()} account successfully in PostgreSQL.`, 'success');
      loadAccounts();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : `Failed to connect ${provider}`;
      onNotifyToast('OAuth Error', msg, 'error');
    } finally {
      setIsLinking(null);
    }
  };

  const handleUnlinkProvider = async (id: string, provider: string) => {
    if (!rawToken) return;

    try {
      await unlinkOAuthApi(rawToken, id);
      onNotifyToast('Account Unlinked', `Disconnected ${provider.toUpperCase()} account from PostgreSQL.`, 'info');
      setAccounts((prev) => prev.filter((a) => a.id !== id));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to disconnect account';
      onNotifyToast('Error', msg, 'error');
    }
  };

  const googleAccount = accounts.find((a) => a.provider === 'google');
  const githubAccount = accounts.find((a) => a.provider === 'github');

  return (
    <div className="space-y-6 max-w-4xl mx-auto my-4">
      {/* Main Header */}
      <div className="border-b border-white/10 pb-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="flex items-center space-x-4">
          <div className="w-12 h-12 bg-[#C5A059]/10 border border-[#C5A059]/30 text-[#C5A059] flex items-center justify-center">
            <Layers className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h2 className="text-xl font-light font-serif italic text-[#E5E5E5]">Connected OAuth Accounts</h2>
              <span className="text-[10px] font-mono text-[#C5A059] bg-[#C5A059]/10 border border-[#C5A059]/30 px-2 py-0.5 rounded">
                ⌛ Coming Soon • OAuth 2.0 Integration
              </span>
            </div>
            <p className="text-xs text-[#888888] mt-1">
              Link your Google Workspace or GitHub developer accounts for 1-click single sign-on.
            </p>
          </div>
        </div>
      </div>

      {/* Provider Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 border-b border-white/10 pb-6">
        {/* Google Card */}
        <div className="border border-white/10 p-6 space-y-4 flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 bg-[#151515] border border-white/10 flex items-center justify-center">
                  <GoogleLogo size={20} />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-[#E5E5E5]">Google OAuth 2.0</h3>
                  <p className="text-[11px] text-[#888888]">Single Sign-On Identity</p>
                </div>
              </div>
              <span className="text-[10px] font-mono text-[#C5A059]">
                {googleAccount ? '🟢 Connected' : '⚪ Not Connected'}
              </span>
            </div>

            {googleAccount ? (
              <div className="p-3 bg-[#050505] border border-white/10 space-y-1 font-mono text-xs">
                <div className="flex items-center justify-between text-[#E5E5E5]">
                  <span className="truncate">{googleAccount.email}</span>
                </div>
                <p className="text-[10px] text-[#888888]">
                  ID: <span className="text-[#C5A059]">{googleAccount.providerAccountId}</span>
                </p>
              </div>
            ) : (
              <p className="text-xs text-[#888888] leading-relaxed">
                Connect your Google account to log in with 1-click single sign-on.
              </p>
            )}
          </div>

          <div className="pt-2 border-t border-white/10 flex items-center justify-between">
            {googleAccount ? (
              <button
                onClick={() => handleUnlinkProvider(googleAccount.id, 'google')}
                className="px-3 py-1.5 bg-[#FF4D4D]/10 hover:bg-[#FF4D4D]/20 text-[#FF4D4D] border border-[#FF4D4D]/30 text-xs font-mono transition-colors flex items-center space-x-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Disconnect</span>
              </button>
            ) : (
              <button
                onClick={() => handleLinkProvider('google')}
                disabled={isLinking === 'google'}
                className="w-full py-2 bg-[#151515] hover:bg-white/10 text-xs font-mono text-[#E5E5E5] border border-white/10 transition-colors flex items-center justify-center space-x-2"
              >
                {isLinking === 'google' ? (
                  <span>Connecting...</span>
                ) : (
                  <>
                    <Plus className="w-3.5 h-3.5 text-[#C5A059]" />
                    <span>Connect Google Account</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* GitHub Card */}
        <div className="border border-white/10 p-6 space-y-4 flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 bg-[#151515] border border-white/10 flex items-center justify-center text-white">
                  <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
                    <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z" />
                  </svg>
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-[#E5E5E5]">GitHub OAuth 2.0</h3>
                  <p className="text-[11px] text-[#888888]">Developer Identity</p>
                </div>
              </div>
              <span className="text-[10px] font-mono text-[#C5A059]">
                {githubAccount ? '🟢 Connected' : '⚪ Not Connected'}
              </span>
            </div>

            {githubAccount ? (
              <div className="p-3 bg-[#050505] border border-white/10 space-y-1 font-mono text-xs">
                <div className="flex items-center justify-between text-[#E5E5E5]">
                  <span className="truncate">{githubAccount.email}</span>
                </div>
                <p className="text-[10px] text-[#888888]">
                  ID: <span className="text-[#C5A059]">{githubAccount.providerAccountId}</span>
                </p>
              </div>
            ) : (
              <p className="text-xs text-[#888888] leading-relaxed">
                Connect your GitHub developer profile to log in seamlessly with 1-click.
              </p>
            )}
          </div>

          <div className="pt-2 border-t border-white/10 flex items-center justify-between">
            {githubAccount ? (
              <button
                onClick={() => handleUnlinkProvider(githubAccount.id, 'github')}
                className="px-3 py-1.5 bg-[#FF4D4D]/10 hover:bg-[#FF4D4D]/20 text-[#FF4D4D] border border-[#FF4D4D]/30 text-xs font-mono transition-colors flex items-center space-x-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Disconnect</span>
              </button>
            ) : (
              <button
                onClick={() => handleLinkProvider('github')}
                disabled={isLinking === 'github'}
                className="w-full py-2 bg-[#151515] hover:bg-white/10 text-xs font-mono text-[#E5E5E5] border border-white/10 transition-colors flex items-center justify-center space-x-2"
              >
                {isLinking === 'github' ? (
                  <span>Connecting...</span>
                ) : (
                  <>
                    <Plus className="w-3.5 h-3.5 text-[#C5A059]" />
                    <span>Connect GitHub Account</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

      </div>
    </div>
  );
};
