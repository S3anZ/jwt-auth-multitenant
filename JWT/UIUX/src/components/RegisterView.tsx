import React, { useState } from 'react';
import { BrandLogo } from './BrandLogo';
import { ShieldCheck, ArrowRight, AlertCircle } from 'lucide-react';

interface RegisterViewProps {
  onRegisterSuccess: (email: string, accessToken: string) => void;
  onSwitchToLogin: () => void;
}

export const RegisterView: React.FC<RegisterViewProps> = ({
  onRegisterSuccess,
  onSwitchToLogin,
}) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!email.includes('@') || !email.includes('.')) {
      setError('Please enter a valid email address.');
      return;
    }

    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }

    setIsLoading(true);

    try {
      const { registerApi, loginApi } = await import('../lib/api');
      
      // 1. Register User in Backend
      await registerApi(email, password);

      // 2. Auto Login to receive RS256 Access Token + Refresh Cookie
      const loginRes = await loginApi(email, password);

      setIsLoading(false);
      onRegisterSuccess(email, loginRes.accessToken);
    } catch (err: unknown) {
      setIsLoading(false);
      const msg = err instanceof Error ? err.message : 'Registration failed';
      setError(msg);
    }
  };

  return (
    <div className="min-h-[85vh] flex flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        {/* Brand Header */}
        <div className="text-center mb-8 flex flex-col items-center">
          <div className="mb-3">
            <BrandLogo size={48} className="w-12 h-12 drop-shadow-md" />
          </div>
          <h1 className="text-3xl font-light font-serif italic text-[#E5E5E5] tracking-tight">Create Developer Account</h1>
          <p className="text-xs text-[#888888] mt-2">
            Executive JWT security, high-frequency deployment telemetry, and control.
          </p>
        </div>

        {/* Card Form */}
        <div className="py-4 space-y-4">
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="p-3 bg-[#FF4D4D]/10 border border-[#FF4D4D]/40 text-xs text-[#FF4D4D] flex items-center space-x-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#888888] mb-1">Full Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Alex Mercer"
                className="w-full bg-[#050505] border border-white/10 px-3 py-2 text-xs text-[#E5E5E5] focus:outline-none focus:border-[#C5A059] transition-colors font-mono placeholder:text-neutral-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#888888] mb-1">Work Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                placeholder="developer@deploycore.io"
                className={`w-full bg-[#050505] border px-3 py-2 text-xs text-[#E5E5E5] focus:outline-none transition-colors font-mono placeholder:text-neutral-600 ${
                  error ? 'border-[#FF4D4D]/80' : 'border-white/10 focus:border-[#C5A059]'
                }`}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#888888] mb-1">Password (min 8 chars)</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                placeholder="••••••••••••"
                className="w-full bg-[#050505] border border-white/10 rounded px-3 py-2 text-xs text-[#E5E5E5] focus:outline-none focus:border-[#C5A059] transition-colors font-mono"
              />
            </div>

            {/* Security badge */}
            <div className="flex items-center space-x-2 text-[11px] text-[#888888] pt-1">
              <ShieldCheck className="w-3.5 h-3.5 text-[#C5A059]" />
              <span>Includes RS256 JWT access token signing & httpOnly refresh cookie.</span>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full bg-[#C5A059] text-[#050505] font-semibold text-xs py-2.5 rounded hover:bg-[#D4B06A] transition-all flex items-center justify-center space-x-2 shadow-md mt-2 disabled:opacity-50"
            >
              {isLoading ? (
                <span>Registering & Authenticating...</span>
              ) : (
                <>
                  <span>Create Account & Enter Dashboard</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          </form>

          {/* Toggle to Login */}
          <div className="mt-6 pt-4 border-t border-white/10 text-center text-xs text-[#888888]">
            Already have an account?{' '}
            <button
              onClick={onSwitchToLogin}
              className="text-[#E5E5E5] font-medium hover:underline hover:text-white transition-colors"
            >
              Sign in
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
