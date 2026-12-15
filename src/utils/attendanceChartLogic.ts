import { AttendanceDayType, AttendanceRecord } from '../types/index.ts';
import {
  computeWorkedMinutes,
  formatDurationMinutes,
  formatIstTime,
  isMissingPunchOut,
  resolveAttendanceDayType,
} from './hrLogic.ts';

export type DailyAttendanceChartStatus =
  | 'full_shift'
  | 'partial_shift'
  | 'in_progress'
  | 'missing_out'
  | 'no_record';

export interface DailyAttendanceChartPoint {
  day: number;
  dayLabel: string;
  workDate: string;
  hours: number;
  minutes: number;
  status: DailyAttendanceChartStatus;
  attendanceType?: AttendanceDayType;
  punchInLabel: string;
  punchOutLabel: string;
  durationLabel: string;
}

export interface MonthlyAttendanceChartSummary {
  monthKey: string;
  daysInMonth: number;
  daysPresent: number;
  halfDayCount: number;
  completePunches: number;
  inProgressDays: number;
  missingPunchOuts: number;
  fullShiftDays: number;
  punchConsistencyPct: number;
  totalMinutes: number;
  totalHoursFormatted: string;
  avgDailyHours: number;
  points: DailyAttendanceChartPoint[];
}

export const FULL_SHIFT_MINUTES = 8 * 60;

export function getDaysInMonth(monthKey: string): number {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey.trim());
  if (!match) return 30;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) return 30;
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function buildMonthlyAttendanceChartData(
  attendance: AttendanceRecord[],
  monthKey: string,
  todayIst: string
): MonthlyAttendanceChartSummary {
  const daysInMonth = getDaysInMonth(monthKey);
  const byWorkDate = new Map<string, AttendanceRecord>();

  for (const rec of attendance) {
    if (rec.workDate && rec.workDate.startsWith(`${monthKey}-`)) {
      byWorkDate.set(rec.workDate, rec);
    }
  }

  let daysPresent = 0;
  let halfDayCount = 0;
  let completePunches = 0;
  let inProgressDays = 0;
  let missingPunchOuts = 0;
  let fullShiftDays = 0;
  let totalMinutes = 0;

  const points: DailyAttendanceChartPoint[] = [];

  for (let day = 1; day <= daysInMonth; day++) {
    const dayStr = String(day).padStart(2, '0');
    const workDate = `${monthKey}-${dayStr}`;
    const rec = byWorkDate.get(workDate);

    if (!rec || !rec.punchInAt) {
      points.push({
        day,
        dayLabel: dayStr,
        workDate,
        hours: 0,
        minutes: 0,
        status: 'no_record',
        punchInLabel: '—',
        punchOutLabel: '—',
        durationLabel: '—',
      });
      continue;
    }

    daysPresent += 1;
    const attendanceType = resolveAttendanceDayType(rec);
    if (attendanceType === 'half_day') {
      halfDayCount += 1;
    }
    const punchInLabel = formatIstTime(rec.punchInAt);
    const punchOutLabel = formatIstTime(rec.punchOutAt);

    if (rec.punchOutAt) {
      const minutes = computeWorkedMinutes(rec.punchInAt, rec.punchOutAt);
      const hours = Math.round((minutes / 60) * 100) / 100;
      const isFullShift = minutes >= FULL_SHIFT_MINUTES;

      completePunches += 1;
      totalMinutes += minutes;
      if (isFullShift) fullShiftDays += 1;

      points.push({
        day,
        dayLabel: dayStr,
        workDate,
        hours,
        minutes,
        status: isFullShift ? 'full_shift' : 'partial_shift',
        attendanceType,
        punchInLabel,
        punchOutLabel,
        durationLabel: formatDurationMinutes(minutes),
      });
      continue;
    }

    if (isMissingPunchOut(rec, todayIst)) {
      missingPunchOuts += 1;
      points.push({
        day,
        dayLabel: dayStr,
        workDate,
        hours: 0,
        minutes: 0,
        status: 'missing_out',
        attendanceType,
        punchInLabel,
        punchOutLabel: 'Missing',
        durationLabel: 'Missing punch-out',
      });
      continue;
    }

    inProgressDays += 1;
    points.push({
      day,
      dayLabel: dayStr,
      workDate,
      hours: 0,
      minutes: 0,
      status: 'in_progress',
      attendanceType,
      punchInLabel,
      punchOutLabel: 'Active',
      durationLabel: 'In progress',
    });
  }

  const closedOrMissed = completePunches + missingPunchOuts;
  const punchConsistencyPct =
    closedOrMissed > 0
      ? Math.round((completePunches / closedOrMissed) * 100)
      : daysPresent > 0
      ? 100
      : 0;

  const avgDailyHours =
    completePunches > 0
      ? Math.round((totalMinutes / 60 / completePunches) * 10) / 10
      : 0;

  return {
    monthKey,
    daysInMonth,
    daysPresent,
    halfDayCount,
    completePunches,
    inProgressDays,
    missingPunchOuts,
    fullShiftDays,
    punchConsistencyPct,
    totalMinutes,
    totalHoursFormatted: formatDurationMinutes(totalMinutes),
    avgDailyHours,
    points,
  };
}
