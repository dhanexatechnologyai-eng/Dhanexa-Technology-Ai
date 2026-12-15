import { AdminMember, EmployeeRecord, UserProfile } from '../types/index.ts';
import { formatCalendarDate } from './dateTimeSort.ts';
import { extractTenDigitPhone } from './leadValidation.ts';
import { sanitizeCsvCell } from './securityUtils.ts';

const YMD_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const FIREBASE_UID_LIKE_REGEX = /^[A-Za-z0-9]{20,36}$/;

/**
 * Formats an employee identity badge replacing "Employee Staff" with "Employee ID".
 * Example: "0005" -> "Employee ID · 0005", empty -> "Employee ID".
 */
export function formatEmployeeIdBadge(employeeId?: string | null): string {
  const clean = String(employeeId || '').trim();
  return clean ? `Employee ID · ${clean}` : 'Employee ID';
}

/**
 * Formats a YYYY-MM-DD joining date (or ISO fallback) with exact weekday + date
 * using UTC noon to prevent timezone off-by-one-day shifts.
 * Example: "2026-11-03" -> "Tue, 03 Nov 2026".
 */
export function formatJoiningCalendarDate(value?: string | null): string {
  const raw = String(value || '').trim();
  if (!raw) return '—';

  const ymd = YMD_DATE_REGEX.exec(raw);
  if (ymd) {
    const year = Number(ymd[1]);
    const month = Number(ymd[2]);
    const day = Number(ymd[3]);
    const utcNoon = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
    if (
      utcNoon.getUTCFullYear() === year &&
      utcNoon.getUTCMonth() === month - 1 &&
      utcNoon.getUTCDate() === day
    ) {
      try {
        return new Intl.DateTimeFormat('en-IN', {
          timeZone: 'UTC',
          weekday: 'short',
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        }).format(utcNoon);
      } catch {
        return raw;
      }
    }
  }

  return formatCalendarDate(raw);
}

export interface MemberSinceDisplay {
  label: 'Member Since' | 'Admin Since';
  displayDate: string;
  source: 'joining_date' | 'admin_created' | 'user_created' | 'session';
}

/**
 * Resolves the authoritative "Member Since" display for AccountModal.
 * For every employee (including employees who also hold admin roles such as CEO/Founder),
 * their HR joining date & exact day of week is ALWAYS displayed rather than their first login date.
 */
export function resolveMemberSinceInfo(params: {
  isAdmin: boolean;
  isEmployee: boolean;
  isEmployeeStaffOnly: boolean;
  employeeProfile?: Pick<EmployeeRecord, 'joiningDate' | 'createdAt'> | null;
  adminMember?: Pick<AdminMember, 'createdAt'> | null;
  userProfile?: Pick<UserProfile, 'createdAt'> | null;
}): MemberSinceDisplay {
  const { isAdmin, isEmployee, isEmployeeStaffOnly, employeeProfile, adminMember, userProfile } =
    params;

  const joiningRaw = String(employeeProfile?.joiningDate || '').trim();
  if ((isEmployee || isEmployeeStaffOnly || Boolean(employeeProfile)) && joiningRaw) {
    return {
      label: 'Member Since',
      displayDate: formatJoiningCalendarDate(joiningRaw),
      source: 'joining_date',
    };
  }

  if (isAdmin && !isEmployeeStaffOnly) {
    const adminTs = adminMember?.createdAt || userProfile?.createdAt;
    return {
      label: 'Admin Since',
      displayDate: adminTs ? formatCalendarDate(adminTs) : 'Active Session',
      source: adminTs ? 'admin_created' : 'session',
    };
  }

  const userTs = userProfile?.createdAt;
  return {
    label: 'Member Since',
    displayDate: userTs ? formatCalendarDate(userTs) : 'Active Session',
    source: userTs ? 'user_created' : 'session',
  };
}

/**
 * Removes the redundant `uid` field from backend Firestore write payloads for
 * `users/{uid}`, `admins/{uid}`, and `employees/{uid}` since the document ID is already the key.
 */
