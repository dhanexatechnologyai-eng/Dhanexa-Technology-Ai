import {
  CanonicalResignationStatus,
  ExitChecklist,
  ResignationReasonCategory,
  ResignationRequest,
  ResignationStatus,
  ResignationStatusHistoryEntry,
} from '../types/index.ts';
import { getIstDateKey } from './hrLogic.ts';

export const RESIGNATION_REASON_CATEGORIES: Array<{
  value: ResignationReasonCategory;
  label: string;
}> = [
  { value: 'better_opportunity', label: 'Better Opportunity' },
  { value: 'personal', label: 'Personal Reasons' },
  { value: 'higher_studies', label: 'Higher Studies' },
  { value: 'relocation', label: 'Relocation' },
  { value: 'health', label: 'Health Reasons' },
  { value: 'other', label: 'Other' },
];

export const RESIGNATION_STATUS_LABELS: Record<CanonicalResignationStatus, string> = {
  submitted: 'Submitted',
  under_review: 'Under Review',
  notice_period: 'Notice Period',
  completed: 'Completed',
  rejected: 'Rejected',
  withdrawn: 'Withdrawn',
};

export const ACTIVE_RESIGNATION_STATUSES: CanonicalResignationStatus[] = [
  'submitted',
  'under_review',
  'notice_period',
];

export const CLOSED_RESIGNATION_STATUSES: CanonicalResignationStatus[] = [
  'completed',
  'rejected',
  'withdrawn',
];

export const FINAL_RESIGNATION_STATUSES: CanonicalResignationStatus[] = [
  'completed',
  'rejected',
  'withdrawn',
];

export const ACTION_NEEDED_RESIGNATION_STATUSES: CanonicalResignationStatus[] = [
  'submitted',
  'under_review',
];

export const ALLOWED_RESIGNATION_TRANSITIONS: Record<
  CanonicalResignationStatus,
  CanonicalResignationStatus[]
> = {
  submitted: ['under_review', 'rejected', 'withdrawn'],
  under_review: ['notice_period', 'rejected', 'withdrawn'],
  notice_period: ['completed', 'withdrawn'],
  completed: [],
  rejected: [],
  withdrawn: [],
};

export interface NormalizedClearance {
  laptopReturned: boolean;
  idCardReturned: boolean;
  accessRevoked: boolean;
  handoverDone: boolean;
  noDuesCleared: boolean;
}

export const CLEARANCE_ITEMS: Array<{ key: keyof NormalizedClearance; label: string }> = [
  { key: 'laptopReturned', label: 'Assets / Laptop Returned' },
  { key: 'idCardReturned', label: 'ID Card Returned' },
  { key: 'accessRevoked', label: 'Access Revoked' },
  { key: 'handoverDone', label: 'Handover Done' },
  { key: 'noDuesCleared', label: 'No-Dues Cleared' },
];

export const DEFAULT_NORMALIZED_CLEARANCE: NormalizedClearance = {
  laptopReturned: false,
  idCardReturned: false,
  accessRevoked: false,
  handoverDone: false,
  noDuesCleared: false,
};

