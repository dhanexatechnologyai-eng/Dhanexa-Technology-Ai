import {
  AdminRole,
  AttendanceCorrectionRequest,
  AttendanceDayType,
  AttendanceRecord,
  DailyWorkReport,
  EmployeeArchiveRecord,
  EmployeeDocumentRecord,
  EmployeeRecord,
  LEAVE_TYPE_LIST,
  LeaveApplication,
  LeaveQuotaGrant,
  LeaveType,
  MonthlyAttendanceDailyEntry,
  MonthlyAttendanceReportRow,
  PayslipRecord,
  ProfileUpdateRequest,
  ResignationRequest,
} from '../types/index.ts';
import { cleanPhoneNumber, extractTenDigitPhone, isValidEmail } from './leadValidation.ts';
import { sanitizeCsvCell } from './securityUtils.ts';

export const IST_TIMEZONE = 'Asia/Kolkata';
export const HALF_DAY_CUTOFF_IST_HOUR = 12;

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

export function getIstHourAndMinute(
  dateOrIso: Date | string | null | undefined = new Date()
): { hour: number; minute: number } | null {
  if (!dateOrIso) return null;
  const d = dateOrIso instanceof Date ? dateOrIso : new Date(dateOrIso);
  if (Number.isNaN(d.getTime())) return null;
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: IST_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(d);
  const rawHour = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
  const rawMinute = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
  return {
    hour: rawHour === 24 ? 0 : rawHour,
    minute: rawMinute,
  };
}

/**
 * Employees who punch in at or after 12:00 PM IST (12:00:00 onwards) are counted as Half Day.
 * Punch-ins at 11:59:59 AM IST or earlier are Full Day.
 */
export function isHalfDayIstTime(
  dateOrIso: Date | string | null | undefined = new Date()
): boolean {
  const hm = getIstHourAndMinute(dateOrIso);
  if (!hm) return false;
  return hm.hour >= HALF_DAY_CUTOFF_IST_HOUR;
}

export function resolveAttendanceDayType(
  record: Pick<AttendanceRecord, 'attendanceType' | 'dayValue' | 'punchInAt'>
): AttendanceDayType {
  if (record.attendanceType === 'half_day' || record.attendanceType === 'full_day') {
    return record.attendanceType;
  }
  if (record.dayValue === 0.5) {
    return 'half_day';
  }
  if (record.punchInAt) {
    return isHalfDayIstTime(record.punchInAt) ? 'half_day' : 'full_day';
  }
  return 'full_day';
}

export function getAttendanceDayValue(
  record: Pick<AttendanceRecord, 'attendanceType' | 'dayValue' | 'punchInAt'>
): number {
  if (!record.punchInAt) return 0;
  if (typeof record.dayValue === 'number' && (record.dayValue === 0.5 || record.dayValue === 1)) {
    return record.dayValue;
  }
  return resolveAttendanceDayType(record) === 'half_day' ? 0.5 : 1;
}

