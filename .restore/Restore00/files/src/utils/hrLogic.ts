import {
  AttendanceRecord,
  EmployeeRecord,
  LEAVE_TYPE_LIST,
  LeaveApplication,
  LeaveType,
  MonthlyAttendanceDailyEntry,
  MonthlyAttendanceReportRow,
} from '../types/index.ts';
import { cleanPhoneNumber, extractTenDigitPhone, isValidEmail } from './leadValidation.ts';

export const IST_TIMEZONE = 'Asia/Kolkata';

export function getIstDateKey(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const y = parts.find((p) => p.type === 'year')?.value || '2026';
  const m = parts.find((p) => p.type === 'month')?.value || '01';
  const d = parts.find((p) => p.type === 'day')?.value || '01';
  return `${y}-${m}-${d}`;
}

export function getIstMonthKey(date: Date = new Date()): string {
  return getIstDateKey(date).slice(0, 7);
}

export function formatIstTime(isoString?: string | null): string {
  if (!isoString) return '—';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_TIMEZONE,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  })
    .format(d)
    .toUpperCase();
}

export function formatIstDateLabel(dateKey: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return dateKey;
  const [y, m, d] = dateKey.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d, 6, 0, 0));
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'UTC',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(utc);
}

export function formatIstShortDate(dateKey: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return dateKey;
  const [y, m, d] = dateKey.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d, 6, 0, 0));
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(utc);
}

export function getIstWeekdayShort(dateKey: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return '';
  const [y, m, d] = dateKey.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d, 6, 0, 0));
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'UTC',
    weekday: 'short',
  }).format(utc);
}

export function formatIstLiveClock(date: Date = new Date()): {
  timeText: string;
  dateText: string;
} {
  const timeText = new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  })
    .format(date)
    .toUpperCase();

  const dateText = new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_TIMEZONE,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);

  return { timeText, dateText };
}