export function normalizeResignationStatus(
  rawStatus: string | ResignationStatus | undefined | null
): CanonicalResignationStatus {
  const clean = String(rawStatus || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_');

  switch (clean) {
    case 'submitted':
      return 'submitted';
    case 'under_review':
      return 'under_review';
    case 'accepted':
    case 'notice_period':
      return 'notice_period';
    case 'completed':
      return 'completed';
    case 'rejected':
      return 'rejected';
    case 'withdrawn':
      return 'withdrawn';
    default:
      return 'submitted';
  }
}

export function normalizeReasonCategory(
  raw: string | undefined | null
): ResignationReasonCategory {
  const clean = String(raw || '')
    .trim()
    .toLowerCase();
  if (
    clean === 'better_opportunity' ||
    clean === 'personal' ||
    clean === 'higher_studies' ||
    clean === 'relocation' ||
    clean === 'health' ||
    clean === 'other'
  ) {
    return clean;
  }
  return 'other';
}

export function getReasonCategoryLabel(raw: string | undefined | null): string {
  const cat = normalizeReasonCategory(raw);
  return RESIGNATION_REASON_CATEGORIES.find((c) => c.value === cat)?.label || 'Other';
}

export function normalizeExitChecklist(
  checklist?: Partial<ExitChecklist> | null
): NormalizedClearance {
  return {
    laptopReturned: Boolean(checklist?.laptopReturned),
    idCardReturned: Boolean(checklist?.idCardReturned),
    accessRevoked: Boolean(checklist?.accessRevoked),
    handoverDone: Boolean(checklist?.handoverDone),
    noDuesCleared: Boolean(checklist?.noDuesCleared),
  };
}

export function computeClearanceProgress(checklist?: Partial<ExitChecklist> | null): {
  completedCount: number;
  totalCount: number;
  percent: number;
  pendingItems: string[];
  allCleared: boolean;
} {
  const norm = normalizeExitChecklist(checklist);
  const pendingItems: string[] = [];
  for (const item of CLEARANCE_ITEMS) {
    if (!norm[item.key]) {
      pendingItems.push(item.label);
    }
  }
  const totalCount = CLEARANCE_ITEMS.length;
  const completedCount = totalCount - pendingItems.length;
  return {
    completedCount,
    totalCount,
    percent: Math.round((completedCount / totalCount) * 100),
    pendingItems,
    allCleared: pendingItems.length === 0,
  };
}

export function isActiveResignationStatus(
  status: string | ResignationStatus | undefined | null
): boolean {
  return ACTIVE_RESIGNATION_STATUSES.includes(normalizeResignationStatus(status));
}

export function isFinalResignationStatus(
  status: string | ResignationStatus | undefined | null
): boolean {
  return FINAL_RESIGNATION_STATUSES.includes(normalizeResignationStatus(status));
}

export function canEmployeeWithdrawStatus(
  status: string | ResignationStatus | undefined | null
): boolean {
  return isActiveResignationStatus(status);
}

export function canEditClearanceInStatus(
  status: string | ResignationStatus | undefined | null
): boolean {
  return normalizeResignationStatus(status) === 'notice_period';
}

export function canUploadLettersInStatus(
  status: string | ResignationStatus | undefined | null
): boolean {
  return normalizeResignationStatus(status) === 'completed';
}

export function getValidNextStatuses(
  currentStatus: string | ResignationStatus | undefined | null
): CanonicalResignationStatus[] {
  const current = normalizeResignationStatus(currentStatus);
  return [...ALLOWED_RESIGNATION_TRANSITIONS[current]];
}

export function addDaysToDateKey(dateKey: string, daysToAdd: number): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return dateKey;
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + Math.round(daysToAdd)));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function diffDaysBetweenDateKeys(fromDateKey: string, toDateKey: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fromDateKey) || !/^\d{4}-\d{2}-\d{2}$/.test(toDateKey)) {
    return 0;
  }
  const [fy, fm, fd] = fromDateKey.split('-').map(Number);
  const [ty, tm, td] = toDateKey.split('-').map(Number);
  const fromMs = Date.UTC(fy, fm - 1, fd);
  const toMs = Date.UTC(ty, tm - 1, td);
  return Math.round((toMs - fromMs) / 86_400_000);
}

/**
 * Checks whether manually adjusted approvedLwd and noticePeriodDays diverge from baseDate + noticePeriodDays.
 */
export function isLwdNoticeOverrideMismatch(params: {
  baseDateKey: string;
  approvedLastWorkingDay: string;
  noticePeriodDays: number;
}): boolean {
  const { baseDateKey, approvedLastWorkingDay, noticePeriodDays } = params;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(baseDateKey) || !/^\d{4}-\d{2}-\d{2}$/.test(approvedLastWorkingDay)) {
    return false;
  }
  const expectedLwd = addDaysToDateKey(baseDateKey, noticePeriodDays);
  return expectedLwd !== approvedLastWorkingDay;
}

export function validateResignationSubmission(input: {
  reasonCategory: string;
  reason: string;
  proposedLastWorkingDay: string;
  existingResignations?: Array<Pick<ResignationRequest, 'status' | 'archived'>>;
  todayDateKey?: string;
}): { isValid: boolean; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const today = input.todayDateKey || getIstDateKey();

  const hasActive = (input.existingResignations || []).some(
    (r) => !r.archived && isActiveResignationStatus(r.status)
  );
  if (hasActive) {
    errors.active =
      'You already have an active resignation request. Withdraw it first before submitting a new one.';
  }

  const validCategories = RESIGNATION_REASON_CATEGORIES.map((c) => c.value);
  if (!validCategories.includes(input.reasonCategory as ResignationReasonCategory)) {
    errors.reasonCategory = 'Please select a valid resignation reason category.';
  }

  const cleanReason = (input.reason || '').trim();
  if (cleanReason.length < 10) {
    errors.reason = 'Please provide resignation details (minimum 10 characters).';
  } else if (cleanReason.length > 1000) {
    errors.reason = 'Resignation details must be under 1000 characters.';
  }

  const cleanLwd = (input.proposedLastWorkingDay || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanLwd)) {
    errors.proposedLastWorkingDay = 'Please select a valid proposed last working day.';
  } else if (cleanLwd < today) {
    errors.proposedLastWorkingDay = 'Proposed last working day cannot be earlier than today.';
  }

  return { isValid: Object.keys(errors).length === 0, errors };
}

