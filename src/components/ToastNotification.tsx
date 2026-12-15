import React from 'react';
import { CheckCircle2, X, Clock, ArrowRight } from 'lucide-react';
import { ToastItem } from '../utils/userHistory.ts';

interface ToastNotificationProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
  onViewHistory: () => void;
  actionLabel?: string;
}

export const ToastNotification: React.FC<ToastNotificationProps> = ({
  toasts,
  onDismiss,
  onViewHistory,
  actionLabel = 'View My History',
}) => {
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed top-20 right-4 z-[60] flex flex-col gap-3 max-w-sm w-[calc(100vw-2rem)] pointer-events-none"
      aria-live="polite"
      aria-atomic="true"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role="status"
          data-testid="toast-notification"
          className="pointer-events-auto rounded-2xl bg-slate-900 border border-emerald-500/40 shadow-2xl shadow-emerald-950/50 p-4 text-slate-100 animate-in slide-in-from-top-2 fade-in duration-200"
        >
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0 text-emerald-400">
              <CheckCircle2 className="w-5 h-5" />
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-start justify-between gap-2">
                <h4 className="text-sm font-bold text-white leading-snug">
                  {toast.title}
                </h4>
                <button
                  type="button"
                  onClick={() => onDismiss(toast.id)}
                  className="p-1 -mt-1 -mr-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                  aria-label="Dismiss notification"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                {toast.description}
              </p>

              <div className="mt-2.5 flex items-center justify-between gap-2 pt-2 border-t border-slate-800">
                <span className="font-mono text-[11px] font-bold text-emerald-400">
                  Ref: {toast.referenceId}
                </span>

                <button
                  type="button"
                  onClick={() => {
                    onDismiss(toast.id);
                    onViewHistory();
                  }}
                  className="inline-flex items-center gap-1 text-xs font-bold text-emerald-400 hover:text-emerald-300 transition-colors cursor-pointer"
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>{actionLabel}</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
};
