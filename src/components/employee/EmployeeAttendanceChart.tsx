import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3 } from 'lucide-react';
import { AttendanceRecord } from '../../types/index.ts';
import {
  DailyAttendanceChartPoint,
  buildMonthlyAttendanceChartData,
} from '../../utils/attendanceChartLogic.ts';
import { formatIstDateLabel } from '../../utils/hrLogic.ts';

interface EmployeeAttendanceChartProps {
  attendance: AttendanceRecord[];
  monthKey: string;
  todayIst: string;
}

function getBarColor(status: DailyAttendanceChartPoint['status']): string {
  switch (status) {
    case 'full_shift':
      return '#10b981';
    case 'partial_shift':
      return '#3b82f6';
    case 'in_progress':
      return '#06b6d4';
    case 'missing_out':
      return '#f59e0b';
    default:
      return '#1e293b';
  }
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: DailyAttendanceChartPoint }>;
}

const AttendanceChartTooltip: React.FC<CustomTooltipProps> = ({ active, payload }) => {
  const point = payload?.[0]?.payload;
  if (!active || !point) return null;

  return (
    <div className="rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-xs shadow-xl space-y-1">
      <div className="font-bold text-white flex items-center justify-between gap-3">
        <span>{formatIstDateLabel(point.workDate)}</span>
        {point.attendanceType && (
          <span
            className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
              point.attendanceType === 'half_day'
                ? 'bg-orange-500/20 text-orange-300'
                : 'bg-emerald-500/20 text-emerald-300'
            }`}
          >
            {point.attendanceType === 'half_day' ? 'Half Day (0.5)' : 'Full Day (1)'}
          </span>
        )}
      </div>
      <div className="flex items-center justify-between gap-4 text-slate-300">
        <span>Worked:</span>
        <span className="font-mono font-semibold text-white">{point.durationLabel}</span>
      </div>
      <div className="flex items-center justify-between gap-4 text-slate-400">
        <span>Punch In:</span>
        <span className="font-mono text-slate-200">{point.punchInLabel}</span>
      </div>
      <div className="flex items-center justify-between gap-4 text-slate-400">
        <span>Punch Out:</span>
        <span className="font-mono text-slate-200">{point.punchOutLabel}</span>
      </div>
    </div>
  );
};

export const EmployeeAttendanceChart: React.FC<EmployeeAttendanceChartProps> = ({
  attendance,
  monthKey,
  todayIst,
}) => {
  const summary = useMemo(
    () => buildMonthlyAttendanceChartData(attendance, monthKey, todayIst),
    [attendance, monthKey, todayIst]
  );

  const maxHours = useMemo(() => {
    const peak = summary.points.reduce((acc, p) => Math.max(acc, p.hours), 0);
    return Math.max(10, Math.ceil(peak + 1));
  }, [summary.points]);

  return (
    <div
      className="rounded-2xl bg-slate-900 border border-slate-800 p-4 sm:p-5 space-y-4"
      data-testid="employee-attendance-chart"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-blue-500/15 border border-blue-500/30 flex items-center justify-center shrink-0">
            <BarChart3 className="w-4 h-4 text-blue-400" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-white">Monthly Attendance Summary</h2>
            <p className="text-xs text-slate-400">
              Daily work hours and punch consistency for {monthKey}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500 inline-block" />
            8h+ Full Shift
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-blue-500 inline-block" />
            Under 8h
          </span>
        </div>
      </div>

      {/* Consistency & Hours Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3">
          <p className="text-[11px] text-slate-400">Punch Consistency</p>
          <p className="text-lg font-extrabold text-emerald-400 mt-0.5 tabular-nums">
            {summary.punchConsistencyPct}%
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5">
            {summary.completePunches} complete
            {summary.missingPunchOuts > 0 ? ` · ${summary.missingPunchOuts} missing out` : ''}
          </p>
        </div>

        <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3">
          <p className="text-[11px] text-slate-400">Avg Daily Hours</p>
          <p className="text-lg font-extrabold text-white mt-0.5 tabular-nums">
            {summary.avgDailyHours}h
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5">Target 8h per shift</p>
        </div>

        <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3">
          <p className="text-[11px] text-slate-400">Full Shifts (8h+)</p>
          <p className="text-lg font-extrabold text-blue-400 mt-0.5 tabular-nums">
            {summary.fullShiftDays}
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5">
            of {summary.daysPresent} day{summary.daysPresent === 1 ? '' : 's'} present
          </p>
        </div>
      </div>

      {/* Recharts Daily Work Hours Bar Chart */}
      {summary.daysPresent === 0 ? (
        <div className="h-44 rounded-xl bg-slate-950/50 border border-dashed border-slate-800 flex items-center justify-center px-4 text-center text-xs text-slate-400">
          No punch records logged for {monthKey} yet. Completed shifts will appear here automatically.
        </div>
      ) : (
        <div className="w-full h-56 pt-1">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={summary.points}
              margin={{ top: 10, right: 8, left: -18, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
              <XAxis
                dataKey="dayLabel"
                tick={{ fill: '#94a3b8', fontSize: 11 }}
                axisLine={{ stroke: '#334155' }}
                tickLine={false}
                interval="preserveStartEnd"
              />
              <YAxis
                domain={[0, maxHours]}
                tick={{ fill: '#94a3b8', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(val: number) => `${val}h`}
              />
              <Tooltip
                content={<AttendanceChartTooltip />}
                cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }}
              />
              <ReferenceLine
                y={8}
                stroke="#10b981"
                strokeDasharray="4 4"
                strokeOpacity={0.6}
              />
              <Bar dataKey="hours" radius={[4, 4, 0, 0]} maxBarSize={18}>
                {summary.points.map((point) => (
                  <Cell key={point.workDate} fill={getBarColor(point.status)} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
};