export interface TransitionValidationInput {
  currentStatus: ResignationStatus;
  targetStatus: CanonicalResignationStatus;
  actorRole: 'employee' | 'hr_admin' | 'super_admin';
  approvedLastWorkingDay?: string;
  noticePeriodDays?: number;
  baseDateKey?: string;
  rejectionReason?: string;
  note?: string;
  clearance?: Partial<ExitChecklist>;
  todayDateKey?: string;
  isReopen?: boolean;
}

export interface TransitionValidationResult {
  valid: boolean;
  error?: string;
  blockers?: string[];
}

export function validateStatusTransition(
  input: TransitionValidationInput
): TransitionValidationResult {
  const from = normalizeResignationStatus(input.currentStatus);
  const to = input.targetStatus;
  const today = input.todayDateKey || getIstDateKey();

  // Super Admin Reopen rule
  if (input.isReopen) {
    if (input.actorRole !== 'super_admin') {
      return { valid: false, error: 'Only a Super Admin can reopen a closed resignation.' };
    }
    if (!isFinalResignationStatus(from)) {
      return {
        valid: false,
        error: 'Only final resignations (Completed, Rejected, or Withdrawn) can be reopened.',
      };
    }
    if (to !== 'under_review') {
      return { valid: false, error: 'Reopening a resignation must set its status to Under Review.' };
    }
    if ((input.note || '').trim().length < 5) {
      return {
        valid: false,
        error: 'A mandatory reason (minimum 5 characters) is required to reopen a closed resignation.',
      };
    }
    return { valid: true };
  }

  // Employee withdrawal check
  if (input.actorRole === 'employee') {
    if (to !== 'withdrawn') {
      return { valid: false, error: 'Employees can only withdraw their own active resignation.' };
    }
    if (!canEmployeeWithdrawStatus(from)) {
      return {
        valid: false,
        error: `Cannot withdraw a resignation once it is ${RESIGNATION_STATUS_LABELS[from]}.`,
      };
    }
    return { valid: true };
  }

  // Final status lock for non-reopen transitions
  if (isFinalResignationStatus(from)) {
    return {
      valid: false,
      error: `Status "${RESIGNATION_STATUS_LABELS[from]}" is final and cannot be changed without a Super Admin Reopen.`,
    };
  }

  // Matrix check
  const allowedNext = ALLOWED_RESIGNATION_TRANSITIONS[from];
  if (!allowedNext.includes(to)) {
    return {
      valid: false,
      error: `Transition from "${RESIGNATION_STATUS_LABELS[from]}" to "${RESIGNATION_STATUS_LABELS[to]}" is not allowed.`,
    };
  }

  // Rule 1: Moving to notice_period (Accept) requires approvedLastWorkingDay
  if (to === 'notice_period') {
    const lwd = (input.approvedLastWorkingDay || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(lwd)) {
      return {
        valid: false,
        error: 'Approved Last Working Day (YYYY-MM-DD) is required when accepting a resignation.',
      };
    }
    const days = input.noticePeriodDays;
    if (typeof days !== 'number' || !Number.isFinite(days) || days < 0 || days > 180) {
      return {
        valid: false,
        error: 'Notice period days must be a valid number between 0 and 180.',
      };
    }
    const baseKey = input.baseDateKey || today;
    if (
      isLwdNoticeOverrideMismatch({
        baseDateKey: baseKey,
        approvedLastWorkingDay: lwd,
        noticePeriodDays: days,
      }) &&
      (input.note || '').trim().length < 3
    ) {
      return {
        valid: false,
        error:
          'Approved LWD differs from the calculated notice period date. Please provide a short override note.',
      };
    }
  }

  // Rule 2: Moving to rejected requires rejectionReason >= 5 chars
  if (to === 'rejected') {
    const reason = (input.rejectionReason || '').trim();
    if (reason.length < 5) {
      return {
        valid: false,
        error: 'A rejection reason (minimum 5 characters) is required to reject a resignation.',
      };
    }
  }

  // Rule 3: Moving to completed requires approvedLastWorkingDay <= today AND all 5 clearance flags true
  if (to === 'completed') {
    const blockers: string[] = [];
    const lwd = (input.approvedLastWorkingDay || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(lwd)) {
      blockers.push('Approved Last Working Day is missing');
    } else if (lwd > today) {
      blockers.push(
        `Approved Last Working Day (${lwd}) has not been reached yet (today is ${today})`
      );
    }

    const progress = computeClearanceProgress(input.clearance);
    for (const item of progress.pendingItems) {
      blockers.push(`Pending clearance: ${item}`);
    }

    if (blockers.length > 0) {
      return {
        valid: false,
        error: `Cannot mark resignation as Completed: ${blockers.join('; ')}.`,
        blockers,
      };
    }
  }

  return { valid: true };
}