export function getGreetingForIst(date: Date = new Date()): string {
  const hourStr = new Intl.DateTimeFormat('en-GB', {
    timeZone: IST_TIMEZONE,
    hour: '2-digit',
    hour12: false,
  }).format(date);
  const hour = Number(hourStr);
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function getFirstName(fullName?: string | null): string {
  const trimmed = String(fullName || '').trim();
  if (!trimmed) return 'Team Member';
  return trimmed.split(/\s+/)[0] || trimmed;
}

export function getInitials(fullName?: string | null): string {
  const words = String(fullName || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'DX';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase();
}

const AVATAR_TONES = [
  'bg-blue-500/20 text-blue-300 border-blue-500/35',
  'bg-emerald-500/20 text-emerald-300 border-emerald-500/35',
  'bg-indigo-500/20 text-indigo-300 border-indigo-500/35',
  'bg-cyan-500/20 text-cyan-300 border-cyan-500/35',
  'bg-violet-500/20 text-violet-300 border-violet-500/35',
  'bg-amber-500/20 text-amber-300 border-amber-500/35',
];

export function getAvatarTone(seed?: string | null): string {
  const str = String(seed || 'dhanexa');
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  }
  return AVATAR_TONES[hash % AVATAR_TONES.length];
}

export function computeWorkedMinutes(
  punchInIso?: string | null,
  punchOutIso?: string | null,
  nowMs?: number
): number {
  if (!punchInIso) return 0;
  const start = Date.parse(punchInIso);
  if (Number.isNaN(start)) return 0;
  const end = punchOutIso ? Date.parse(punchOutIso) : nowMs ?? NaN;
  if (Number.isNaN(end) || end < start) return 0;
  return Math.floor((end - start) / 60000);
}

export function formatDurationMinutes(totalMinutes: number): string {
  const safe = Math.max(0, Math.floor(totalMinutes));
  const hrs = Math.floor(safe / 60);
  const mins = safe % 60;
  if (hrs === 0) return `${mins}m`;
  return `${hrs}h ${mins}m`;
}

export function formatRunningElapsed(punchInIso?: string | null, nowMs: number = Date.now()): string {
  if (!punchInIso) return '00:00:00';
  const start = Date.parse(punchInIso);
  if (Number.isNaN(start)) return '00:00:00';
  const diffSec = Math.max(0, Math.floor((nowMs - start) / 1000));
  const hrs = String(Math.floor(diffSec / 3600)).padStart(2, '0');
  const mins = String(Math.floor((diffSec % 3600) / 60)).padStart(2, '0');
  const secs = String(diffSec % 60).padStart(2, '0');
  return `${hrs}:${mins}:${secs}`;
}

export function isMissingPunchOut(record: AttendanceRecord, todayIstDate: string): boolean {
  return Boolean(record.punchInAt && !record.punchOutAt && record.workDate < todayIstDate);
}

export function extractIstTimeInputValue(isoString?: string | null): string {
  if (!isoString) return '';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: IST_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(d);
  const h = parts.find((p) => p.type === 'hour')?.value || '09';
  const m = parts.find((p) => p.type === 'minute')?.value || '30';
  return `${h}:${m}`;
}

export function buildIstDateFromDateAndTime(workDate: string, timeHHMM: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(workDate) || !/^\d{2}:\d{2}$/.test(timeHHMM)) {
    return null;
  }
  const iso = `${workDate}T${timeHHMM}:00+05:30`;
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function normalizeEmployeeId(raw: string): string {
  return String(raw || '').trim().toUpperCase();
}

/**
 * Compares Employee IDs in natural serial order so "0004", "0005", "0006", "0007", "0010"
 * and prefixed IDs like "DX-004", "DX-010" sort ascending by their serial number.
 */
export function compareEmployeeIdsSerial(a: string, b: string): number {
  const normA = normalizeEmployeeId(a);
  const normB = normalizeEmployeeId(b);
  if (normA === normB) return 0;

  const numOnlyA = /^\d+$/.test(normA) ? Number(normA) : null;
  const numOnlyB = /^\d+$/.test(normB) ? Number(normB) : null;
  if (numOnlyA !== null && numOnlyB !== null) {
    if (numOnlyA !== numOnlyB) return numOnlyA - numOnlyB;
    return normA.localeCompare(normB);
  }

  return normA.localeCompare(normB, undefined, { numeric: true, sensitivity: 'base' });
}

export function sortEmployeesSerially<T extends { employeeId: string; fullName?: string }>(
  items: T[]
): T[] {
  return [...items].sort((a, b) => {
    const idCmp = compareEmployeeIdsSerial(a.employeeId, b.employeeId);
    if (idCmp !== 0) return idCmp;
    return (a.fullName || '').localeCompare(b.fullName || '');
  });
}

export interface ParsedPasswordResetParams {
  oobCode: string | null;
  resetVerified: boolean;
  email: string;
}

export function parseEmployeeResetUrlParams(search: string): ParsedPasswordResetParams {
  const params = new URLSearchParams(search || '');
  const mode = (params.get('mode') || '').trim();
  const oobCode = mode === 'resetPassword' ? (params.get('oobCode') || '').trim() || null : null;
  const resetVerified = params.get('resetVerified') === '1';
  const email = (params.get('email') || '').trim().toLowerCase();
  return { oobCode, resetVerified, email };
}

export interface EmployeeFormInput {
  employeeId: string;
  fullName: string;
  email: string;
  phone: string;
  department: string;
  designation: string;
  joiningDate: string;
}

export function validateEmployeeForm(input: EmployeeFormInput): {
  isValid: boolean;
  errors: Record<string, string>;
  normalized?: {
    employeeId: string;
    fullName: string;
    email: string;
    phone: string;
    department: string;
    designation: string;
    joiningDate: string;
  };
} {
  const errors: Record<string, string> = {};
  const empId = normalizeEmployeeId(input.employeeId);
  const fullName = String(input.fullName || '').trim();
  const email = String(input.email || '').trim().toLowerCase();
  const phoneDigits = extractTenDigitPhone(input.phone || '');
  const department = String(input.department || '').trim();
  const designation = String(input.designation || '').trim();
  const joiningDate = String(input.joiningDate || '').trim();

  if (!empId || !/^[A-Za-z0-9_-]{2,40}$/.test(empId)) {
    errors.employeeId = 'Use 2 to 40 letters, numbers, hyphens, or underscores (e.g. DX-101).';
  }
  if (fullName.length < 2 || fullName.length > 160) {
    errors.fullName = 'Please enter the employee’s full name (at least 2 characters).';
  }
  if (!isValidEmail(email) || email.length > 200) {
    errors.email = 'Please enter a valid work email address.';
  }
  if (!phoneDigits) {
    errors.phone = 'Please enter a valid 10-digit mobile number.';
  }
  if (department.length < 2 || department.length > 100) {
    errors.department = 'Please enter a department name.';
  }
  if (designation.length < 2 || designation.length > 120) {
    errors.designation = 'Please enter a role or designation.';
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(joiningDate)) {
    errors.joiningDate = 'Please select a valid joining date.';
  }

  if (Object.keys(errors).length > 0) {
    return { isValid: false, errors };
  }

  return {
    isValid: true,
    errors: {},
    normalized: {
      employeeId: empId,
      fullName,
      email,
      phone: cleanPhoneNumber(phoneDigits!),
      department,
      designation,
      joiningDate,
    },
  };
}

export function calculateInclusiveLeaveDays(startDate: string, endDate: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
    return 0;
  }
  const [sy, sm, sd] = startDate.split('-').map(Number);
  const [ey, em, ed] = endDate.split('-').map(Number);
  const startUtc = Date.UTC(sy, sm - 1, sd);
  const endUtc = Date.UTC(ey, em - 1, ed);
  if (endUtc < startUtc) return 0;
  return Math.floor((endUtc - startUtc) / 86400000) + 1;
}

