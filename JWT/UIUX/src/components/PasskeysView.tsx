import React, { useState, useEffect } from 'react';
import { startRegistration } from '@simplewebauthn/browser';
import { 
  fetchPasskeysApi, registerPasskeyOptionsApi, registerPasskeyVerifyApi, deletePasskeyApi 
} from '../lib/api';
import { 
  Fingerprint, Key, ShieldCheck, Trash2, Plus, Laptop, Smartphone, AlertCircle, Sparkles, RefreshCw
} from 'lucide-react';

interface PasskeyItem {
  id: string;
  credentialId: string;
  deviceName: string;
  createdAt: string;
}

interface PasskeysViewProps {
  rawToken: string;
  onNotifyToast: (title: string, message: string, type?: 'success' | 'error' | 'info') => void;
}

export const PasskeysView: React.FC<PasskeysViewProps> = ({ rawToken, onNotifyToast }) => {
  const [passkeys, setPasskeys] = useState<PasskeyItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRegistering, setIsRegistering] = useState(false);

  const loadPasskeys = async () => {
    if (!rawToken) return;
    setIsLoading(true);
    try {
      const data = await fetchPasskeysApi(rawToken);
      setPasskeys(data.passkeys || []);
    } catch (err: unknown) {
      console.warn('Failed to load passkeys:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadPasskeys();
  }, [rawToken]);

  const handleRegisterPasskey = async () => {
    if (!rawToken) return;

    setIsRegistering(true);
    try {
      // 1. Fetch options from backend
      const options = await registerPasskeyOptionsApi(rawToken);

      // 2. Trigger native browser biometric prompt (Touch ID, Face ID, Windows Hello)
      const attestationRes = await startRegistration({ optionsJSON: options });

      // 3. Verify attestation response with backend
      await registerPasskeyVerifyApi(rawToken, attestationRes);

      onNotifyToast('Passkey Registered', 'Your new biometric passkey was saved to PostgreSQL.', 'success');
      loadPasskeys();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Passkey registration cancelled or failed';
      if (!msg.includes('cancelled')) {
        onNotifyToast('Passkey Error', msg, 'error');
      }
    } finally {
      setIsRegistering(false);
    }
  };

  const handleDeletePasskey = async (id: string) => {
    if (!rawToken) return;
    try {
      await deletePasskeyApi(rawToken, id);
      onNotifyToast('Passkey Revoked', 'The credential was removed from PostgreSQL.', 'info');
      setPasskeys((prev) => prev.filter((p) => p.id !== id));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to delete passkey';
      onNotifyToast('Error', msg, 'error');
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto my-4">
      {/* Main Passkey Status Header */}
      <div className="border-b border-white/10 pb-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="flex items-center space-x-4">
          <div className="w-12 h-12 bg-[#C5A059]/10 border border-[#C5A059]/30 text-[#C5A059] flex items-center justify-center">
            <Fingerprint className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h2 className="text-xl font-light font-serif italic text-[#E5E5E5]">Passkeys & FIDO2 Biometrics</h2>
              <span className="text-[10px] font-mono text-[#C5A059]">
                🟢 Live • {passkeys.length} Registered
              </span>
            </div>
            <p className="text-xs text-[#888888] mt-1">
              Sign in passwordlessly using Touch ID, Face ID, Windows Hello, or YubiKey hardware keys.
            </p>
          </div>
        </div>

        <button
          onClick={handleRegisterPasskey}
          disabled={isRegistering}
          className="px-4 py-2 bg-[#C5A059] hover:bg-[#D4B06A] text-[#050505] text-xs font-semibold transition-colors flex items-center space-x-2 disabled:opacity-50"
        >
          {isRegistering ? (
            <>
              <RefreshCw className="w-4 h-4 animate-spin" />
              <span>Scanning Biometrics...</span>
            </>
          ) : (
            <>
              <Plus className="w-4 h-4" />
              <span>Register New Passkey</span>
            </>
          )}
        </button>
      </div>

      {/* Registered Passkeys List */}
      <div className="border-b border-white/10 pb-6 space-y-4">
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <h3 className="text-sm font-semibold text-[#E5E5E5] flex items-center space-x-2">
            <ShieldCheck className="w-4 h-4 text-[#C5A059]" />
            <span>Your Biometric Passkey Credentials</span>
          </h3>
          <span className="text-xs text-[#888888] font-mono">{passkeys.length} Active</span>
        </div>

        <div className="space-y-3">
          {passkeys.map((p) => (
            <div
              key={p.id}
              className="p-3 bg-[#050505] border border-white/10 flex items-center justify-between hover:border-white/20 transition-colors"
            >
              <div className="flex items-center space-x-4">
                <div className="w-10 h-10 bg-[#151515] border border-white/10 flex items-center justify-center text-[#C5A059]">
                  {p.deviceName?.includes('Mac') ? (
                    <Laptop className="w-5 h-5" />
                  ) : p.deviceName?.includes('Windows') ? (
                    <Laptop className="w-5 h-5" />
                  ) : (
                    <Fingerprint className="w-5 h-5" />
                  )}
                </div>

                <div>
                  <h4 className="text-xs font-mono font-semibold text-[#E5E5E5]">
                    {p.deviceName || 'FIDO2 WebAuthn Passkey'}
                  </h4>
                  <p className="text-[11px] text-[#888888] font-mono mt-0.5">
                    ID: <span className="text-[#C5A059]">{p.credentialId.slice(0, 16)}...</span>
                  </p>
                  <span className="text-[10px] text-[#888888] block mt-0.5">
                    Registered on {new Date(p.createdAt).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}
                  </span>
                </div>
              </div>

              <button
                onClick={() => handleDeletePasskey(p.id)}
                title="Revoke passkey"
                className="p-2 text-[#FF4D4D]/70 hover:text-[#FF4D4D] hover:bg-[#FF4D4D]/10 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}

          {passkeys.length === 0 && !isLoading && (
            <div className="py-8 text-center space-y-3">
              <div className="inline-flex items-center justify-center w-12 h-12 bg-[#151515] text-[#888888]">
                <Key className="w-5 h-5" />
              </div>
              <p className="text-xs text-[#888888]">No passkeys registered yet.</p>
              <button
                onClick={handleRegisterPasskey}
                disabled={isRegistering}
                className="px-3.5 py-1.5 bg-[#151515] hover:bg-white/10 text-xs font-mono text-[#E5E5E5] border border-white/10 rounded transition-colors inline-flex items-center space-x-1.5"
              >
                <Plus className="w-3.5 h-3.5 text-[#C5A059]" />
                <span>Add Your First Passkey</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