export function validateOptimisticConcurrency(
  serverUpdatedAt: string | undefined | null,
  expectedUpdatedAt: string | undefined | null
): { ok: boolean; error?: string } {
  if (!expectedUpdatedAt) return { ok: true };
  if (String(serverUpdatedAt || '') !== String(expectedUpdatedAt)) {
    return {
      ok: false,
      error:
        'This resignation was modified by another user since you loaded it. Please review the latest state and try again.',
    };
  }
  return { ok: true };
}

export function validateArchiveAction(params: {
  actorRole: string;
  archiveReason: string;
}): { valid: boolean; error?: string } {
  if (params.actorRole !== 'super_admin') {
    return { valid: false, error: 'Only a Super Admin can archive resignation records.' };
  }
  if ((params.archiveReason || '').trim().length < 5) {
    return {
      valid: false,
      error: 'Please enter a mandatory archive reason (minimum 5 characters).',
    };
  }
  return { valid: true };
}

export function computeActionNeededResignationCount(
  resignations: Array<Pick<ResignationRequest, 'status' | 'archived'>>
): number {
  return resignations.filter(
    (r) =>
      !r.archived &&
      ACTION_NEEDED_RESIGNATION_STATUSES.includes(normalizeResignationStatus(r.status))
  ).length;
}

export function filterAndSortAdminResignations(
  resignations: ResignationRequest[],
  options: {
    group: 'active' | 'closed';
    searchQuery?: string;
    statusFilter?: 'all' | CanonicalResignationStatus;
    showArchived?: boolean;
  }
): ResignationRequest[] {
  const q = (options.searchQuery || '').trim().toLowerCase();
  const allowedStatuses =
    options.group === 'active' ? ACTIVE_RESIGNATION_STATUSES : CLOSED_RESIGNATION_STATUSES;

  const filtered = resignations.filter((r) => {
    const isArchived = Boolean(r.archived);
    if (!options.showArchived && isArchived) return false;

    const status = normalizeResignationStatus(r.status);
    if (!allowedStatuses.includes(status)) return false;

    if (options.statusFilter && options.statusFilter !== 'all' && status !== options.statusFilter) {
      return false;
    }

    if (q) {
      const nameMatch = (r.employeeName || '').toLowerCase().includes(q);
      const codeMatch = (r.employeeId || '').toLowerCase().includes(q);
      const deptMatch = (r.department || '').toLowerCase().includes(q);
      if (!nameMatch && !codeMatch && !deptMatch) return false;
    }

    return true;
  });

  // Sort by last working day, nearest first (approved LWD takes precedence over proposed LWD)
  return filtered.sort((a, b) => {
    const aLwd = a.approvedLastWorkingDay || a.proposedLastWorkingDay || '9999-12-31';
    const bLwd = b.approvedLastWorkingDay || b.proposedLastWorkingDay || '9999-12-31';
    const cmp = aLwd.localeCompare(bLwd);
    if (cmp !== 0) return cmp;
    return (b.createdAt || '').localeCompare(a.createdAt || '');
  });
}

export function normalizeResignationRecord(raw: ResignationRequest): ResignationRequest {
  const status = normalizeResignationStatus(raw.status);
  const exitChecklist = normalizeExitChecklist(raw.exitChecklist);
  const statusHistory: ResignationStatusHistoryEntry[] = Array.isArray(raw.statusHistory)
    ? raw.statusHistory.map((h) => ({
        ...h,
        from: h.from ? normalizeResignationStatus(h.from) : null,
        to: normalizeResignationStatus(h.to),
      }))
    : [
        {
          from: null,
          to: status,
          by: raw.employeeUid,
          byName: raw.employeeName,
          role: 'employee',
          at: raw.createdAt || new Date().toISOString(),
          note: 'Initial resignation record',
        },
      ];

  return {
    ...raw,
    reasonCategory: normalizeReasonCategory(raw.reasonCategory),
    status,
    exitChecklist,
    archived: Boolean(raw.archived),
    statusHistory,
  };
}

