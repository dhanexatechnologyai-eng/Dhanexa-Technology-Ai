import React, { useEffect, useState } from 'react';
import { ArrowDownWideNarrow, ArrowUpNarrowWide, Clock } from 'lucide-react';
import { SortOrder, formatLiveClock } from '../utils/dateTimeSort.ts';

interface SortOrderToggleProps {
  value: SortOrder;
  onChange: (next: SortOrder) => void;
  compact?: boolean;
  className?: string;
  testIdPrefix?: string;
}

/**
 * Right-aligned segmented toggle allowing users/admins to sort any data list
 * Newest First (top-to-bottom) or Oldest First.
 */
export const SortOrderToggle: React.FC<SortOrderToggleProps> = ({
  value,
  onChange,
  compact = false,
  className = '',
  testIdPrefix = 'sort-order',
}) => {
  const pad = compact ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1.5 text-xs';

  return (
    <div
      role="group"
      aria-label="Sort data order"
      data-testid={`${testIdPrefix}-toggle`}
      className={`inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-950 border border-slate-800 shrink-0 ${className}`}
    >
      <button
        type="button"
        aria-pressed={value === 'newest'}
        data-testid={`${testIdPrefix}-newest`}
        onClick={() => onChange('newest')}
        title="Show newest records first (top to bottom)"
        className={`${pad} rounded-md font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
          value === 'newest'
            ? 'bg-emerald-500 text-slate-950 shadow-xs'
            : 'text-slate-300 hover:text-white'
        }`}
      >
        <ArrowDownWideNarrow className="w-3.5 h-3.5 shrink-0" />
        <span>Newest</span>
      </button>
      <button
        type="button"
        aria-pressed={value === 'oldest'}
        data-testid={`${testIdPrefix}-oldest`}
        onClick={() => onChange('oldest')}
        title="Show oldest records first (top to bottom)"
        className={`${pad} rounded-md font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
          value === 'oldest'
            ? 'bg-emerald-500 text-slate-950 shadow-xs'
            : 'text-slate-300 hover:text-white'
        }`}
      >
        <ArrowUpNarrowWide className="w-3.5 h-3.5 shrink-0" />
        <span>Oldest</span>
      </button>
    </div>
  );
};

/**
 * Hook that triggers a lightweight periodic re-render so live relative timestamps
 * ("Just now", "3m ago", etc.) stay accurate in real time.
 */
export function useRealTimeTick(intervalMs = 30000): number {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);

  return nowMs;
}

interface LiveRealTimeClockProps {
  compact?: boolean;
  variant?: 'standalone' | 'dock';
  className?: string;
}

/**
 * Live ticking real-time date & clock readout synced to the viewer's real local time.
 */
export const LiveRealTimeClock: React.FC<LiveRealTimeClockProps> = ({
  compact = false,
  variant = 'standalone',
  className = '',
}) => {
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const { dateText, timeText, zoneLabel } = formatLiveClock(now);

  if (variant === 'dock') {
    return (
      <div
        data-testid="live-realtime-clock"
        title={`Live real-time clock (${dateText}, ${timeText} ${zoneLabel})`}
        className={`inline-flex items-center gap-2 pl-1.5 pr-2.5 h-8 text-[11px] whitespace-nowrap select-none ${className}`}
      >
        <span
          aria-hidden="true"
          className="admin-dock-clock-icon w-6 h-6 rounded-lg bg-emerald-500/15 border border-emerald-500/30 inline-flex items-center justify-center shrink-0"
        >
          <Clock className="w-3.5 h-3.5 text-emerald-400" />
        </span>
        {!compact && (
          <span className="text-slate-300 font-medium tracking-tight">{dateText}</span>
        )}
        <span className="admin-dock-time inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-slate-950/70 border border-slate-800 font-mono tabular-nums">
          <span className="text-white font-semibold tracking-tight">{timeText}</span>
          {zoneLabel && (
            <span className="text-emerald-400 font-bold text-[10px] tracking-wider">
              {zoneLabel}
            </span>
          )}
        </span>
      </div>
    );
  }

  return (
    <div
      data-testid="live-realtime-clock"
      title={`Live real-time clock (${dateText}, ${timeText} ${zoneLabel})`}
      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-800 bg-slate-900 text-[11px] font-mono tabular-nums text-slate-300 whitespace-nowrap ${className}`}
    >
      <Clock className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
      {!compact && <span className="text-slate-400">{dateText}</span>}
      {!compact && <span className="text-slate-600" aria-hidden="true">·</span>}
      <span className="text-white font-semibold">{timeText}</span>
      {zoneLabel && <span className="text-emerald-400/90 text-[10px] font-semibold">{zoneLabel}</span>}
    </div>
  );
};