export interface LeaveFormInput {
  leaveType: LeaveType;
  startDate: string;
  endDate: string;
  reason: string;
}

export function validateLeaveForm(input: LeaveFormInput): {
  isValid: boolean;
  days: number;
  errors: Record<string, string>;
} {
  const errors: Record<string, string> = {};
  if (!LEAVE_TYPE_LIST.includes(input.leaveType)) {
    errors.leaveType = 'Please choose a leave type.';
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.startDate)) {
    errors.startDate = 'Please choose a start date.';
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.endDate)) {
    errors.endDate = 'Please choose an end date.';
  }
  const days = calculateInclusiveLeaveDays(input.startDate, input.endDate);
  if (!errors.startDate && !errors.endDate && days <= 0) {
    errors.endDate = 'End date must be on or after the start date.';
  }
  const reason = String(input.reason || '').trim();
  if (reason.length < 5) {
    errors.reason = 'Please write a short reason (at least 5 characters).';
  } else if (reason.length > 500) {
    errors.reason = 'Please keep your reason under 500 characters.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    days,
    errors,
  };
}

export function isDateWithinRange(dateKey: string, startDate: string, endDate: string): boolean {
  return Boolean(dateKey && startDate && endDate && dateKey >= startDate && dateKey <= endDate);
}

