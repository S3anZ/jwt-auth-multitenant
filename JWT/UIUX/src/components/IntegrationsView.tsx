import React, { useState } from 'react';
import { Layers, CheckCircle2, Zap, Send, Copy, Plus, RefreshCw, Key, ShieldCheck, X } from 'lucide-react';

interface IntegrationsViewProps {
  onNotifyToast: (title: string, message: string, type?: 'success' | 'error' | 'info') => void;
}

export const IntegrationsView: React.FC<IntegrationsViewProps> = ({ onNotifyToast }) => {
  const [webhooks, setWebhooks] = useState([
    {
      id: 'wh_1',
      name: 'Slack Security Alerts',
      url: 'https://hooks.slack.com/services/T00/B00/XXXXX',
      events: ['auth.login_failed', 'auth.token_reuse'],
      active: true,
    },
    {
      id: 'wh_2',
      name: 'Datadog SIEM Telemetry Stream',
      url: 'https://http-intake.logs.datadoghq.com/v1/input',
      events: ['audit.*', 'auth.2fa_enabled'],
      active: true,
    },
    {
      id: 'wh_3',
      name: 'Custom Webhook Relay',
      url: 'https://api.mycompany.com/webhooks/deploycore',
      events: ['auth.passkey_registered'],
      active: false,
    },
  ]);

  const [testingId, setTestingId] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [eventType, setEventType] = useState('audit.*');

  const handleTestWebhook = (webhookName: string, id: string) => {
    setTestingId(id);
    setTimeout(() => {
      setTestingId(null);
      onNotifyToast('Webhook Tested', `Test payload delivered successfully to ${webhookName}.`, 'success');
    }, 1200);
  };

  const handleToggleActive = (id: string) => {
    setWebhooks((prev) =>
      prev.map((w) => (w.id === id ? { ...w, active: !w.active } : w))
    );
    onNotifyToast('Status Updated', 'Webhook activation state toggled.', 'info');
  };

  const handleAddWebhook = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !url.trim()) return;

    const newWebhook = {
      id: 'wh_' + Math.random().toString(36).substring(2, 9),
      name: name.trim(),
      url: url.trim(),
      events: [eventType],
      active: true,
    };

    setWebhooks((prev) => [...prev, newWebhook]);
    setName('');
    setUrl('');
    setShowAddModal(false);
    onNotifyToast('Webhook Subscribed', `Created dynamic webhook relay for ${name.trim()}.`, 'success');
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto my-4">
      {/* Header */}
      <div className="border-b border-white/10 pb-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="flex items-center space-x-4">
          <div className="w-12 h-12 bg-[#C5A059]/10 border border-[#C5A059]/30 text-[#C5A059] flex items-center justify-center">
            <Zap className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h2 className="text-xl font-light font-serif italic text-[#E5E5E5]">Webhooks & SIEM Integrations</h2>
              <span className="text-[10px] font-mono text-[#C5A059]">
                🟢 Live • Active Relays
              </span>
            </div>
            <p className="text-xs text-[#888888] mt-1">
              Stream security audit events and JWT telemetry directly to Slack, Datadog, or custom webhooks.
            </p>
          </div>
        </div>

        <button
          onClick={() => setShowAddModal(true)}
          className="px-4 py-2 bg-[#C5A059] hover:bg-[#D4B06A] text-[#050505] font-semibold text-xs transition-colors flex items-center space-x-2"
        >
          <Plus className="w-4 h-4" />
          <span>Add Custom Webhook</span>
        </button>
      </div>

      {/* Webhooks Grid */}
      <div className="border-b border-white/10 pb-6 space-y-4">
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <h3 className="text-sm font-semibold text-[#E5E5E5] flex items-center space-x-2">
            <Layers className="w-4 h-4 text-[#C5A059]" />
            <span>Configured Webhook Subscriptions</span>
          </h3>
          <span className="text-xs font-mono text-[#888888]">{webhooks.length} Active</span>
        </div>

        <div className="space-y-3">
          {webhooks.map((wh) => (
            <div
              key={wh.id}
              className="p-3 bg-[#050505] border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="flex items-center space-x-3">
                  <h4 className="text-xs font-mono font-semibold text-[#E5E5E5]">{wh.name}</h4>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-mono border ${
                    wh.active ? 'bg-[#C5A059]/10 text-[#C5A059] border-[#C5A059]/30' : 'bg-white/5 text-[#888888] border-white/10'
                  }`}>
                    {wh.active ? 'Active' : 'Paused'}
                  </span>
                </div>
                <p className="text-[11px] text-[#888888] font-mono truncate max-w-md">{wh.url}</p>
                <div className="flex items-center space-x-1.5 pt-1">
                  {wh.events.map((evt, idx) => (
                    <span key={idx} className="px-1.5 py-0.5 rounded text-[9px] font-mono bg-white/5 text-[#888888]">
                      {evt}
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex items-center space-x-2 self-start sm:self-center">
                <button
                  onClick={() => handleTestWebhook(wh.name, wh.id)}
                  disabled={testingId === wh.id}
                  className="px-3 py-1.5 bg-[#151515] hover:bg-white/10 text-xs font-mono text-[#E5E5E5] border border-white/10 rounded transition-colors flex items-center space-x-1.5"
                >
                  {testingId === wh.id ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#C5A059]" />
                  ) : (
                    <Send className="w-3.5 h-3.5 text-[#C5A059]" />
                  )}
                  <span>{testingId === wh.id ? 'Sending...' : 'Test Payload'}</span>
                </button>

                <button
                  onClick={() => handleToggleActive(wh.id)}
                  className={`px-3 py-1.5 text-xs font-mono rounded transition-colors border ${
                    wh.active ? 'bg-white/5 border-white/10 text-[#888888] hover:text-[#E5E5E5]' : 'bg-[#C5A059]/10 text-[#C5A059] border-[#C5A059]/30'
                  }`}
                >
                  {wh.active ? 'Pause' : 'Activate'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Add Webhook Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-md bg-[#080808] border border-white/10 rounded-xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h3 className="text-sm font-semibold text-[#E5E5E5] flex items-center space-x-2">
                <Zap className="w-4 h-4 text-[#C5A059]" />
                <span>Subscribe New Custom Webhook</span>
              </h3>
              <button
                onClick={() => setShowAddModal(false)}
                className="text-[#888888] hover:text-white transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddWebhook} className="space-y-4 text-xs font-mono">
              <div>
                <label className="block text-[#888888] mb-1">Webhook Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Discord Alerts or Production Relay"
                  className="w-full bg-[#050505] border border-white/10 rounded px-3 py-2 text-[#E5E5E5] focus:outline-none focus:border-[#C5A059]"
                />
              </div>

              <div>
                <label className="block text-[#888888] mb-1">Payload Destination URL</label>
                <input
                  type="url"
                  required
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://api.mycompany.com/webhooks/deploycore"
                  className="w-full bg-[#050505] border border-white/10 rounded px-3 py-2 text-[#E5E5E5] focus:outline-none focus:border-[#C5A059]"
                />
              </div>

              <div>
                <label className="block text-[#888888] mb-1">Event Subscriptions</label>
                <select
                  value={eventType}
                  onChange={(e) => setEventType(e.target.value)}
                  className="w-full bg-[#050505] border border-white/10 rounded px-3 py-2 text-[#E5E5E5] focus:outline-none focus:border-[#C5A059]"
                >
                  <option value="audit.*">audit.* (All Audit Events)</option>
                  <option value="auth.login_failed">auth.login_failed</option>
                  <option value="auth.token_reuse">auth.token_reuse</option>
                  <option value="auth.2fa_enabled">auth.2fa_enabled</option>
                  <option value="auth.passkey_registered">auth.passkey_registered</option>
                </select>
              </div>

              <div className="pt-2 flex items-center justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-3 py-1.5 bg-[#151515] hover:bg-white/10 text-[#888888] border border-white/10 rounded"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-[#C5A059] hover:bg-[#D4B06A] text-[#050505] font-semibold rounded"
                >
                  Create Subscription
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