export function omitRedundantUid<T extends Record<string, unknown>>(payload: T): Omit<T, 'uid'> {
  const clone = { ...payload };
  delete clone.uid;
  return clone as Omit<T, 'uid'>;
}

/**
 * Returns true if an activity log `targetId` should be hidden from UI because it is
 * an internal Firebase Auth UID rather than a business record ID (like Lead/Service ID).
 */
export function shouldHideRawTargetId(
  targetCollection: string,
  targetId?: string | null
): boolean {
  const cleanId = String(targetId || '').trim();
  if (!cleanId) return true;
  if (
    targetCollection === 'users' ||
    targetCollection === 'admins' ||
    targetCollection === 'employees'
  ) {
    return true;
  }
  return FIREBASE_UID_LIKE_REGEX.test(cleanId);
}

/**
 * Formats registered users for CSV export without exposing internal Firebase UIDs.
 */
export function formatUsersExportCsv(users: readonly UserProfile[]): string {
  const esc = (v?: string | boolean | null) => sanitizeCsvCell(v);
  const headers = 'Email,Name,Organization,Phone,Active,CreatedAt,LastLoginAt';
  const rows = users.map((u) =>
    [
      esc(u.email),
      esc(u.displayName),
      esc(u.organization),
      esc(u.phone),
      esc(u.active !== false),
      esc(u.createdAt),
      esc(u.lastLoginAt),
    ].join(',')
  );
  return '\uFEFF' + [headers, ...rows].join('\n');
}

export interface EmployeeNormalizationDiff {
  needsUpdate: boolean;
  hasRedundantUid: boolean;
  fieldsPatch: Partial<
    Pick<EmployeeRecord, 'fullName' | 'email' | 'phone' | 'department' | 'designation' | 'joiningDate'>
  >;
}

/**
 * Analyzes an employee Firestore document for redundant `uid` or unnormalized contact/joiningDate fields.
 */
export function analyzeEmployeeDocumentForCleanup(
  rawData: Record<string, unknown>
): EmployeeNormalizationDiff {
  const hasRedundantUid = Object.prototype.hasOwnProperty.call(rawData, 'uid');
  const fieldsPatch: EmployeeNormalizationDiff['fieldsPatch'] = {};

  const fullName = String(rawData.fullName || '');
  const trimmedName = fullName.trim();
  if (trimmedName.length >= 2 && trimmedName !== fullName) {
    fieldsPatch.fullName = trimmedName;
  }

  const email = String(rawData.email || '');
  const lowerEmail = email.trim().toLowerCase();
  if (lowerEmail.includes('@') && lowerEmail !== email) {
    fieldsPatch.email = lowerEmail;
  }

  const phone = String(rawData.phone || '');
  const digits = extractTenDigitPhone(phone);
  if (digits && digits.length === 10) {
    const normalizedPhone = `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
    if (phone.trim() !== normalizedPhone && phone !== digits) {
      fieldsPatch.phone = normalizedPhone;
    }
  }

  const department = String(rawData.department || '');
  const trimmedDept = department.trim();
  if (trimmedDept.length >= 2 && trimmedDept !== department) {
    fieldsPatch.department = trimmedDept;
  }

  const designation = String(rawData.designation || '');
  const trimmedDesig = designation.trim();
  if (trimmedDesig.length >= 2 && trimmedDesig !== designation) {
    fieldsPatch.designation = trimmedDesig;
  }

  const joiningDate = String(rawData.joiningDate || '').trim();
  if (!YMD_DATE_REGEX.test(joiningDate)) {
    // Attempt ISO date prefix extraction if a full ISO timestamp was accidentally saved
    const isoPrefix = /^(\d{4}-\d{2}-\d{2})T/.exec(joiningDate);
    if (isoPrefix) {
      fieldsPatch.joiningDate = isoPrefix[1];
    }
  } else if (joiningDate !== String(rawData.joiningDate || '')) {
    fieldsPatch.joiningDate = joiningDate;
  }

  const needsUpdate = hasRedundantUid || Object.keys(fieldsPatch).length > 0;
  return { needsUpdate, hasRedundantUid, fieldsPatch };
}
