import React from 'react';
import { Calendar, Eye } from 'lucide-react';
import { VisitorStatsSnapshot } from '../../types/index.ts';
import { formatVisitorDateLabel } from '../../utils/visitorLogic.ts';
import { ResponsiveTableWrapper } from '../ResponsiveTableWrapper.tsx';

interface AdminVisitorsViewProps {
  stats: VisitorStatsSnapshot;
}

export const AdminVisitorsView: React.FC<AdminVisitorsViewProps> = ({ stats }) => {
  return (
    <div className="space-y-4" data-testid="admin-visitors-view">
      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-2xl">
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
        className="rounded-xl bg-slate-900 border border-slate-800 overflow-hidden max-w-2xl"
      >
        <table className="w-full min-w-[340px] text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-800 bg-slate-950/60 text-slate-400">
              <th className="py-3 px-4 font-semibold">Date</th>
              <th className="py-3 px-4 font-semibold text-right">Visitors</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800">
            {stats.daily.length === 0 ? (
              <tr>
                <td colSpan={2} className="py-8 px-4 text-center text-slate-400">
                  No visitor counts recorded yet.
                </td>
              </tr>
            ) : (
              stats.daily.map((row) => (
                <tr key={row.date} className="hover:bg-slate-800/35">
                  <td className="py-3 px-4 text-white font-medium">
                    <span>{formatVisitorDateLabel(row.date)}</span>
                    <span className="ml-2 text-[11px] font-mono text-slate-400">
                      ({row.date})
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right font-mono font-semibold text-emerald-400 tabular-nums">
                    {row.count.toLocaleString('en-IN')}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </ResponsiveTableWrapper>
    </div>
  );
};