export function countApprovedLeaveDaysInMonth(
  leaves: LeaveApplication[],
  employeeUid: string,
  monthKey: string
): number {
  if (!/^\d{4}-\d{2}$/.test(monthKey)) return 0;
  const [y, m] = monthKey.split('-').map(Number);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const monthStart = `${monthKey}-01`;
  const monthEnd = `${monthKey}-${String(lastDay).padStart(2, '0')}`;

  const coveredDates = new Set<string>();
  for (const leave of leaves) {
    if (leave.employeeUid !== employeeUid || leave.status !== 'approved') continue;
    if (leave.endDate < monthStart || leave.startDate > monthEnd) continue;
    const clampedStart = leave.startDate < monthStart ? monthStart : leave.startDate;
    const clampedEnd = leave.endDate > monthEnd ? monthEnd : leave.endDate;
    const [sy, sm, sd] = clampedStart.split('-').map(Number);
    const [ey, em, ed] = clampedEnd.split('-').map(Number);
    let cursor = Date.UTC(sy, sm - 1, sd);
    const endMs = Date.UTC(ey, em - 1, ed);
    while (cursor <= endMs) {
      const dt = new Date(cursor);
      const key = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(
        dt.getUTCDate()
      ).padStart(2, '0')}`;
      coveredDates.add(key);
      cursor += 86400000;
    }
  }
  return coveredDates.size;
}

function getApprovedLeaveDatesMapInMonth(
  leaves: LeaveApplication[],
  employeeUid: string,
  monthKey: string
): Map<string, string> {
  const result = new Map<string, string>();
  if (!/^\d{4}-\d{2}$/.test(monthKey)) return result;
  const [y, m] = monthKey.split('-').map(Number);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const monthStart = `${monthKey}-01`;
  const monthEnd = `${monthKey}-${String(lastDay).padStart(2, '0')}`;

  for (const leave of leaves) {
    if (leave.employeeUid !== employeeUid || leave.status !== 'approved') continue;
    if (leave.endDate < monthStart || leave.startDate > monthEnd) continue;
    const clampedStart = leave.startDate < monthStart ? monthStart : leave.startDate;
    const clampedEnd = leave.endDate > monthEnd ? monthEnd : leave.endDate;
    const [sy, sm, sd] = clampedStart.split('-').map(Number);
    const [ey, em, ed] = clampedEnd.split('-').map(Number);
    let cursor = Date.UTC(sy, sm - 1, sd);
    const endMs = Date.UTC(ey, em - 1, ed);
    while (cursor <= endMs) {
      const dt = new Date(cursor);
      const key = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(
        dt.getUTCDate()
      ).padStart(2, '0')}`;
      if (!result.has(key)) {
        result.set(key, `${leave.leaveType} Leave`);
      }
      cursor += 86400000;
    }
  }
  return result;
}

export function buildMonthlyAttendanceReport(
  employees: EmployeeRecord[],
  attendance: AttendanceRecord[],
  leaves: LeaveApplication[],
  monthKey: string,
  todayIstDate: string = getIstDateKey()
): MonthlyAttendanceReportRow[] {
  const monthAttendance = attendance.filter((rec) => rec.workDate.startsWith(`${monthKey}-`));
  const byEmployee = new Map<
    string,
    { days: Set<string>; totalMinutes: number; recordsByDate: Map<string, AttendanceRecord> }
  >();

  for (const rec of monthAttendance) {
    const entry = byEmployee.get(rec.employeeUid) || {
      days: new Set<string>(),
      totalMinutes: 0,
      recordsByDate: new Map<string, AttendanceRecord>(),
    };
    if (rec.punchInAt) {
      entry.days.add(rec.workDate);
    }
    if (rec.punchInAt && rec.punchOutAt) {
      entry.totalMinutes += computeWorkedMinutes(rec.punchInAt, rec.punchOutAt);
    }
    if (rec.workDate) {
      entry.recordsByDate.set(rec.workDate, rec);
    }
    byEmployee.set(rec.employeeUid, entry);
  }

  return sortEmployeesSerially(employees).map((emp) => {
    const stat = byEmployee.get(emp.uid);
    const totalMinutes = stat?.totalMinutes || 0;
    const leaveDatesMap = getApprovedLeaveDatesMapInMonth(leaves, emp.uid, monthKey);

    const dailyMap = new Map<string, MonthlyAttendanceDailyEntry>();

    if (stat) {
      for (const [workDate, rec] of stat.recordsByDate.entries()) {
        if (!rec.punchInAt) continue;
        const missingOut = isMissingPunchOut(rec, todayIstDate);
        const isWorking = Boolean(rec.punchInAt && !rec.punchOutAt && workDate === todayIstDate);
        const workedMinutes =
          rec.punchInAt && rec.punchOutAt ? computeWorkedMinutes(rec.punchInAt, rec.punchOutAt) : 0;
        const workedHoursFormatted =
          rec.punchInAt && rec.punchOutAt
            ? formatDurationMinutes(workedMinutes)
            : isWorking
            ? 'Working'
            : '—';
        const status: MonthlyAttendanceDailyEntry['status'] = missingOut
          ? 'Missing Punch-Out'
          : isWorking
          ? 'Working'
          : 'Present';

        dailyMap.set(workDate, {
          workDate,
          dateFormatted: formatIstShortDate(workDate),
          weekday: getIstWeekdayShort(workDate),
          punchInAt: rec.punchInAt,
          punchOutAt: rec.punchOutAt,
          punchInTime: formatIstTime(rec.punchInAt),
          punchOutTime: formatIstTime(rec.punchOutAt),
          workedMinutes,
          workedHoursFormatted,
          status,
          note: rec.editNote || (rec.editedByUid ? 'Edited by HR' : ''),
        });
      }
    }

    for (const [leaveDate, leaveLabel] of leaveDatesMap.entries()) {
      if (!dailyMap.has(leaveDate)) {
        dailyMap.set(leaveDate, {
          workDate: leaveDate,
          dateFormatted: formatIstShortDate(leaveDate),
          weekday: getIstWeekdayShort(leaveDate),
          punchInAt: null,
          punchOutAt: null,
          punchInTime: '—',
          punchOutTime: '—',
          workedMinutes: 0,
          workedHoursFormatted: '—',
          status: 'Approved Leave',
          note: leaveLabel,
        });
      }
    }

    const dailyLogs = Array.from(dailyMap.values()).sort((a, b) =>
      a.workDate.localeCompare(b.workDate)
    );

    return {
      employeeUid: emp.uid,
      employeeId: emp.employeeId,
      fullName: emp.fullName,
      department: emp.department,
      daysPresent: stat?.days.size || 0,
      totalMinutes,
      totalHoursFormatted: formatDurationMinutes(totalMinutes),
      approvedLeaveDays: leaveDatesMap.size,
      dailyLogs,
    };
  });
}

