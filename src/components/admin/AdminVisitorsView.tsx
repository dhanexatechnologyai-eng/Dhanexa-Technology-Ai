import React, { useMemo } from 'react';
import { Calendar, Eye, TrendingUp } from 'lucide-react';
import { VisitorStatsSnapshot } from '../../types/index.ts';
import {
  formatVisitorDateLabel,
  summarizeVisitorHistory,
} from '../../utils/visitorLogic.ts';
import { ResponsiveTableWrapper } from '../ResponsiveTableWrapper.tsx';

interface AdminVisitorsViewProps {
  stats: VisitorStatsSnapshot;
}

export const AdminVisitorsView: React.FC<AdminVisitorsViewProps> = ({ stats }) => {
  const historySummary = useMemo(
    () => summarizeVisitorHistory(stats.daily, stats.todayDateKey),
    [stats.daily, stats.todayDateKey]
  );

  const tableRows = useMemo(() => {
    const hasTodayRow = stats.daily.some((r) => r.date === stats.todayDateKey);
    if (hasTodayRow) return stats.daily;
    return [{ date: stats.todayDateKey, count: stats.todayVisitors }, ...stats.daily];
  }, [stats.daily, stats.todayDateKey, stats.todayVisitors]);

  return (
    <div className="space-y-4" data-testid="admin-visitors-view">
      {/* Live Sync Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 max-w-3xl">
        <div className="inline-flex items-center gap-2 text-xs text-slate-300">
          <span className="inline-block w-2 h-2 rounded-full bg-emerald-400 animate-pulse" aria-hidden="true" />
          <span className="font-semibold">Real-time Visitor Tracking Active</span>
          <span className="text-slate-500">• IST ({stats.todayDateKey})</span>
        </div>
        <div className="text-[11px] text-slate-400">
          Anonymous session counts • Zero personal data stored
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-3xl">
        <div className="p-4 rounded-xl bg-slate-900 border border-slate-800">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span className="font-semibold">Today&apos;s Visitors</span>
            <Calendar className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-white font-mono tabular-nums">
            {stats.todayVisitors.toLocaleString('en-IN')}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            {formatVisitorDateLabel(stats.todayDateKey)}
          </div>
        </div>

        <div className="p-4 rounded-xl bg-slate-900 border border-slate-800">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span className="font-semibold">Last 7 Days</span>
            <TrendingUp className="w-4 h-4 text-sky-400" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-white font-mono tabular-nums">
            {historySummary.last7Days.toLocaleString('en-IN')}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            30 days: {historySummary.last30Days.toLocaleString('en-IN')}
          </div>
        </div>

        <div className="p-4 rounded-xl bg-slate-900 border border-slate-800">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span className="font-semibold">Total Visitors Since Launch</span>
            <Eye className="w-4 h-4 text-indigo-400" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-white font-mono tabular-nums">
            {stats.totalVisitors.toLocaleString('en-IN')}
          </div>
          <div className="mt-1 text-xs text-slate-400">All-time website visits</div>
        </div>
      </div>

      {/* Day-wise Table (Latest Date First) */}
      <ResponsiveTableWrapper
        ariaLabel="Daily visitors table"
        className="rounded-xl bg-slate-900 border border-slate-800 overflow-hidden max-w-3xl"
      >
        <table className="w-full min-w-[340px] text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-800 bg-slate-950/60 text-slate-400">
              <th className="py-3 px-4 font-semibold">Date</th>
              <th className="py-3 px-4 font-semibold text-right">Visitors</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800">
            {tableRows.length === 0 ? (
              <tr>
                <td colSpan={2} className="py-8 px-4 text-center text-slate-400">
                  No visitor counts recorded yet.
                </td>
              </tr>
            ) : (
              tableRows.map((row) => {
                const isToday = row.date === stats.todayDateKey;
                return (
                  <tr
                    key={row.date}
                    className={
                      isToday
                        ? 'bg-emerald-500/10 hover:bg-emerald-500/15'
                        : 'hover:bg-slate-800/35'
                    }
                  >
                    <td className="py-3 px-4 text-white font-medium">
                      <span>{formatVisitorDateLabel(row.date)}</span>
                      <span className="ml-2 text-[11px] font-mono text-slate-400">
                        ({row.date})
                      </span>
                      {isToday && (
                        <span className="ml-2 inline-flex items-center px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                          Today
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-semibold text-emerald-400 tabular-nums">
                      {row.count.toLocaleString('en-IN')}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </ResponsiveTableWrapper>
    </div>
  );
};
