import React from 'react';
import { NotificationToast } from '../types';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

interface ToastProps {
  toasts: NotificationToast[];
  onDismiss: (id: string) => void;
}

export const ToastNotification: React.FC<ToastProps> = ({ toasts, onDismiss }) => {
  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col space-y-2 max-w-sm w-full pointer-events-none">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className="pointer-events-auto bg-[#080808] border border-[#C5A059]/30 rounded-lg p-3.5 shadow-2xl flex items-start justify-between space-x-3 text-xs text-[#E5E5E5] animate-in slide-in-from-bottom-5 duration-200"
        >
          <div className="flex items-start space-x-2.5">
            {toast.type === 'success' && <CheckCircle2 className="w-4 h-4 text-[#C5A059] shrink-0 mt-0.5" />}
            {toast.type === 'error' && <AlertCircle className="w-4 h-4 text-[#FF4D4D] shrink-0 mt-0.5" />}
            {toast.type === 'warning' && <AlertCircle className="w-4 h-4 text-[#F5A623] shrink-0 mt-0.5" />}
            {toast.type === 'info' && <Info className="w-4 h-4 text-[#C5A059] shrink-0 mt-0.5" />}
            <div>
              <p className="font-semibold text-[#E5E5E5] font-serif italic text-sm">{toast.title}</p>
              <p className="text-[#888888] text-[11px] mt-0.5 leading-snug">{toast.message}</p>
            </div>
          </div>

          <button
            onClick={() => onDismiss(toast.id)}
            className="text-[#888888] hover:text-[#E5E5E5] p-0.5 rounded transition-colors shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
};
