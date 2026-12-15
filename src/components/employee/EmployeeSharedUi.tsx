import React from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Ban,
  CheckCircle2,
  Clock,
  Hourglass,
  RefreshCw,
  X,
  XCircle,
} from 'lucide-react';
import { getAvatarTone, getInitials } from '../../utils/hrLogic.ts';
import { toSafeMediaUrl } from '../../utils/securityUtils.ts';

export type HrStatusVariant =
  | 'present'
  | 'half_day'
  | 'working'
  | 'missing_punch_out'
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'cancelled'
  | 'active'
  | 'inactive';

const STATUS_META: Record<
  HrStatusVariant,
  {
    label: string;
    className: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  present: {
    label: 'Present',
    className: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
    icon: CheckCircle2,
  },
  half_day: {
    label: 'Half Day',
    className: 'bg-orange-500/15 text-orange-300 border-orange-500/35',
    icon: Clock,
  },
  working: {
    label: 'Working',
    className: 'bg-blue-500/15 text-blue-300 border-blue-500/35',
    icon: Clock,
  },
  missing_punch_out: {
    label: 'Missing punch-out',
    className: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
    icon: AlertTriangle,
  },
  pending: {
    label: 'Pending',
    className: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
    icon: Hourglass,
  },
  approved: {
    label: 'Approved',
    className: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
    icon: CheckCircle2,
  },
  rejected: {
    label: 'Rejected',
    className: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
    icon: XCircle,
  },
  cancelled: {
    label: 'Cancelled',
    className: 'bg-slate-700/60 text-slate-300 border-slate-600/60',
    icon: Ban,
  },
  active: {
    label: 'Active',
    className: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
    icon: CheckCircle2,
  },
  inactive: {
    label: 'Inactive',
    className: 'bg-slate-700/60 text-slate-300 border-slate-600/60',
    icon: Ban,
  },
};

export const StatusChip: React.FC<{
  status: HrStatusVariant;
  labelOverride?: string;
  size?: 'sm' | 'md';
}> = ({ status, labelOverride, size = 'sm' }) => {
  const meta = STATUS_META[status];
  const Icon = meta.icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-semibold whitespace-nowrap ${
        size === 'md' ? 'px-3 py-1 text-xs' : 'px-2.5 py-0.5 text-[11px]'
      } ${meta.className}`}
    >
      <Icon className={size === 'md' ? 'w-3.5 h-3.5 shrink-0' : 'w-3 h-3 shrink-0'} />
      <span>{labelOverride || meta.label}</span>
    </span>
  );
};

export const EmployeeAvatar: React.FC<{
  fullName: string;
  photoURL?: string | null;
  seed?: string;
  size?: 'sm' | 'md' | 'lg';
}> = ({ fullName, photoURL, seed, size = 'md' }) => {
  const dims =
    size === 'lg'
      ? 'w-16 h-16 text-lg rounded-2xl'
      : size === 'sm'
      ? 'w-8 h-8 text-xs rounded-xl'
      : 'w-10 h-10 text-sm rounded-xl';

  const safePhotoUrl = toSafeMediaUrl(photoURL);
  if (safePhotoUrl) {
    return (
      <img
        src={safePhotoUrl}
        alt={fullName}
        referrerPolicy="no-referrer"
        className={`${dims} object-cover border border-slate-700 shrink-0`}
      />
    );
  }

  const tone = getAvatarTone(seed || fullName);
  return (
    <div
      aria-hidden="true"
      className={`${dims} border font-bold flex items-center justify-center shrink-0 select-none ${tone}`}
    >
      {getInitials(fullName)}
    </div>
  );
};

export const HrSkeletonCards: React.FC<{ count?: number }> = ({ count = 3 }) => (
  <div className="space-y-3" aria-busy="true" aria-label="Loading">
    {Array.from({ length: count }).map((_, idx) => (
      <div
        key={idx}
        className="rounded-2xl bg-slate-900 border border-slate-800 p-5 animate-pulse space-y-3"
      >
        <div className="flex items-center justify-between gap-4">
          <div className="h-4 w-40 rounded-lg bg-slate-800" />
          <div className="h-5 w-20 rounded-full bg-slate-800" />
        </div>
        <div className="h-3 w-2/3 rounded-lg bg-slate-800/80" />
      </div>
    ))}
  </div>
);

export const HrEmptyState: React.FC<{
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  hint: string;
  action?: React.ReactNode;
}> = ({ icon: Icon, title, hint, action }) => (
  <div className="rounded-2xl bg-slate-900/80 border border-slate-800 p-8 sm:p-10 text-center flex flex-col items-center justify-center">
    <div className="w-12 h-12 rounded-2xl bg-blue-500/10 border border-blue-500/25 flex items-center justify-center text-blue-400 mb-3">
      <Icon className="w-5 h-5" />
    </div>
    <h3 className="text-sm font-bold text-white">{title}</h3>
    <p className="text-xs text-slate-400 mt-1 max-w-sm leading-relaxed">{hint}</p>
    {action ? <div className="mt-4">{action}</div> : null}
  </div>
);

export const HrErrorState: React.FC<{
  message: string;
  onRetry: () => void;
}> = ({ message, onRetry }) => (
  <div
    role="alert"
    className="rounded-2xl bg-rose-950/40 border border-rose-500/35 p-6 text-center flex flex-col items-center justify-center space-y-3"
  >
    <div className="w-11 h-11 rounded-2xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400">
      <AlertCircle className="w-5 h-5" />
    </div>
    <div className="space-y-1">
      <h3 className="text-sm font-bold text-white">Something went wrong</h3>
      <p className="text-xs text-rose-200 max-w-md">{message}</p>
    </div>
    <button
      type="button"
      onClick={onRetry}
      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold border border-slate-700 transition-colors cursor-pointer"
    >
      <RefreshCw className="w-3.5 h-3.5" />
      <span>Retry</span>
    </button>
  </div>
);

export interface SimpleToastMessage {
  id: string;
  title: string;
  description?: string;
  variant: 'success' | 'error' | 'info';
}

export const EmployeeToastStack: React.FC<{
  toasts: SimpleToastMessage[];
  onDismiss: (id: string) => void;
}> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed top-4 right-4 z-[70] flex flex-col gap-2.5 max-w-sm w-[calc(100vw-2rem)] pointer-events-none"
      aria-live="polite"
      aria-atomic="true"
    >
      {toasts.map((toast) => {
        const borderTone =
          toast.variant === 'error'
            ? 'border-rose-500/45'
            : toast.variant === 'info'
            ? 'border-blue-500/45'
            : 'border-emerald-500/45';
        const iconWrap =
          toast.variant === 'error'
            ? 'bg-rose-500/15 border-rose-500/30 text-rose-400'
            : toast.variant === 'info'
            ? 'bg-blue-500/15 border-blue-500/30 text-blue-400'
            : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400';

        return (
          <div
            key={toast.id}
            role="status"
            className={`pointer-events-auto rounded-2xl bg-slate-900 border ${borderTone} shadow-2xl p-4 text-slate-100`}
          >
            <div className="flex items-start gap-3">
              <div
                className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${iconWrap}`}
              >
                {toast.variant === 'error' ? (
                  <AlertCircle className="w-4 h-4" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-bold text-white leading-snug">{toast.title}</p>
                  <button
                    type="button"
                    onClick={() => onDismiss(toast.id)}
                    className="p-1 -mt-1 -mr-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                    aria-label="Dismiss notification"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                {toast.description ? (
                  <p className="text-xs text-slate-300 mt-1 leading-relaxed">{toast.description}</p>
                ) : null}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};