export function formatAttendanceDayCount(days: number): string {
  const rounded = Math.round((Number(days) || 0) * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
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
    {
      dayWeights: Map<string, number>;
      fullDaysCount: number;
      halfDaysCount: number;
      totalMinutes: number;
      recordsByDate: Map<string, AttendanceRecord>;
    }
  >();

  for (const rec of monthAttendance) {
    const entry = byEmployee.get(rec.employeeUid) || {
      dayWeights: new Map<string, number>(),
      fullDaysCount: 0,
      halfDaysCount: 0,
      totalMinutes: 0,
      recordsByDate: new Map<string, AttendanceRecord>(),
    };
    if (rec.punchInAt && rec.workDate) {
      const weight = getAttendanceDayValue(rec);
      entry.dayWeights.set(rec.workDate, weight);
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
    let daysPresentSum = 0;
    let fullDaysCount = 0;
    let halfDaysCount = 0;

    if (stat) {
      for (const [workDate, rec] of stat.recordsByDate.entries()) {
        if (!rec.punchInAt) continue;
        const dayType = resolveAttendanceDayType(rec);
        const dayValue = getAttendanceDayValue(rec);
        daysPresentSum += dayValue;
        if (dayType === 'half_day') {
          halfDaysCount += 1;
        } else {
          fullDaysCount += 1;
        }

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
          : dayType === 'half_day'
          ? 'Half Day'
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
          attendanceType: dayType,
          dayValue,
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
      daysPresent: Math.round(daysPresentSum * 10) / 10,
      fullDaysCount,
      halfDaysCount,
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
  return sanitizeCsvCell(value);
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
        const csvStatus =
          entry.attendanceType === 'half_day' && entry.status !== 'Half Day'
            ? `${entry.status} (Half Day)`
            : entry.status;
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
            escapeFormulaSafeCsvCell(csvStatus),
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
  fullDayTodayCount: number;
  halfDayTodayCount: number;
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

  const halfDayTodayCount = punchedInToday.filter(
    ({ record }) => resolveAttendanceDayType(record) === 'half_day'
  ).length;

  return {
    totalActiveEmployees: activeEmployees.length,
    presentTodayCount: punchedInToday.length,
    fullDayTodayCount: punchedInToday.length - halfDayTodayCount,
    halfDayTodayCount,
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
  isHalfDay: boolean;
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
    const isHalfDay = Boolean(rec && rec.punchInAt && resolveAttendanceDayType(rec) === 'half_day');
    cells.push({
      dateKey,
      dayNumber: day,
      weekdayShort: weekdayLabels[weekdayIdx],
      isPresent,
      isHalfDay,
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

export interface PermanentDeleteEmployeeCheck {
  allowed: boolean;
  reason?: string;
}

export function canPermanentlyDeleteEmployee(
  employee: Pick<EmployeeRecord, 'uid' | 'employeeId' | 'email' | 'active'>,
  actorUid: string,
  activeAdminUids: ReadonlySet<string> | ReadonlyArray<string> = [],
  isProtectedFounder = false
): PermanentDeleteEmployeeCheck {
  if (!employee?.uid) {
    return { allowed: false, reason: 'Employee record is missing.' };
  }
  if (employee.active) {
    return {
      allowed: false,
      reason: 'Deactivate this employee first before permanently deleting.',
    };
  }
  if (employee.uid === actorUid) {
    return {
      allowed: false,
      reason: 'You cannot permanently delete your own account.',
    };
  }
  if (isProtectedFounder) {
    return {
      allowed: false,
      reason: 'The Founder & CEO executive profile is protected and cannot be deleted.',
    };
  }
  const adminUidSet =
    activeAdminUids instanceof Set ? activeAdminUids : new Set(activeAdminUids);
  if (adminUidSet.has(employee.uid)) {
    return {
      allowed: false,
      reason: 'Revoke this user’s Admin Portal role first before permanently deleting.',
    };
  }
  return { allowed: true };
}

export const EMPLOYEE_ARCHIVE_MAX_BYTES = 750_000;
export const EMPLOYEE_ARCHIVE_CAPS = {
  attendanceRecords: 2000,
  leaveRecords: 500,
  leaveGrantRecords: 500,
  payslipRecords: 500,
  resignationRecords: 50,
  documentMetadata: 500,
  correctionRecords: 500,
  profileUpdateRecords: 500,
  dailyReportRecords: 1000,
} as const;

export function buildEmployeeArchiveId(employeeId: string, nowMs: number = Date.now()): string {
  const safeEmpId =
    normalizeEmployeeId(employeeId)
      .replace(/[^A-Za-z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40) || 'EMP';
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `ARC-${safeEmpId}-${Math.floor(nowMs)}-${rand}`.slice(0, 128);
}

function cleanArchiveText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

export interface BuildEmployeeArchiveParams {
  archiveId: string;
  employee: EmployeeRecord;
  actor: { uid: string; email: string; role: AdminRole };
  leftAtIso: string;
  attendance?: AttendanceRecord[];
  leaves?: LeaveApplication[];
  leaveGrants?: LeaveQuotaGrant[];
  payslips?: PayslipRecord[];
  resignations?: Array<ResignationRequest & { internalNotes?: string }>;
  documents?: EmployeeDocumentRecord[];
  corrections?: AttendanceCorrectionRequest[];
  profileUpdates?: ProfileUpdateRequest[];
  dailyReports?: DailyWorkReport[];
}

export function buildEmployeeArchivePayload(
  params: BuildEmployeeArchiveParams
): EmployeeArchiveRecord {
  const {
    archiveId,
    employee,
    actor,
    leftAtIso,
    attendance = [],
    leaves = [],
    leaveGrants = [],
    payslips = [],
    resignations = [],
    documents = [],
    corrections = [],
    profileUpdates = [],
    dailyReports = [],
  } = params;

  const sortedAttendance = [...attendance].sort((a, b) =>
    (b.workDate || '').localeCompare(a.workDate || '')
  );
  const sortedLeaves = [...leaves].sort((a, b) =>
    (b.createdAt || '').localeCompare(a.createdAt || '')
  );
  const sortedGrants = [...leaveGrants].sort((a, b) =>
    (b.grantedAt || '').localeCompare(a.grantedAt || '')
  );
  const sortedPayslips = [...payslips].sort((a, b) =>
    (b.monthKey || '').localeCompare(a.monthKey || '')
  );
  const sortedResignations = [...resignations].sort((a, b) =>
    (b.createdAt || '').localeCompare(a.createdAt || '')
  );
  const sortedDocuments = [...documents].sort((a, b) =>
    (b.uploadedAt || b.createdAt || '').localeCompare(a.uploadedAt || a.createdAt || '')
  );
  const sortedCorrections = [...corrections].sort((a, b) =>
    (b.createdAt || '').localeCompare(a.createdAt || '')
  );
  const sortedProfileUpdates = [...profileUpdates].sort((a, b) =>
    (b.createdAt || '').localeCompare(a.createdAt || '')
  );
  const sortedReports = [...dailyReports].sort((a, b) =>
    (b.reportDate || '').localeCompare(a.reportDate || '')
  );

  let fullDaysCount = 0;
  let halfDaysCount = 0;
  let totalWorkedMinutes = 0;
  for (const rec of sortedAttendance) {
    if (rec.punchInAt) {
      if (resolveAttendanceDayType(rec) === 'half_day') {
        halfDaysCount += 1;
      } else {
        fullDaysCount += 1;
      }
      if (rec.punchOutAt) {
        totalWorkedMinutes += computeWorkedMinutes(rec.punchInAt, rec.punchOutAt);
      }
    }
  }

  let approvedLeaveDays = 0;
  for (const lv of sortedLeaves) {
    if (lv.status === 'approved') {
      const daysVal = Number(lv.days);
      if (Number.isFinite(daysVal) && daysVal > 0) {
        approvedLeaveDays += daysVal;
      }
    }
  }
  totalWorkedMinutes = Math.max(0, Math.floor(totalWorkedMinutes));

  const latestResignation = sortedResignations[0];

  let attendanceRecords = sortedAttendance
    .slice(0, EMPLOYEE_ARCHIVE_CAPS.attendanceRecords)
    .map((rec) => ({
      id: cleanArchiveText(rec.id, 128),
      workDate: cleanArchiveText(rec.workDate, 20),
      punchInAt: rec.punchInAt ? cleanArchiveText(rec.punchInAt, 40) : null,
      punchOutAt: rec.punchOutAt ? cleanArchiveText(rec.punchOutAt, 40) : null,
      attendanceType: resolveAttendanceDayType(rec),
      dayValue: getAttendanceDayValue(rec),
      editNote: cleanArchiveText(rec.editNote, 300),
    }));

  const leaveRecords = sortedLeaves.slice(0, EMPLOYEE_ARCHIVE_CAPS.leaveRecords).map((lv) => ({
    id: cleanArchiveText(lv.id, 128),
    leaveType: cleanArchiveText(lv.leaveType, 30),
    startDate: cleanArchiveText(lv.startDate, 20),
    endDate: cleanArchiveText(lv.endDate, 20),
    days: Number(lv.days) || 0,
    reason: cleanArchiveText(lv.reason, 500),
    status: cleanArchiveText(lv.status, 30),
    createdAt: cleanArchiveText(lv.createdAt, 40),
    reviewedByUid: cleanArchiveText(lv.reviewedByUid, 128),
    reviewedAt: cleanArchiveText(lv.reviewedAt, 40),
    reviewNote: cleanArchiveText(lv.reviewNote, 500),
  }));

  const leaveGrantRecords = sortedGrants
    .slice(0, EMPLOYEE_ARCHIVE_CAPS.leaveGrantRecords)
    .map((g) => ({
      id: cleanArchiveText(g.id, 128),
      daysDelta: Number(g.daysDelta) || 0,
      resultingEarnedLeave: Number(g.resultingEarnedLeave) || 0,
      category: cleanArchiveText(g.category, 60),
      reason: cleanArchiveText(g.reason, 300),
      year: Number(g.year) || 0,
      grantedAt: cleanArchiveText(g.grantedAt, 40),
      grantedByUid: cleanArchiveText(g.grantedByUid, 128),
      grantedByName: cleanArchiveText(g.grantedByName, 160),
    }));

  const payslipRecords = sortedPayslips
    .slice(0, EMPLOYEE_ARCHIVE_CAPS.payslipRecords)
    .map((p) => ({
      id: cleanArchiveText(p.id, 128),
      monthKey: cleanArchiveText(p.monthKey, 12),
      basicPay: Number(p.basicPay) || 0,
      hra: Number(p.hra) || 0,
      allowances: Number(p.allowances) || 0,
      bonus: Number(p.bonus) || 0,
      pfDeduction: Number(p.pfDeduction) || 0,
      taxDeduction: Number(p.taxDeduction) || 0,
      otherDeductions: Number(p.otherDeductions) || 0,
      grossPay: Number(p.grossPay) || 0,
      totalDeductions: Number(p.totalDeductions) || 0,
      netPay: Number(p.netPay) || 0,
      paymentDate: cleanArchiveText(p.paymentDate, 20),
      paymentMode: cleanArchiveText(p.paymentMode, 80),
      notes: cleanArchiveText(p.notes, 400),
      createdAt: cleanArchiveText(p.createdAt, 40),
    }));

  const resignationRecords = sortedResignations
    .slice(0, EMPLOYEE_ARCHIVE_CAPS.resignationRecords)
    .map((r) => ({
      id: cleanArchiveText(r.id, 128),
      reasonCategory: cleanArchiveText(r.reasonCategory, 60),
      submittedDate: cleanArchiveText(r.submittedDate, 20),
      proposedLastWorkingDay: cleanArchiveText(r.proposedLastWorkingDay, 20),
      approvedLastWorkingDay: cleanArchiveText(r.approvedLastWorkingDay, 20),
      noticePeriodDays: Number(r.noticePeriodDays) || 0,
      reason: cleanArchiveText(r.reason, 1000),
      status: cleanArchiveText(r.status, 40),
      rejectionReason: cleanArchiveText(r.rejectionReason, 600),
      withdrawnBy: cleanArchiveText(r.withdrawnBy, 30),
      withdrawnNote: cleanArchiveText(r.withdrawnNote, 600),
      exitChecklist: {
        laptopReturned: Boolean(r.exitChecklist?.laptopReturned),
        idCardReturned: Boolean(r.exitChecklist?.idCardReturned),
        accessRevoked: Boolean(r.exitChecklist?.accessRevoked),
        handoverDone: Boolean(r.exitChecklist?.handoverDone),
        noDuesCleared: Boolean(r.exitChecklist?.noDuesCleared),
      },
      hrRemarks: cleanArchiveText(r.hrRemarks, 600),
      exitFeedback: cleanArchiveText(r.exitFeedback, 600),
      internalNotes: cleanArchiveText(r.internalNotes, 2000),
      relievingLetterName: cleanArchiveText(r.relievingLetterName, 240),
      experienceLetterName: cleanArchiveText(r.experienceLetterName, 240),
      createdAt: cleanArchiveText(r.createdAt, 40),
      updatedAt: cleanArchiveText(r.updatedAt, 40),
    }));

  const documentMetadata = sortedDocuments
    .slice(0, EMPLOYEE_ARCHIVE_CAPS.documentMetadata)
    .map((docItem) => ({
      id: cleanArchiveText(docItem.id, 128),
      category: cleanArchiveText(docItem.category, 60),
      title: cleanArchiveText(docItem.title, 180),
      fileName: cleanArchiveText(docItem.fileName, 240),
      fileMimeType: cleanArchiveText(docItem.fileMimeType, 80),
      fileSize: Number(docItem.fileSize) || 0,
      fileUrl: cleanArchiveText(docItem.fileUrl, 1000),
      notes: cleanArchiveText(docItem.notes, 400),
      uploadedAt: cleanArchiveText(docItem.uploadedAt, 40),
      uploadedByUid: cleanArchiveText(docItem.uploadedByUid, 128),
    }));

  const correctionRecords = sortedCorrections
    .slice(0, EMPLOYEE_ARCHIVE_CAPS.correctionRecords)
    .map((c) => ({
      id: cleanArchiveText(c.id, 128),
      workDate: cleanArchiveText(c.workDate, 20),
      requestedPunchIn: cleanArchiveText(c.requestedPunchIn, 12),
      requestedPunchOut: cleanArchiveText(c.requestedPunchOut, 12),
      reason: cleanArchiveText(c.reason, 400),
      status: cleanArchiveText(c.status, 30),
      createdAt: cleanArchiveText(c.createdAt, 40),
      reviewedAt: cleanArchiveText(c.reviewedAt, 40),
      reviewNote: cleanArchiveText(c.reviewNote, 400),
    }));

  const profileUpdateRecords = sortedProfileUpdates
    .slice(0, EMPLOYEE_ARCHIVE_CAPS.profileUpdateRecords)
    .map((p) => ({
      id: cleanArchiveText(p.id, 128),
      phone: cleanArchiveText(p.phone, 20),
      address: cleanArchiveText(p.address, 400),
      emergencyContactName: cleanArchiveText(p.emergencyContactName, 120),
      emergencyContactPhone: cleanArchiveText(p.emergencyContactPhone, 20),
      bankAccountHolder: cleanArchiveText(p.bankAccountHolder, 160),
      bankName: cleanArchiveText(p.bankName, 120),
      bankAccountNumber: cleanArchiveText(p.bankAccountNumber, 24),
      bankIfsc: cleanArchiveText(p.bankIfsc, 20),
      note: cleanArchiveText(p.note, 400),
      status: cleanArchiveText(p.status, 30),
      createdAt: cleanArchiveText(p.createdAt, 40),
      reviewedAt: cleanArchiveText(p.reviewedAt, 40),
      reviewNote: cleanArchiveText(p.reviewNote, 400),
    }));

  let dailyReportRecords = sortedReports
    .slice(0, EMPLOYEE_ARCHIVE_CAPS.dailyReportRecords)
    .map((r) => ({
      id: cleanArchiveText(r.id, 128),
      reportDate: cleanArchiveText(r.reportDate, 20),
      summary: cleanArchiveText(r.summary, 1500),
      blockers: cleanArchiveText(r.blockers, 600),
      nextPlan: cleanArchiveText(r.nextPlan, 600),
      hoursWorked: Number(r.hoursWorked) || 0,
      createdAt: cleanArchiveText(r.createdAt, 40),
    }));

  let truncated =
    sortedAttendance.length > attendanceRecords.length ||
    sortedLeaves.length > leaveRecords.length ||
    sortedGrants.length > leaveGrantRecords.length ||
    sortedPayslips.length > payslipRecords.length ||
    sortedResignations.length > resignationRecords.length ||
    sortedDocuments.length > documentMetadata.length ||
    sortedCorrections.length > correctionRecords.length ||
    sortedProfileUpdates.length > profileUpdateRecords.length ||
    sortedReports.length > dailyReportRecords.length;

  const normalizedArchiveEmail = cleanArchiveText(employee.email, 200).toLowerCase();
  const payload: EmployeeArchiveRecord = {
    id: cleanArchiveText(archiveId, 128),
    employeeUid: cleanArchiveText(employee.uid, 128) || 'unknown-uid',
    employeeId: cleanArchiveText(employee.employeeId, 40) || 'EMP',
    fullName: cleanArchiveText(employee.fullName, 160) || 'Employee',
    email:
      normalizedArchiveEmail.length >= 3 ? normalizedArchiveEmail : 'unknown@dhanexa.local',
    phone: cleanArchiveText(employee.phone, 40),
    department: cleanArchiveText(employee.department, 100) || 'General',
    designation: cleanArchiveText(employee.designation, 120) || 'Staff',
    joiningDate: cleanArchiveText(employee.joiningDate, 20),
    joinedAt:
      cleanArchiveText(employee.createdAt, 40) ||
      cleanArchiveText(employee.joiningDate, 40) ||
      cleanArchiveText(leftAtIso, 40),
    createdAt: cleanArchiveText(employee.createdAt, 40) || cleanArchiveText(leftAtIso, 40),
    createdByUid:
      cleanArchiveText(employee.createdByUid, 128) ||
      cleanArchiveText(actor.uid, 128) ||
      'system',
    leftAt: cleanArchiveText(leftAtIso, 40),
    archivedAt: cleanArchiveText(leftAtIso, 40),
    archivedByUid: cleanArchiveText(actor.uid, 128),
    archivedByEmail: cleanArchiveText(actor.email, 200) || 'admin@dhanexa.local',
    archivedByRole: actor.role,
    exitReason: cleanArchiveText(
      latestResignation?.reason || 'Deactivated and permanently removed from HR/Admin portal',
      1000
    ),
    exitStatus: cleanArchiveText(latestResignation?.status || 'deactivated_deleted', 40),
    approvedLastWorkingDay: cleanArchiveText(
      latestResignation?.approvedLastWorkingDay || latestResignation?.proposedLastWorkingDay,
      20
    ),
    summary: {
      attendanceCount: sortedAttendance.length,
      fullDaysCount,
      halfDaysCount,
      totalWorkedMinutes,
      leaveCount: sortedLeaves.length,
      approvedLeaveDays,
      leaveGrantCount: sortedGrants.length,
      payslipCount: sortedPayslips.length,
      resignationCount: sortedResignations.length,
      documentCount: sortedDocuments.length,
      correctionCount: sortedCorrections.length,
      profileUpdateCount: sortedProfileUpdates.length,
      dailyReportCount: sortedReports.length,
    },
    attendanceRecords,
    leaveRecords,
    leaveGrantRecords,
    payslipRecords,
    resignationRecords,
    documentMetadata,
    correctionRecords,
    profileUpdateRecords,
    dailyReportRecords,
    truncated,
  };

  if (employee.photoURL) payload.photoURL = cleanArchiveText(employee.photoURL, 500);
  if (employee.address) payload.address = cleanArchiveText(employee.address, 400);
  if (employee.emergencyContactName) {
    payload.emergencyContactName = cleanArchiveText(employee.emergencyContactName, 120);
  }
  if (employee.emergencyContactPhone) {
    payload.emergencyContactPhone = cleanArchiveText(employee.emergencyContactPhone, 20);
  }
  if (employee.bankAccountHolder) {
    payload.bankAccountHolder = cleanArchiveText(employee.bankAccountHolder, 160);
  }
  if (employee.bankName) payload.bankName = cleanArchiveText(employee.bankName, 120);
  if (employee.bankAccountNumber) {
    payload.bankAccountNumber = cleanArchiveText(employee.bankAccountNumber, 24);
  }
  if (employee.bankIfsc) payload.bankIfsc = cleanArchiveText(employee.bankIfsc, 20);
  if (typeof employee.earnedLeaveBonus === 'number' && Number.isFinite(employee.earnedLeaveBonus)) {
    payload.earnedLeaveBonus = Math.max(0, Math.min(365, employee.earnedLeaveBonus));
  }
  if (employee.earnedLeaveBonusNote) {
    payload.earnedLeaveBonusNote = cleanArchiveText(employee.earnedLeaveBonusNote, 300);
  }

  // Enforce strict Firestore document size safety budget (< 750 KB, well below 1 MB limit)
  while (JSON.stringify(payload).length > EMPLOYEE_ARCHIVE_MAX_BYTES) {
    if (dailyReportRecords.length > 0) {
      dailyReportRecords = dailyReportRecords.slice(0, Math.floor(dailyReportRecords.length / 2));
      payload.dailyReportRecords = dailyReportRecords;
      truncated = true;
      payload.truncated = true;
      continue;
    }
    if (attendanceRecords.length > 0) {
      attendanceRecords = attendanceRecords.slice(0, Math.floor(attendanceRecords.length / 2));
      payload.attendanceRecords = attendanceRecords;
      truncated = true;
      payload.truncated = true;
      continue;
    }
    break;
  }

  return payload;
}