export interface LegacyMigrationAuditResult {
  recordsNeedingMigration: Array<{
    id: string;
    patch: Partial<ResignationRequest>;
  }>;
  duplicateActiveEmployees: Array<{
    employeeUid: string;
    employeeId: string;
    employeeName: string;
    resignationIds: string[];
  }>;
  junkTestRecords: Array<{
    id: string;
    employeeId: string;
    employeeName: string;
    reasonPreview: string;
  }>;
}

const JUNK_TEXT_PATTERN =
  /(the company is very high leavel|^((hi+)+|test+|asdf+|qwerty+|abc+|123+|xyz+|dummy|sample)[\s!?.]*$)/i;

/**
 * Pure audit/migration analyzer:
 * - Maps legacy statuses ("Submitted", "Accepted", "Notice Period", etc.) to canonical lowercase keys.
 * - Identifies missing default fields (reasonCategory, 5-flag exitChecklist, archived, statusHistory).
 * - Flags duplicate active resignations per employee and junk-text test records for console reporting ONLY (never deletes).
 */
export function analyzeResignationsForMigration(
  records: ResignationRequest[]
): LegacyMigrationAuditResult {
  const recordsNeedingMigration: LegacyMigrationAuditResult['recordsNeedingMigration'] = [];
  const activeByEmployee = new Map<
    string,
    { employeeId: string; employeeName: string; ids: string[] }
  >();
  const junkTestRecords: LegacyMigrationAuditResult['junkTestRecords'] = [];

  for (const rec of records) {
    const normalizedStatus = normalizeResignationStatus(rec.status);
    const patch: Partial<ResignationRequest> = {};
    let needsUpdate = false;

    if (rec.status !== normalizedStatus) {
      patch.status = normalizedStatus;
      needsUpdate = true;
    }

    if (!rec.reasonCategory) {
      patch.reasonCategory = 'other';
      needsUpdate = true;
    }

    const cl = rec.exitChecklist as Partial<ExitChecklist> | undefined;
    if (
      !cl ||
      typeof cl.accessRevoked !== 'boolean' ||
      typeof cl.handoverDone !== 'boolean' ||
      'experienceLetterIssued' in cl
    ) {
      patch.exitChecklist = normalizeExitChecklist(cl);
      needsUpdate = true;
    }

    if (typeof rec.archived !== 'boolean') {
      patch.archived = false;
      needsUpdate = true;
    }

    if (!Array.isArray(rec.statusHistory) || rec.statusHistory.length === 0) {
      patch.statusHistory = [
        {
          from: null,
          to: normalizedStatus,
          by: rec.employeeUid,
          byName: rec.employeeName,
          role: 'employee',
          at: rec.createdAt || new Date().toISOString(),
          note: 'Migrated from legacy resignation record',
        },
      ];
      needsUpdate = true;
    }

    if (needsUpdate) {
      recordsNeedingMigration.push({ id: rec.id, patch });
    }

    if (!rec.archived && isActiveResignationStatus(normalizedStatus)) {
      const bucket = activeByEmployee.get(rec.employeeUid) || {
        employeeId: rec.employeeId,
        employeeName: rec.employeeName,
        ids: [],
      };
      bucket.ids.push(rec.id);
      activeByEmployee.set(rec.employeeUid, bucket);
    }

    const cleanReason = (rec.reason || '').trim();
    if (cleanReason.length < 10 || JUNK_TEXT_PATTERN.test(cleanReason)) {
      junkTestRecords.push({
        id: rec.id,
        employeeId: rec.employeeId,
        employeeName: rec.employeeName,
        reasonPreview: cleanReason.slice(0, 80),
      });
    }
  }

  const duplicateActiveEmployees: LegacyMigrationAuditResult['duplicateActiveEmployees'] = [];
  for (const [employeeUid, entry] of activeByEmployee.entries()) {
    if (entry.ids.length > 1) {
      duplicateActiveEmployees.push({
        employeeUid,
        employeeId: entry.employeeId,
        employeeName: entry.employeeName,
        resignationIds: entry.ids,
      });
    }
  }

  return {
    recordsNeedingMigration,
    duplicateActiveEmployees,
    junkTestRecords,
  };
}