/**
 * Escapes CSV cells and neutralizes spreadsheet formula injection for values starting with
 * =, +, -, @ (even when preceded by whitespace or control characters).
 */
export function escapeFormulaSafeCsvCell(value: string | number | null | undefined): string {
  const raw = String(value ?? '').replace(/\r?\n/g, ' ');
  const trimmedLeading = raw.replace(/^[\t\r\n ]+/, '');
  const safe = /^[=+\-@]/.test(trimmedLeading) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

function buildDailyAttendanceCsvLines(
  rows: MonthlyAttendanceReportRow[],
  monthKey: string
): string[] {
  const detailHeaders = [
    'Month',
    'Employee ID',
    'Employee Name',
    'Department',
    'Date',
    'Day',
    'Punch In (IST)',
    'Punch Out (IST)',
    'Worked Hours',
    'Status',
    'Note',
  ]
    .map((h) => escapeFormulaSafeCsvCell(h))
    .join(',');

  const detailBody: string[] = [];
  for (const row of rows) {
    if (row.dailyLogs && row.dailyLogs.length > 0) {
      for (const entry of row.dailyLogs) {
        detailBody.push(
          [
            escapeFormulaSafeCsvCell(monthKey),
            escapeFormulaSafeCsvCell(row.employeeId),
            escapeFormulaSafeCsvCell(row.fullName),
            escapeFormulaSafeCsvCell(row.department),
            escapeFormulaSafeCsvCell(entry.dateFormatted),
            escapeFormulaSafeCsvCell(entry.weekday),
            escapeFormulaSafeCsvCell(entry.punchInTime),
            escapeFormulaSafeCsvCell(entry.punchOutTime),
            escapeFormulaSafeCsvCell(entry.workedHoursFormatted),
            escapeFormulaSafeCsvCell(entry.status),
            escapeFormulaSafeCsvCell(entry.note),
          ].join(',')
        );
      }
    } else {
      detailBody.push(
        [
          escapeFormulaSafeCsvCell(monthKey),
          escapeFormulaSafeCsvCell(row.employeeId),
          escapeFormulaSafeCsvCell(row.fullName),
          escapeFormulaSafeCsvCell(row.department),
          escapeFormulaSafeCsvCell('—'),
          escapeFormulaSafeCsvCell('—'),
          escapeFormulaSafeCsvCell('—'),
          escapeFormulaSafeCsvCell('—'),
          escapeFormulaSafeCsvCell('0m'),
          escapeFormulaSafeCsvCell('No Attendance Recorded'),
          escapeFormulaSafeCsvCell(''),
        ].join(',')
      );
    }
  }

  return [detailHeaders, ...detailBody];
}

export function formatMonthlyAttendanceCsv(
  rows: MonthlyAttendanceReportRow[],
  monthKey: string
): string {
  const summaryTitle = [escapeFormulaSafeCsvCell(`Monthly Attendance Summary (${monthKey})`)].join(
    ','
  );
  const summaryHeaders = [
    'Month',
    'Employee ID',
    'Employee Name',
    'Department',
    'Days Present',
    'Total Hours',
    'Approved Leave Days',
  ]
    .map((h) => escapeFormulaSafeCsvCell(h))
    .join(',');

  const summaryBody = rows.map((row) =>
    [
      escapeFormulaSafeCsvCell(monthKey),
      escapeFormulaSafeCsvCell(row.employeeId),
      escapeFormulaSafeCsvCell(row.fullName),
      escapeFormulaSafeCsvCell(row.department),
      escapeFormulaSafeCsvCell(row.daysPresent),
      escapeFormulaSafeCsvCell(row.totalHoursFormatted),
      escapeFormulaSafeCsvCell(row.approvedLeaveDays),
    ].join(',')
  );

  const detailTitle = [
    escapeFormulaSafeCsvCell(`Daily Attendance Breakdown - Date & Time IST (${monthKey})`),
  ].join(',');
  const detailLines = buildDailyAttendanceCsvLines(rows, monthKey);

  return (
    '\uFEFF' +
    [
      summaryTitle,
      summaryHeaders,
      ...summaryBody,
      '',
      detailTitle,
      ...detailLines,
    ].join('\n')
  );
}

export function formatEmployeeMonthlyAttendanceCsv(
  row: MonthlyAttendanceReportRow,
  monthKey: string
): string {
  return formatMonthlyAttendanceCsv([row], monthKey);
}

export interface HrOverviewSummary {
  totalActiveEmployees: number;
  presentTodayCount: number;
  onApprovedLeaveTodayCount: number;
  pendingLeavesCount: number;
  punchedInToday: Array<{
    employee: EmployeeRecord;
    record: AttendanceRecord;
  }>;
  notYetInToday: Array<{
    employee: EmployeeRecord;
    onApprovedLeave: boolean;
  }>;
}

export function computeHrOverviewSummary(
  employees: EmployeeRecord[],
  attendance: AttendanceRecord[],
  leaves: LeaveApplication[],
  todayDateKey: string
): HrOverviewSummary {
  const activeEmployees = sortEmployeesSerially(employees.filter((e) => e.active));

  const todayMap = new Map<string, AttendanceRecord>();
  for (const rec of attendance) {
    if (rec.workDate === todayDateKey && rec.punchInAt) {
      todayMap.set(rec.employeeUid, rec);
    }
  }

  const onLeaveSet = new Set<string>();
  let pendingLeavesCount = 0;
  for (const leave of leaves) {
    if (leave.status === 'pending') {
      pendingLeavesCount += 1;
    }
    if (
      leave.status === 'approved' &&
      isDateWithinRange(todayDateKey, leave.startDate, leave.endDate)
    ) {
      onLeaveSet.add(leave.employeeUid);
    }
  }

  const punchedInToday: Array<{ employee: EmployeeRecord; record: AttendanceRecord }> = [];
  const notYetInToday: Array<{ employee: EmployeeRecord; onApprovedLeave: boolean }> = [];

  for (const emp of activeEmployees) {
    const rec = todayMap.get(emp.uid);
    if (rec) {
      punchedInToday.push({ employee: emp, record: rec });
    } else {
      notYetInToday.push({ employee: emp, onApprovedLeave: onLeaveSet.has(emp.uid) });
    }
  }

  punchedInToday.sort((a, b) =>
    (a.record.punchInAt || '').localeCompare(b.record.punchInAt || '')
  );

  return {
    totalActiveEmployees: activeEmployees.length,
    presentTodayCount: punchedInToday.length,
    onApprovedLeaveTodayCount: activeEmployees.filter((e) => onLeaveSet.has(e.uid)).length,
    pendingLeavesCount,
    punchedInToday,
    notYetInToday,
  };
}

export interface MonthCalendarDayCell {
  dateKey: string;
  dayNumber: number;
  weekdayShort: string;
  isPresent: boolean;
  isWorking: boolean;
  isToday: boolean;
  isFuture: boolean;
}

export function buildMonthCalendarStrip(
  monthKey: string,
  attendance: AttendanceRecord[],
  todayIstDate: string
): MonthCalendarDayCell[] {
  if (!/^\d{4}-\d{2}$/.test(monthKey)) return [];
  const [y, m] = monthKey.split('-').map(Number);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();

  const byDate = new Map<string, AttendanceRecord>();
  for (const rec of attendance) {
    if (rec.workDate.startsWith(`${monthKey}-`)) {
      byDate.set(rec.workDate, rec);
    }
  }

  const weekdayLabels = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
  const cells: MonthCalendarDayCell[] = [];
  for (let day = 1; day <= daysInMonth; day++) {
    const dateKey = `${monthKey}-${String(day).padStart(2, '0')}`;
    const weekdayIdx = new Date(Date.UTC(y, m - 1, day)).getUTCDay();
    const rec = byDate.get(dateKey);
    const isWorking = Boolean(rec && rec.punchInAt && !rec.punchOutAt && dateKey === todayIstDate);
    const isPresent = Boolean(rec && rec.punchInAt);
    cells.push({
      dateKey,
      dayNumber: day,
      weekdayShort: weekdayLabels[weekdayIdx],
      isPresent,
      isWorking,
      isToday: dateKey === todayIstDate,
      isFuture: dateKey > todayIstDate,
    });
  }
  return cells;
}

interface LegacyTestLeaveSignature {
  employeeId: string;
  startDate: string;
  reasonSnippet: string;
}

const LEGACY_TEST_LEAVE_SIGNATURES: readonly LegacyTestLeaveSignature[] = [
  { employeeId: '0007', startDate: '2026-11-24', reasonSnippet: 'mood nehi hey' },
  { employeeId: '0007', startDate: '2026-11-20', reasonSnippet: 'pls0 approve it sirrr' },
  { employeeId: '0004', startDate: '2026-11-26', reasonSnippet: 'bkl mere ko chuti de' },
  { employeeId: '0006', startDate: '2026-11-26', reasonSnippet: 'sir i love u s(emester exam)' },
];

/**
 * Identifies the 4 specific demo/test leave applications requested for removal
 * while strictly preserving 0005 (Anil Kumar Nayak) and all real employee leaves.
 */
export function isDemoTestLeaveApplication(
  leave: Pick<LeaveApplication, 'employeeId' | 'startDate' | 'reason'>
): boolean {
  const empId = normalizeEmployeeId(leave.employeeId || '');
  // Explicitly protect 0005 (Anil Kumar Nayak) real leave request.
  if (empId === '0005') return false;

  const startDate = (leave.startDate || '').trim();
  const reasonLower = (leave.reason || '').trim().toLowerCase();

  return LEGACY_TEST_LEAVE_SIGNATURES.some(
    (sig) =>
      empId === sig.employeeId &&
      startDate === sig.startDate &&
      reasonLower.includes(sig.reasonSnippet)
  );
}

export function filterVisibleLeaveApplications(leaves: LeaveApplication[]): LeaveApplication[] {
  return leaves.filter((leave) => !isDemoTestLeaveApplication(leave));
}

