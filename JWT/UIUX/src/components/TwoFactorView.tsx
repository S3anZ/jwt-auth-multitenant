import React, { useState, useEffect } from 'react';
import { 
  get2faStatusApi, setup2faApi, enable2faApi, disable2faApi, verify2faApi 
} from '../lib/api';
import { 
  ShieldCheck, Smartphone, Key, QrCode, CheckCircle2, AlertCircle, Copy, Check, Lock, RefreshCw
} from 'lucide-react';

interface TwoFactorViewProps {
  rawToken: string;
  onNotifyToast: (title: string, message: string, type?: 'success' | 'error' | 'info') => void;
}

export const TwoFactorView: React.FC<TwoFactorViewProps> = ({ rawToken, onNotifyToast }) => {
  const [totpEnabled, setTotpEnabled] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState(true);

  // Setup Modal State
  const [showSetupModal, setShowSetupModal] = useState(false);
  const [qrCodeUrl, setQrCodeUrl] = useState('');
  const [secret, setSecret] = useState('');
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [verifyCode, setVerifyCode] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);
  const [copiedBackup, setCopiedBackup] = useState(false);

  // Test Verify State
  const [testCode, setTestCode] = useState('');
  const [testResult, setTestResult] = useState<string | null>(null);

  // Check initial 2FA status from backend
  const loadStatus = async () => {
    if (!rawToken) return;
    setIsLoading(true);
    try {
      const data = await get2faStatusApi(rawToken);
      setTotpEnabled(data.totpEnabled);
    } catch (err: unknown) {
      console.warn('Failed to fetch 2FA status:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadStatus();
  }, [rawToken]);

  const handleStartSetup = async () => {
    if (!rawToken) return;
    setIsLoading(true);
    try {
      const data = await setup2faApi(rawToken);
      setQrCodeUrl(data.qrCodeUrl);
      setSecret(data.secret);
      setBackupCodes(data.backupCodes);
      setShowSetupModal(true);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to initiate 2FA setup';
      onNotifyToast('Setup Error', msg, 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const handleEnable2fa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyCode || verifyCode.length < 6 || !rawToken) return;

    setIsVerifying(true);
    try {
      await enable2faApi(rawToken, verifyCode);
      setTotpEnabled(true);
      setShowSetupModal(false);
      onNotifyToast('2FA Activated', 'Two-Factor Authentication is now active in PostgreSQL.', 'success');
      setVerifyCode('');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Invalid 2FA verification code';
      onNotifyToast('Verification Failed', msg, 'error');
    } finally {
      setIsVerifying(false);
    }
  };

  const handleDisable2fa = async () => {
    if (!rawToken) return;
    setIsLoading(true);
    try {
      await disable2faApi(rawToken);
      setTotpEnabled(false);
      onNotifyToast('2FA Disabled', 'Two-Factor Authentication has been turned off.', 'info');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to disable 2FA';
      onNotifyToast('Error', msg, 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const handleTestVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testCode || !rawToken) return;

    setIsVerifying(true);
    setTestResult(null);
    try {
      const res = await verify2faApi(rawToken, testCode);
      if (res.valid) {
        setTestResult(`✅ Verified via ${res.method === 'totp' ? 'Authenticator App (TOTP)' : 'Emergency Backup Code'}`);
        onNotifyToast('Code Verified', '2FA code is valid!', 'success');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Verification failed';
      setTestResult(`❌ ${msg}`);
      onNotifyToast('Invalid Code', msg, 'error');
    } finally {
      setIsVerifying(false);
    }
  };

  const copyBackupCodes = () => {
    navigator.clipboard.writeText(backupCodes.join('\n'));
    setCopiedBackup(true);
    setTimeout(() => setCopiedBackup(false), 2000);
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto my-4">
      {/* 2FA Main Status Header */}
      <div className="border-b border-white/10 pb-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="flex items-center space-x-4">
          <div className={`w-12 h-12 flex items-center justify-center border ${
            totpEnabled ? 'bg-[#C5A059]/10 border-[#C5A059]/30 text-[#C5A059]' : 'bg-[#151515] border-white/10 text-[#888888]'
          }`}>
            <Smartphone className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h2 className="text-xl font-light font-serif italic text-[#E5E5E5]">Two-Factor Authentication (2FA)</h2>
              <span className={`px-2 py-0.5 text-[10px] font-mono border ${
                totpEnabled 
                  ? 'bg-[#C5A059]/10 text-[#C5A059] border-[#C5A059]/30' 
                  : 'bg-white/5 text-[#888888] border-white/10'
              }`}>
                {totpEnabled ? '🟢 Enabled' : '⚪ Disabled'}
              </span>
            </div>
            <p className="text-xs text-[#888888] mt-1">
              Protect your DeployCore account using RFC 6238 TOTP apps (Google Authenticator, Authy, 1Password).
            </p>
          </div>
        </div>

        <div>
          {totpEnabled ? (
            <button
              onClick={handleDisable2fa}
              disabled={isLoading}
              className="px-4 py-2 bg-[#FF4D4D]/10 hover:bg-[#FF4D4D]/20 text-[#FF4D4D] border border-[#FF4D4D]/30 text-xs font-semibold transition-colors"
            >
              Disable 2FA
            </button>
          ) : (
            <button
              onClick={handleStartSetup}
              disabled={isLoading}
              className="px-4 py-2 bg-[#C5A059] hover:bg-[#D4B06A] text-[#050505] text-xs font-semibold transition-colors flex items-center space-x-2"
            >
              <QrCode className="w-4 h-4" />
              <span>Enable 2FA</span>
            </button>
          )}
        </div>
      </div>

      {/* Live 2FA Code Test Card (When 2FA is Enabled) */}
      {totpEnabled && (
        <div className="border-b border-white/10 pb-6 space-y-4">
          <h3 className="text-sm font-semibold text-[#E5E5E5] flex items-center space-x-2">
            <ShieldCheck className="w-4 h-4 text-[#C5A059]" />
            <span>Test 2FA Authenticator Code</span>
          </h3>
          <p className="text-xs text-[#888888]">
            Enter a live 6-digit TOTP code from your mobile authenticator app or an emergency backup code to verify.
          </p>

          <form onSubmit={handleTestVerify} className="flex flex-col sm:flex-row items-stretch sm:items-center space-y-2 sm:space-y-0 sm:space-x-3 max-w-md">
            <input
              type="text"
              value={testCode}
              onChange={(e) => setTestCode(e.target.value)}
              placeholder="e.g. 123456 or A1B2-C3D4"
              className="bg-[#050505] border border-white/10 px-3 py-2 text-xs font-mono text-[#E5E5E5] focus:outline-none focus:border-[#C5A059] flex-1"
            />
            <button
              type="submit"
              disabled={isVerifying || !testCode}
              className="px-4 py-2 bg-[#151515] hover:bg-white/10 text-xs font-mono text-[#E5E5E5] border border-white/10 transition-colors"
            >
              Verify Code
            </button>
          </form>

          {testResult && (
            <p className="text-xs font-mono mt-2 text-[#E5E5E5] bg-[#050505] border border-white/10 p-3 rounded">
              {testResult}
            </p>
          )}
        </div>
      )}

      {/* Setup Modal */}
      {showSetupModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#080808] border border-white/10 rounded-xl w-full max-w-lg p-6 space-y-5 shadow-2xl animate-in fade-in zoom-in-95 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div className="flex items-center space-x-2">
                <QrCode className="w-5 h-5 text-[#C5A059]" />
                <h3 className="text-lg font-serif italic text-[#E5E5E5]">Set Up Authenticator App</h3>
              </div>
              <button
                onClick={() => setShowSetupModal(false)}
                className="text-[#888888] hover:text-[#E5E5E5] text-xs font-mono"
              >
                Close
              </button>
            </div>

            {/* Step 1: Scan QR */}
            <div className="space-y-3">
              <p className="text-xs text-[#888888]">
                1. Scan this QR code using Google Authenticator, Authy, 1Password, or Apple Keychain:
              </p>
              
              <div className="flex flex-col items-center justify-center bg-white p-4 rounded-lg w-48 h-48 mx-auto shadow-lg">
                {qrCodeUrl ? (
                  <img src={qrCodeUrl} alt="2FA QR Code" className="w-40 h-40 object-contain" />
                ) : (
                  <div className="text-xs text-black font-mono">Generating QR...</div>
                )}
              </div>

              <div className="text-center space-y-1">
                <span className="text-[10px] text-[#888888] font-mono">Manual Secret Key:</span>
                <p className="text-xs font-mono text-[#C5A059] bg-[#050505] border border-white/10 py-1.5 px-3 rounded inline-block select-all">
                  {secret}
                </p>
              </div>
            </div>

            {/* Step 2: Emergency Backup Codes */}
            <div className="space-y-2 border-t border-b border-white/10 py-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#E5E5E5]">Emergency Recovery Codes</span>
                <button
                  type="button"
                  onClick={copyBackupCodes}
                  className="text-[10px] font-mono text-[#C5A059] hover:underline flex items-center space-x-1"
                >
                  {copiedBackup ? <Check className="w-3 h-3 text-green-400" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedBackup ? 'Copied!' : 'Copy All Codes'}</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px] font-mono bg-[#050505] border border-white/10 p-3 rounded">
                {backupCodes.map((code, idx) => (
                  <div key={idx} className="text-[#888888]">
                    {idx + 1}. <span className="text-[#E5E5E5]">{code}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Step 3: Enter 6-digit code */}
            <form onSubmit={handleEnable2fa} className="space-y-3">
              <label className="block text-xs text-[#888888]">
                2. Enter the 6-digit code generated by your authenticator app:
              </label>

              <div className="flex space-x-2">
                <input
                  type="text"
                  maxLength={8}
                  value={verifyCode}
                  onChange={(e) => setVerifyCode(e.target.value.replace(/[^0-9a-zA-Z]/g, ''))}
                  placeholder="123456"
                  className="bg-[#050505] border border-white/10 rounded px-3 py-2 text-center text-base font-mono text-[#E5E5E5] tracking-widest focus:outline-none focus:border-[#C5A059] flex-1"
                />
                <button
                  type="submit"
                  disabled={verifyCode.trim().length < 6 || isVerifying}
                  className="px-5 py-2 bg-[#C5A059] hover:bg-[#D4B06A] text-[#050505] text-xs font-semibold rounded disabled:opacity-50 transition-colors"
                >
                  {isVerifying ? 'Verifying...' : 'Confirm & Enable 2FA'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
