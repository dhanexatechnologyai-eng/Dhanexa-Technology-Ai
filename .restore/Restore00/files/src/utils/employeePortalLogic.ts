import {
  AttendanceCorrectionRequest,
  CompanyHoliday,
  CompanyHolidayType,
  CompanyNotice,
  EARNED_LEAVE_GRANT_CATEGORIES,
  EarnedLeaveGrantCategory,
  EmployeeDocumentRecord,
  EmployeeRecord,
  ExitChecklist,
  LEAVE_TYPE_LIST,
  LeaveApplication,
  LeaveType,
  NoticeAttachmentKind,
  PayslipRecord,
  ProfileUpdateRequest,
  ResignationRequest,
} from '../types/index.ts';
import { formatIstShortDate, getIstDateKey } from './hrLogic.ts';

/* ==================== LEAVE BALANCE CALCULATION ==================== */

export const MONTHLY_LEAVE_ACCRUAL: Record<LeaveType, number> = {
  Casual: 4,
  Sick: 2,
  Other: 0,
};

export const DEFAULT_ANNUAL_LEAVE_QUOTAS: Record<LeaveType, number> = {
  Casual: 48, // 4/month × 12 months
  Sick: 24, // 2/month × 12 months
  Other: 0, // Earned Leave: 0 by default; HR can grant performance/special leaves
};

export const MAX_EARNED_LEAVE_BONUS = 365;

export interface LeaveTypeBalance {
  leaveType: LeaveType;
  label: string;
  shortCode: 'CL' | 'SL' | 'EL';
  rateLabel: string;
  allocated: number;
  used: number;
  pending: number;
  remaining: number;
}

export interface LeaveBalanceSummary {
  year: number;
  byType: Record<LeaveType, LeaveTypeBalance>;
  items: LeaveTypeBalance[];
  totalAllocated: number;
  totalUsed: number;
  totalPending: number;
  totalRemaining: number;
}

const LEAVE_LABELS: Record<
  LeaveType,
  { label: string; shortCode: 'CL' | 'SL' | 'EL'; rateLabel: string }
> = {
  Casual: { label: 'Casual Leave', shortCode: 'CL', rateLabel: '4 / month' },
  Sick: { label: 'Sick Leave', shortCode: 'SL', rateLabel: '2 / month' },
  Other: { label: 'Earned / Other', shortCode: 'EL', rateLabel: 'HR granted' },
};

export function sanitizeEarnedLeaveBonus(value: unknown): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.min(MAX_EARNED_LEAVE_BONUS, Math.floor(num));
}

export function resolveEmployeeLeaveQuotas(
  employee?: Pick<EmployeeRecord, 'earnedLeaveBonus'> | null
): Record<LeaveType, number> {
  return {
    Casual: DEFAULT_ANNUAL_LEAVE_QUOTAS.Casual,
    Sick: DEFAULT_ANNUAL_LEAVE_QUOTAS.Sick,
    Other: sanitizeEarnedLeaveBonus(employee?.earnedLeaveBonus),
  };
}

export interface EarnedLeaveGrantFormInput {
  employeeUid: string;
  mode: 'add' | 'set';
  currentEarnedLeave: number;
  daysInput: string | number;
  category: EarnedLeaveGrantCategory;
  reason: string;
}

export interface EarnedLeaveGrantValidation {
  isValid: boolean;
  daysDelta: number;
  resultingEarnedLeave: number;
  errors: Record<string, string>;
}

export function validateEarnedLeaveGrantForm(
  input: EarnedLeaveGrantFormInput
): EarnedLeaveGrantValidation {
  const errors: Record<string, string> = {};
  const current = sanitizeEarnedLeaveBonus(input.currentEarnedLeave);

  if (!String(input.employeeUid || '').trim()) {
    errors.employeeUid = 'Please select an employee.';
  }

  if (!EARNED_LEAVE_GRANT_CATEGORIES.includes(input.category)) {
    errors.category = 'Please choose a valid grant category.';
  }

  const rawNum = Number(input.daysInput);
  const isWholeNumber = Number.isFinite(rawNum) && Number.isInteger(rawNum);
  let resultingEarnedLeave = current;
  let daysDelta = 0;

  if (input.mode === 'add') {
    if (!isWholeNumber || rawNum < 1 || rawNum > MAX_EARNED_LEAVE_BONUS) {
      errors.days = `Enter a whole number of days between 1 and ${MAX_EARNED_LEAVE_BONUS}.`;
    } else if (current + rawNum > MAX_EARNED_LEAVE_BONUS) {
      errors.days = `Total earned leave cannot exceed ${MAX_EARNED_LEAVE_BONUS} days (currently ${current}).`;
    } else {
      daysDelta = rawNum;
      resultingEarnedLeave = current + rawNum;
    }
  } else {
    if (!isWholeNumber || rawNum < 0 || rawNum > MAX_EARNED_LEAVE_BONUS) {
      errors.days = `Enter a whole number between 0 and ${MAX_EARNED_LEAVE_BONUS}.`;
    } else if (rawNum === current) {
      errors.days = `New earned leave balance is already ${current} days.`;
    } else {
      resultingEarnedLeave = rawNum;
      daysDelta = rawNum - current;
    }
  }

  const trimmedReason = String(input.reason || '').trim();
  if (trimmedReason.length < 3) {
    errors.reason = 'Please enter a brief reason (minimum 3 characters).';
  } else if (trimmedReason.length > 300) {
    errors.reason = 'Reason must be 300 characters or fewer.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    daysDelta,
    resultingEarnedLeave,
    errors,
  };
}

export function computeLeaveBalances(
  leaves: LeaveApplication[],
  year: number = Number(getIstDateKey().slice(0, 4)),
  quotas: Record<LeaveType, number> = DEFAULT_ANNUAL_LEAVE_QUOTAS
): LeaveBalanceSummary {
  const yearPrefix = `${year}-`;
  const usedMap: Record<LeaveType, number> = { Casual: 0, Sick: 0, Other: 0 };
  const pendingMap: Record<LeaveType, number> = { Casual: 0, Sick: 0, Other: 0 };

  for (const leave of leaves) {
    if (!leave.startDate || !leave.startDate.startsWith(yearPrefix)) continue;
    const type = LEAVE_TYPE_LIST.includes(leave.leaveType) ? leave.leaveType : 'Other';
    const days = Number.isFinite(leave.days) && leave.days > 0 ? leave.days : 0;
    if (leave.status === 'approved') {
      usedMap[type] += days;
    } else if (leave.status === 'pending') {
      pendingMap[type] += days;
    }
  }

  const byType = {} as Record<LeaveType, LeaveTypeBalance>;
  const items: LeaveTypeBalance[] = [];
  let totalAllocated = 0;
  let totalUsed = 0;
  let totalPending = 0;

  for (const type of LEAVE_TYPE_LIST) {
    const allocated = Math.max(0, quotas[type] ?? 0);
    const used = usedMap[type];
    const pending = pendingMap[type];
    const remaining = Math.max(0, allocated - used);
    const entry: LeaveTypeBalance = {
      leaveType: type,
      label: LEAVE_LABELS[type].label,
      shortCode: LEAVE_LABELS[type].shortCode,
      rateLabel: LEAVE_LABELS[type].rateLabel,
      allocated,
      used,
      pending,
      remaining,
    };
    byType[type] = entry;
    items.push(entry);
    totalAllocated += allocated;
    totalUsed += used;
    totalPending += pending;
  }

  return {
    year,
    byType,
    items,
    totalAllocated,
    totalUsed,
    totalPending,
    totalRemaining: Math.max(0, totalAllocated - totalUsed),
  };
}

/* ==================== PAYSLIP CALCULATIONS & HTML EXPORT ==================== */

export interface PayslipAmountParts {
  basicPay: number;
  hra: number;
  allowances: number;
  bonus: number;
  pfDeduction: number;
  taxDeduction: number;
  otherDeductions: number;
}

export interface PayslipTotals {
  grossPay: number;
  totalDeductions: number;
  netPay: number;
}

function safeNonNegativeAmount(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.round(value);
}

export function computePayslipTotals(parts: PayslipAmountParts): PayslipTotals {
  const basicPay = safeNonNegativeAmount(parts.basicPay);
  const hra = safeNonNegativeAmount(parts.hra);
  const allowances = safeNonNegativeAmount(parts.allowances);
  const bonus = safeNonNegativeAmount(parts.bonus);
  const pfDeduction = safeNonNegativeAmount(parts.pfDeduction);
  const taxDeduction = safeNonNegativeAmount(parts.taxDeduction);
  const otherDeductions = safeNonNegativeAmount(parts.otherDeductions);

  const grossPay = basicPay + hra + allowances + bonus;
  const totalDeductions = pfDeduction + taxDeduction + otherDeductions;
  const netPay = Math.max(0, grossPay - totalDeductions);

  return { grossPay, totalDeductions, netPay };
}

export function validatePayslipForm(input: {
  employeeUid: string;
  monthKey: string;
  paymentDate: string;
  basicPay: number;
  hra: number;
  allowances: number;
  bonus: number;
  pfDeduction: number;
  taxDeduction: number;
  otherDeductions: number;
}): { isValid: boolean; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  if (!input.employeeUid.trim()) {
    errors.employeeUid = 'Please select an employee.';
  }
  if (!/^\d{4}-\d{2}$/.test(input.monthKey.trim())) {
    errors.monthKey = 'Select a valid pay month (YYYY-MM).';
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.paymentDate.trim())) {
    errors.paymentDate = 'Please select a valid payment date.';
  }
  if (!Number.isFinite(input.basicPay) || input.basicPay <= 0) {
    errors.basicPay = 'Basic pay must be greater than ₹0.';
  }
  const fields: Array<[string, number]> = [
    ['hra', input.hra],
    ['allowances', input.allowances],
    ['bonus', input.bonus],
    ['pfDeduction', input.pfDeduction],
    ['taxDeduction', input.taxDeduction],
    ['otherDeductions', input.otherDeductions],
  ];
  for (const [key, val] of fields) {
    if (!Number.isFinite(val) || val < 0) {
      errors[key] = 'Amount cannot be negative.';
    }
  }
  const totals = computePayslipTotals(input);
  if (totals.totalDeductions > totals.grossPay) {
    errors.otherDeductions = 'Total deductions cannot exceed gross pay.';
  }
  return { isValid: Object.keys(errors).length === 0, errors };
}

export function formatInrCurrency(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(safe);
}

export function formatMonthKeyLabel(monthKey: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec((monthKey || '').trim());
  if (!match) return monthKey || '—';
  const dt = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 15, 6, 0, 0));
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    month: 'long',
    year: 'numeric',
  }).format(dt);
}

function escapeHtml(raw: string | undefined | null): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildPrintablePayslipHtml(
  payslip: PayslipRecord,
  employee: Pick<EmployeeRecord, 'fullName' | 'employeeId' | 'department' | 'designation' | 'joiningDate' | 'bankName' | 'bankAccountNumber'>,
  company: { siteName: string; address?: string; email?: string }
): string {
  const monthLabel = formatMonthKeyLabel(payslip.monthKey);
  const maskedAccount = employee.bankAccountNumber
    ? maskBankAccountNumber(employee.bankAccountNumber)
    : 'On file with HR';
  const bankLine = employee.bankName
    ? `${escapeHtml(employee.bankName)} (${escapeHtml(maskedAccount)})`
    : escapeHtml(maskedAccount);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Payslip - ${escapeHtml(payslip.employeeId)} - ${escapeHtml(monthLabel)}</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; margin: 0; padding: 32px; background: #ffffff; }
    .sheet { max-width: 780px; margin: 0 auto; border: 1px solid #cbd5e1; border-radius: 12px; overflow: hidden; }
    .header { background: #0f172a; color: #ffffff; padding: 24px 28px; display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; }
    .header h1 { margin: 0; font-size: 20px; font-weight: 800; letter-spacing: -0.02em; }
    .header p { margin: 4px 0 0; font-size: 12px; color: #cbd5e1; }
    .badge { text-align: right; }
    .badge .label { font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: #93c5fd; font-weight: 700; }
    .badge .period { font-size: 18px; font-weight: 800; margin-top: 2px; }
    .meta { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px 24px; padding: 20px 28px; background: #f8fafc; border-bottom: 1px solid #e2e8f0; font-size: 12px; }
    .meta-row { display: flex; justify-content: space-between; gap: 12px; border-bottom: 1px dashed #e2e8f0; padding-bottom: 6px; }
    .meta-key { color: #64748b; font-weight: 600; }
    .meta-val { color: #0f172a; font-weight: 700; text-align: right; }
    .tables { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; padding: 24px 28px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th { text-align: left; font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; color: #475569; padding: 8px 10px; background: #f1f5f9; border-bottom: 1px solid #cbd5e1; }
    th.num, td.num { text-align: right; font-variant-numeric: tabular-nums; }
    td { padding: 9px 10px; border-bottom: 1px solid #f1f5f9; }
    tr.total td { font-weight: 800; background: #f8fafc; border-top: 1px solid #cbd5e1; border-bottom: 1px solid #cbd5e1; }
    .net-box { margin: 0 28px 24px; padding: 18px 22px; background: #ecfdf5; border: 1px solid #6ee7b7; border-radius: 10px; display: flex; justify-content: space-between; align-items: center; }
    .net-label { font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: #065f46; }
    .net-sub { font-size: 11px; color: #047857; margin-top: 2px; }
    .net-val { font-size: 24px; font-weight: 900; color: #064e3b; font-variant-numeric: tabular-nums; }
    .footer { padding: 14px 28px; border-top: 1px solid #e2e8f0; font-size: 11px; color: #64748b; display: flex; justify-content: space-between; gap: 12px; }
    @media print { body { padding: 0; } .sheet { border: none; } }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="header">
      <div>
        <h1>${escapeHtml(company.siteName || 'Dhanexa Technologies')}</h1>
        <p>${escapeHtml(company.address || 'O-Hub, SEZ, Patia, Bhubaneswar, Odisha')}</p>
        ${company.email ? `<p>${escapeHtml(company.email)}</p>` : ''}
      </div>
      <div class="badge">
        <div class="label">Monthly Salary Slip</div>
        <div class="period">${escapeHtml(monthLabel)}</div>
      </div>
    </div>

    <div class="meta">
      <div class="meta-row"><span class="meta-key">Employee Name</span><span class="meta-val">${escapeHtml(payslip.employeeName || employee.fullName)}</span></div>
      <div class="meta-row"><span class="meta-key">Employee ID</span><span class="meta-val">${escapeHtml(payslip.employeeId || employee.employeeId)}</span></div>
      <div class="meta-row"><span class="meta-key">Designation</span><span class="meta-val">${escapeHtml(payslip.designation || employee.designation)}</span></div>
      <div class="meta-row"><span class="meta-key">Department</span><span class="meta-val">${escapeHtml(payslip.department || employee.department)}</span></div>
      <div class="meta-row"><span class="meta-key">Payment Date</span><span class="meta-val">${escapeHtml(payslip.paymentDate ? formatIstShortDate(payslip.paymentDate) : 'End of month')}</span></div>
      <div class="meta-row"><span class="meta-key">Bank / Mode</span><span class="meta-val">${payslip.paymentMode ? escapeHtml(payslip.paymentMode) + ' · ' : ''}${bankLine}</span></div>
    </div>

    <div class="tables">
      <div>
        <table>
          <thead><tr><th>Earnings</th><th class="num">Amount</th></tr></thead>
          <tbody>
            <tr><td>Basic Salary</td><td class="num">${escapeHtml(formatInrCurrency(payslip.basicPay))}</td></tr>
            <tr><td>House Rent Allowance (HRA)</td><td class="num">${escapeHtml(formatInrCurrency(payslip.hra))}</td></tr>
            <tr><td>Special Allowances</td><td class="num">${escapeHtml(formatInrCurrency(payslip.allowances))}</td></tr>
            <tr><td>Bonus / Incentives</td><td class="num">${escapeHtml(formatInrCurrency(payslip.bonus))}</td></tr>
            <tr class="total"><td>Gross Earnings</td><td class="num">${escapeHtml(formatInrCurrency(payslip.grossPay))}</td></tr>
          </tbody>
        </table>
      </div>
      <div>
        <table>
          <thead><tr><th>Deductions</th><th class="num">Amount</th></tr></thead>
          <tbody>
            <tr><td>Provident Fund (PF)</td><td class="num">${escapeHtml(formatInrCurrency(payslip.pfDeduction))}</td></tr>
            <tr><td>Professional / Income Tax</td><td class="num">${escapeHtml(formatInrCurrency(payslip.taxDeduction))}</td></tr>
            <tr><td>Other Deductions</td><td class="num">${escapeHtml(formatInrCurrency(payslip.otherDeductions))}</td></tr>
            <tr><td>&nbsp;</td><td class="num">&nbsp;</td></tr>
            <tr class="total"><td>Total Deductions</td><td class="num">${escapeHtml(formatInrCurrency(payslip.totalDeductions))}</td></tr>
          </tbody>
        </table>
      </div>
    </div>

    <div class="net-box">
      <div>
        <div class="net-label">Net Payable Salary</div>
        <div class="net-sub">${payslip.notes ? escapeHtml(payslip.notes) : 'Credited directly to employee bank account'}</div>
      </div>
      <div class="net-val">${escapeHtml(formatInrCurrency(payslip.netPay))}</div>
    </div>

    <div class="footer">
      <span>System-generated payslip from Dhanexa Employee Portal. No physical signature required.</span>
      <span>Confidential · Employee Copy</span>
    </div>
  </div>
</body>
</html>`;
}

/* ==================== ATTENDANCE CORRECTION VALIDATION ==================== */

export function isValidTime24(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test((value || '').trim());
}

export function validateAttendanceCorrectionForm(input: {
  workDate: string;
  requestedPunchIn: string;
  requestedPunchOut: string;
  reason: string;
}): { isValid: boolean; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.workDate.trim())) {
    errors.workDate = 'Select a valid work date.';
  }
  const punchIn = input.requestedPunchIn.trim();
  const punchOut = input.requestedPunchOut.trim();
  if (!isValidTime24(punchIn)) {
    errors.requestedPunchIn = 'Enter a valid punch-in time (HH:MM).';
  }
  if (punchOut && !isValidTime24(punchOut)) {
    errors.requestedPunchOut = 'Enter a valid punch-out time (HH:MM).';
  }
  if (isValidTime24(punchIn) && isValidTime24(punchOut) && punchOut <= punchIn) {
    errors.requestedPunchOut = 'Punch-out time must be later than punch-in time.';
  }
  const reason = input.reason.trim();
  if (reason.length < 5) {
    errors.reason = 'Please briefly explain the missed or incorrect punch (min 5 characters).';
  } else if (reason.length > 400) {
    errors.reason = 'Reason must be under 400 characters.';
  }
  return { isValid: Object.keys(errors).length === 0, errors };
}

/* ==================== RESIGNATION & EXIT WORKFLOW ==================== */

export const DEFAULT_EXIT_CHECKLIST: ExitChecklist = {
  laptopReturned: false,
  idCardReturned: false,
  accessRevoked: false,
  handoverDone: false,
  noDuesCleared: false,
};

export function validateResignationForm(input: {
  proposedLastWorkingDay: string;
  noticePeriodDays: number;
  reason: string;
  todayDateKey?: string;
}): { isValid: boolean; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const today = input.todayDateKey || getIstDateKey();

  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.proposedLastWorkingDay.trim())) {
    errors.proposedLastWorkingDay = 'Select your proposed last working day.';
  } else if (input.proposedLastWorkingDay.trim() < today) {
    errors.proposedLastWorkingDay = 'Last working day cannot be in the past.';
  }

  if (!Number.isFinite(input.noticePeriodDays) || input.noticePeriodDays < 0 || input.noticePeriodDays > 180) {
    errors.noticePeriodDays = 'Notice period must be between 0 and 180 days.';
  }

  const reason = input.reason.trim();
  if (reason.length < 10) {
    errors.reason = 'Please provide a brief resignation reason (min 10 characters).';
  } else if (reason.length > 1000) {
    errors.reason = 'Reason must be under 1000 characters.';
  }

  return { isValid: Object.keys(errors).length === 0, errors };
}

export function computeNoticePeriodCountdown(
  targetLastWorkingDay: string,
  todayDateKey: string = getIstDateKey()
): { daysRemaining: number; isCompleted: boolean; label: string } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(targetLastWorkingDay) || !/^\d{4}-\d{2}-\d{2}$/.test(todayDateKey)) {
    return { daysRemaining: 0, isCompleted: false, label: 'Not scheduled' };
  }
  const [ty, tm, td] = targetLastWorkingDay.split('-').map(Number);
  const [ny, nm, nd] = todayDateKey.split('-').map(Number);
  const targetMs = Date.UTC(ty, tm - 1, td);
  const todayMs = Date.UTC(ny, nm - 1, nd);
  const diffDays = Math.round((targetMs - todayMs) / 86_400_000);

  if (diffDays <= 0) {
    return { daysRemaining: 0, isCompleted: true, label: 'Last working day reached' };
  }
  return {
    daysRemaining: diffDays,
    isCompleted: false,
    label: `${diffDays} ${diffDays === 1 ? 'day' : 'days'} remaining`,
  };
}

export function computeExitChecklistProgress(checklist: ExitChecklist): {
  completedCount: number;
  totalCount: number;
  percent: number;
} {
  const vals = [
    Boolean(checklist?.laptopReturned),
    Boolean(checklist?.idCardReturned),
    Boolean(checklist?.noDuesCleared),
    Boolean(checklist?.experienceLetterIssued),
  ];
  const completedCount = vals.filter(Boolean).length;
  return {
    completedCount,
    totalCount: vals.length,
    percent: Math.round((completedCount / vals.length) * 100),
  };
}

/**
 * Matches only the 3 withdrawn QA/testing resignation records submitted on 24 Nov 2026
 * for Employee ID 0007 so they are automatically purged from Firestore by HR/Admin and
 * never shown on either the Employee or Admin portal.
 */
export function isLegacyTestResignationRecord(
  req: Pick<ResignationRequest, 'employeeId' | 'submittedDate' | 'status' | 'reason'>
): boolean {
  const empId = (req.employeeId || '').trim();
  const submitted = (req.submittedDate || '').trim();
  const reason = (req.reason || '').trim();
  return (
    empId === '0007' &&
    submitted === '2026-11-24' &&
    req.status === 'withdrawn' &&
    /the company is very high leavel/i.test(reason)
  );
}

/* ==================== PROFILE & BANK UPDATE HELPERS ==================== */

export function maskBankAccountNumber(accountNumber: string | undefined | null): string {
  const clean = (accountNumber || '').replace(/\s+/g, '');
  if (!clean) return 'Not provided';
  if (clean.length <= 4) return clean;
  return `${'•'.repeat(Math.max(4, clean.length - 4))}${clean.slice(-4)}`;
}

export function validateProfileUpdateForm(input: {
  phone?: string;
  address?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  bankAccountHolder?: string;
  bankName?: string;
  bankAccountNumber?: string;
  bankIfsc?: string;
  note: string;
}): { isValid: boolean; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const hasAnyField = Boolean(
    input.phone?.trim() ||
      input.address?.trim() ||
      input.emergencyContactName?.trim() ||
      input.emergencyContactPhone?.trim() ||
      input.bankAccountHolder?.trim() ||
      input.bankName?.trim() ||
      input.bankAccountNumber?.trim() ||
      input.bankIfsc?.trim()
  );

  if (!hasAnyField) {
    errors.form = 'Enter at least one field you want HR to update.';
  }

  if (input.phone?.trim()) {
    const digits = input.phone.replace(/\D/g, '');
    const valid = digits.length === 10 || (digits.length === 12 && digits.startsWith('91'));
    if (!valid) errors.phone = 'Enter a valid 10-digit Indian phone number.';
  }

  if (input.emergencyContactPhone?.trim()) {
    const digits = input.emergencyContactPhone.replace(/\D/g, '');
    const valid = digits.length === 10 || (digits.length === 12 && digits.startsWith('91'));
    if (!valid) errors.emergencyContactPhone = 'Enter a valid 10-digit emergency phone number.';
  }

  if (input.bankIfsc?.trim() && !/^[A-Za-z]{4}0[A-Za-z0-9]{6}$/.test(input.bankIfsc.trim())) {
    errors.bankIfsc = 'Enter a valid 11-character IFSC code (e.g., SBIN0001234).';
  }

  if (input.bankAccountNumber?.trim() && !/^\d{9,18}$/.test(input.bankAccountNumber.replace(/\s+/g, ''))) {
    errors.bankAccountNumber = 'Bank account number must be 9 to 18 digits.';
  }

  if (input.note.trim().length < 3) {
    errors.note = 'Add a short note explaining this update (min 3 characters).';
  }

  return { isValid: Object.keys(errors).length === 0, errors };
}

/* ==================== HOLIDAYS (ODISHA & NATIONAL 2026) ==================== */

export interface SeedHolidayItem {
  date: string;
  name: string;
  type: CompanyHolidayType;
  description: string;
}

export const DEFAULT_COMPANY_HOLIDAYS_2026: SeedHolidayItem[] = [
  { date: '2026-01-26', name: 'Republic Day', type: 'National', description: 'National holiday across India.' },
  { date: '2026-03-04', name: 'Holi', type: 'National', description: 'Festival of colors.' },
  { date: '2026-04-01', name: 'Utkal Divas (Odisha Day)', type: 'State', description: 'Odisha state foundation day.' },
  { date: '2026-04-03', name: 'Good Friday', type: 'Optional', description: 'Optional / restricted holiday.' },
  { date: '2026-04-14', name: 'Maha Vishuba Sankranti / Ambedkar Jayanti', type: 'State', description: 'Odia New Year & Dr. B.R. Ambedkar Jayanti.' },
  { date: '2026-05-01', name: 'May Day / Labour Day', type: 'Company', description: 'International Workers Day.' },
  { date: '2026-07-16', name: 'Rath Yatra', type: 'State', description: 'Odisha state festival holiday.' },
  { date: '2026-08-15', name: 'Independence Day', type: 'National', description: 'National holiday across India.' },
  { date: '2026-09-14', name: 'Ganesh Chaturthi', type: 'State', description: 'Festival holiday.' },
  { date: '2026-10-02', name: 'Gandhi Jayanti', type: 'National', description: 'Birth anniversary of Mahatma Gandhi.' },
  { date: '2026-10-20', name: 'Dussehra (Vijaya Dashami)', type: 'National', description: 'Festival holiday.' },
  { date: '2026-11-08', name: 'Diwali / Deepavali', type: 'National', description: 'Festival of lights.' },
  { date: '2026-12-25', name: 'Christmas Day', type: 'National', description: 'Public holiday.' },
];

export function getHolidayMapForMonth(
  holidays: CompanyHoliday[],
  monthKey: string
): Record<string, CompanyHoliday> {
  const map: Record<string, CompanyHoliday> = {};
  for (const h of holidays) {
    if (h.date && h.date.startsWith(`${monthKey}-`)) {
      map[h.date] = h;
    }
  }
  return map;
}

export function getUpcomingHolidays(
  holidays: CompanyHoliday[],
  todayDateKey: string = getIstDateKey(),
  limitCount: number = 4
): CompanyHoliday[] {
  return [...holidays]
    .filter((h) => h.date >= todayDateKey)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, limitCount);
}

/* ==================== UNIFIED EMPLOYEE NOTIFICATIONS ==================== */

export interface EmployeeNotificationItem {
  id: string;
  kind: 'notice' | 'leave' | 'correction' | 'payslip' | 'document' | 'resignation' | 'profile';
  title: string;
  detail: string;
  timestamp: string;
  unread: boolean;
  targetTab: 'home' | 'attendance' | 'leave' | 'payslips' | 'notices' | 'resignation' | 'profile';
}

export function buildEmployeeNotifications(input: {
  leaves: LeaveApplication[];
  corrections: AttendanceCorrectionRequest[];
  payslips: PayslipRecord[];
  documents: EmployeeDocumentRecord[];
  notices: CompanyNotice[];
  readNoticeIds: Set<string>;
  resignations: ResignationRequest[];
  profileRequests: ProfileUpdateRequest[];
}): { items: EmployeeNotificationItem[]; unreadCount: number } {
  const items: EmployeeNotificationItem[] = [];

  for (const notice of input.notices) {
    const unread = !input.readNoticeIds.has(notice.id);
    items.push({
      id: `notice-${notice.id}`,
      kind: 'notice',
      title: notice.title,
      detail: `${notice.category}${notice.priority === 'urgent' ? ' · Urgent' : ''}`,
      timestamp: notice.publishedAt || notice.createdAt,
      unread,
      targetTab: 'notices',
    });
  }

  for (const leave of input.leaves) {
    if (leave.status === 'approved' || leave.status === 'rejected') {
      items.push({
        id: `leave-${leave.id}`,
        kind: 'leave',
        title: `${leave.leaveType} Leave ${leave.status === 'approved' ? 'Approved' : 'Rejected'}`,
        detail: `${formatIstShortDate(leave.startDate)} · ${leave.days} ${leave.days === 1 ? 'day' : 'days'}`,
        timestamp: leave.reviewedAt || leave.updatedAt,
        unread: false,
        targetTab: 'leave',
      });
    }
  }

  for (const corr of input.corrections) {
    if (corr.status === 'approved' || corr.status === 'rejected') {
      items.push({
        id: `corr-${corr.id}`,
        kind: 'correction',
        title: `Attendance Correction ${corr.status === 'approved' ? 'Approved' : 'Rejected'}`,
        detail: `${formatIstShortDate(corr.workDate)} (${corr.requestedPunchIn}${corr.requestedPunchOut ? ` – ${corr.requestedPunchOut}` : ''})`,
        timestamp: corr.reviewedAt || corr.updatedAt,
        unread: false,
        targetTab: 'attendance',
      });
    }
  }

  for (const slip of input.payslips.slice(0, 3)) {
    items.push({
      id: `payslip-${slip.id}`,
      kind: 'payslip',
      title: `Payslip Ready · ${formatMonthKeyLabel(slip.monthKey)}`,
      detail: `Net Pay ${formatInrCurrency(slip.netPay)}`,
      timestamp: slip.updatedAt || slip.createdAt,
      unread: false,
      targetTab: 'payslips',
    });
  }

  for (const docItem of input.documents.slice(0, 3)) {
    items.push({
      id: `doc-${docItem.id}`,
      kind: 'document',
      title: `${docItem.category} Uploaded`,
      detail: docItem.title,
      timestamp: docItem.uploadedAt || docItem.createdAt,
      unread: false,
      targetTab: 'payslips',
    });
  }

  for (const res of input.resignations) {
    if (!res.archived && res.status !== 'withdrawn') {
      items.push({
        id: `res-${res.id}`,
        kind: 'resignation',
        title: `Resignation Status: ${res.status.replace(/_/g, ' ')}`,
        detail: `LWD ${formatIstShortDate(res.approvedLastWorkingDay || res.proposedLastWorkingDay)}`,
        timestamp: res.updatedAt || res.createdAt,
        unread: false,
        targetTab: 'resignation',
      });
    }
  }

  for (const req of input.profileRequests) {
    if (req.status === 'approved' || req.status === 'rejected') {
      items.push({
        id: `prof-${req.id}`,
        kind: 'profile',
        title: `Profile Update ${req.status === 'approved' ? 'Approved' : 'Rejected'}`,
        detail: req.reviewNote || req.note,
        timestamp: req.reviewedAt || req.updatedAt,
        unread: false,
        targetTab: 'profile',
      });
    }
  }

  items.sort((a, b) => {
    if (a.unread !== b.unread) return a.unread ? -1 : 1;
    return (b.timestamp || '').localeCompare(a.timestamp || '');
  });

  const unreadCount = items.filter((item) => item.unread).length;
  return { items: items.slice(0, 12), unreadCount };
}

/* ==================== NOTICE ATTACHMENTS (IMAGE / PDF) ==================== */

export const MAX_NOTICE_ATTACHMENT_BYTES = 5 * 1024 * 1024; // 5 MB
export const NOTICE_ATTACHMENT_CHUNK_CHARS = 450_000;

export const ALLOWED_NOTICE_IMAGE_MIMES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
] as const;

export const ALLOWED_NOTICE_MIME_TYPES = [
  ...ALLOWED_NOTICE_IMAGE_MIMES,
  'application/pdf',
] as const;

const EXT_TO_MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  pdf: 'application/pdf',
};

const MIME_TO_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'application/pdf': 'pdf',
};

export type NoticeAttachmentCheckResult =
  | {
      valid: true;
      kind: NoticeAttachmentKind;
      mimeType: string;
      sanitizedName: string;
    }
  | {
      valid: false;
      error: string;
    };

export function classifyNoticeAttachment(file: {
  name: string;
  type?: string;
  size?: number;
}): NoticeAttachmentCheckResult {
  const rawName = (file.name || '').trim();
  const extMatch = /\.([a-zA-Z0-9]+)$/.exec(rawName);
  const ext = extMatch ? extMatch[1].toLowerCase() : '';
  const rawMime = (file.type || '').trim().toLowerCase();
  const normalizedMime =
    rawMime === 'image/jpg'
      ? 'image/jpeg'
      : (ALLOWED_NOTICE_MIME_TYPES as readonly string[]).includes(rawMime)
      ? rawMime
      : EXT_TO_MIME[ext] || '';

  if (!normalizedMime) {
    return {
      valid: false,
      error: 'Only Image (PNG, JPG, WEBP, GIF) and PDF files are supported for company notices.',
    };
  }

  const size = typeof file.size === 'number' ? file.size : 0;
  if (size <= 0) {
    return { valid: false, error: 'Selected file appears to be empty.' };
  }
  if (size > MAX_NOTICE_ATTACHMENT_BYTES) {
    return {
      valid: false,
      error: 'File size exceeds the 5 MB limit. Please upload a smaller Image or PDF.',
    };
  }

  const kind: NoticeAttachmentKind = normalizedMime === 'application/pdf' ? 'pdf' : 'image';
  const expectedExt = MIME_TO_EXT[normalizedMime] || (kind === 'pdf' ? 'pdf' : 'png');
  const baseSafe = rawName
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-zA-Z0-9._-\s]/g, '')
    .trim()
    .replace(/\s+/g, '_')
    .slice(0, 100);
  const finalExt = ext && EXT_TO_MIME[ext] === normalizedMime ? ext : expectedExt;
  const sanitizedName = `${baseSafe || `notice_${kind}`}.${finalExt}`;

  return {
    valid: true,
    kind,
    mimeType: normalizedMime,
    sanitizedName,
  };
}

export function detectNoticeAttachmentKind(input: {
  attachmentKind?: NoticeAttachmentKind;
  attachmentMimeType?: string;
  attachmentName?: string;
  attachmentUrl?: string;
}): NoticeAttachmentKind {
  if (input.attachmentKind === 'pdf' || input.attachmentKind === 'image') {
    return input.attachmentKind;
  }
  const mime = (input.attachmentMimeType || '').toLowerCase();
  if (mime === 'application/pdf') return 'pdf';
  if (mime.startsWith('image/')) return 'image';
  const probe = `${input.attachmentName || ''} ${input.attachmentUrl || ''}`.toLowerCase();
  if (/\.pdf(\?|$|\s)/i.test(probe)) return 'pdf';
  return 'image';
}

export function resolveNoticeDownloadFilename(input: {
  attachmentName?: string;
  attachmentMimeType?: string;
  attachmentKind?: NoticeAttachmentKind;
  attachmentUrl?: string;
  noticeTitle?: string;
}): string {
  const kind = detectNoticeAttachmentKind(input);
  const mime = (input.attachmentMimeType || '').toLowerCase();
  const preferredExt =
    kind === 'pdf'
      ? 'pdf'
      : MIME_TO_EXT[mime] ||
        (() => {
          const m = /\.([a-zA-Z0-9]+)(?:\?.*)?$/.exec(
            (input.attachmentName || input.attachmentUrl || '').trim()
          );
          const ext = m ? m[1].toLowerCase() : '';
          return ext && EXT_TO_MIME[ext] && ext !== 'pdf' ? ext : 'png';
        })();

  const rawName = (input.attachmentName || '').trim();
  if (rawName) {
    const cleaned = rawName.replace(/[^a-zA-Z0-9._-\s]/g, '').trim().replace(/\s+/g, '_');
    const extMatch = /\.([a-zA-Z0-9]+)$/.exec(cleaned);
    if (extMatch) {
      const currentExt = extMatch[1].toLowerCase();
      if (kind === 'pdf' && currentExt === 'pdf') return cleaned;
      if (kind === 'image' && currentExt !== 'pdf' && EXT_TO_MIME[currentExt]) return cleaned;
    }
    const stem = cleaned.replace(/\.[^.]+$/, '') || 'company_notice';
    return `${stem}.${preferredExt}`;
  }

  const titleStem = (input.noticeTitle || 'company_notice')
    .replace(/[^a-zA-Z0-9._-\s]/g, '')
    .trim()
    .replace(/\s+/g, '_')
    .slice(0, 60);
  return `${titleStem || 'company_notice'}.${preferredExt}`;
}

export function splitBase64IntoChunks(
  base64: string,
  chunkSize: number = NOTICE_ATTACHMENT_CHUNK_CHARS
): string[] {
  if (!base64) return [];
  const safeSize = Math.max(10_000, chunkSize);
  const chunks: string[] = [];
  for (let i = 0; i < base64.length; i += safeSize) {
    chunks.push(base64.slice(i, i + safeSize));
  }
  return chunks;
}

export function formatFileSizeBytes(bytes?: number): string {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/* ==================== EMPLOYEE DOCUMENT FILES (FIRESTORE) ==================== */

export const MAX_EMPLOYEE_DOC_BYTES = 5 * 1024 * 1024; // 5 MB
export const IMAGE_OPTIMIZE_THRESHOLD_BYTES = 360 * 1024; // 360 KB — optimize large scans/photos into a single inline Firestore doc

export function classifyEmployeeDocumentFile(file: {
  name: string;
  type?: string;
  size?: number;
}): NoticeAttachmentCheckResult {
  const rawName = (file.name || '').trim();
  const extMatch = /\.([a-zA-Z0-9]+)$/.exec(rawName);
  const ext = extMatch ? extMatch[1].toLowerCase() : '';
  const rawMime = (file.type || '').trim().toLowerCase();
  const normalizedMime =
    rawMime === 'image/jpg'
      ? 'image/jpeg'
      : (ALLOWED_NOTICE_MIME_TYPES as readonly string[]).includes(rawMime)
      ? rawMime
      : EXT_TO_MIME[ext] || '';

  if (!normalizedMime) {
    return {
      valid: false,
      error: 'Only PDF and Image files (PNG, JPG, WEBP, GIF) are supported for official employee documents.',
    };
  }

  const size = typeof file.size === 'number' ? file.size : 0;
  if (size <= 0) {
    return { valid: false, error: 'Selected file appears to be empty.' };
  }
  if (size > MAX_EMPLOYEE_DOC_BYTES) {
    return {
      valid: false,
      error: 'File exceeds the 5 MB limit. Please compress the PDF or choose a smaller file.',
    };
  }

  const kind: NoticeAttachmentKind = normalizedMime === 'application/pdf' ? 'pdf' : 'image';
  const expectedExt = MIME_TO_EXT[normalizedMime] || (kind === 'pdf' ? 'pdf' : 'png');
  const baseSafe = rawName
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-zA-Z0-9._-\s]/g, '')
    .trim()
    .replace(/\s+/g, '_')
    .slice(0, 100);
  const finalExt = ext && EXT_TO_MIME[ext] === normalizedMime ? ext : expectedExt;
  const sanitizedName = `${baseSafe || `employee_doc_${kind}`}.${finalExt}`;

  return {
    valid: true,
    kind,
    mimeType: normalizedMime,
    sanitizedName,
  };
}

export function detectEmployeeDocumentKind(doc: {
  fileKind?: NoticeAttachmentKind;
  fileMimeType?: string;
  fileName?: string;
  fileUrl?: string;
}): NoticeAttachmentKind {
  return detectNoticeAttachmentKind({
    attachmentKind: doc.fileKind,
    attachmentMimeType: doc.fileMimeType,
    attachmentName: doc.fileName,
    attachmentUrl: doc.fileUrl,
  });
}

export function resolveEmployeeDocumentDownloadFilename(doc: {
  fileName?: string;
  fileMimeType?: string;
  fileKind?: NoticeAttachmentKind;
  fileUrl?: string;
  title?: string;
}): string {
  return resolveNoticeDownloadFilename({
    attachmentName: doc.fileName,
    attachmentMimeType: doc.fileMimeType,
    attachmentKind: doc.fileKind,
    attachmentUrl: doc.fileUrl,
    noticeTitle: doc.title || 'employee_document',
  });
}

export function shouldOptimizeImageBeforeUpload(mimeType: string, sizeBytes: number): boolean {
  const normalized = (mimeType || '').toLowerCase();
  if (normalized === 'image/gif' || normalized === 'application/pdf') return false;
  if (!normalized.startsWith('image/')) return false;
  return Number.isFinite(sizeBytes) && sizeBytes > IMAGE_OPTIMIZE_THRESHOLD_BYTES;
}

export function computeUploadProgressPercent(completed: number, total: number): number {
  if (!Number.isFinite(total) || total <= 0) return 0;
  const ratio = Math.max(0, Math.min(1, (Number.isFinite(completed) ? completed : 0) / total));
  return Math.round(ratio * 100);
}

export function isValidExternalDocumentUrl(rawUrl: string): boolean {
  const trimmed = (rawUrl || '').trim();
  if (trimmed.length < 8 || trimmed.length > 1500) return false;
  return /^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(trimmed);
}

/* ==================== DAILY WORK REPORT VALIDATION ==================== */

export function validateDailyReportForm(input: {
  reportDate: string;
  summary: string;
  blockers?: string;
  nextPlan?: string;
  hoursWorked: number;
}): { isValid: boolean; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  if (!/^\d{4}-\d{2}-\d{2}$/.test((input.reportDate || '').trim())) {
    errors.reportDate = 'Select a valid report date.';
  }
  const summary = (input.summary || '').trim();
  if (summary.length < 5) {
    errors.summary = 'Please describe today’s completed tasks (at least 5 characters).';
  } else if (summary.length > 1500) {
    errors.summary = 'Summary must be under 1500 characters.';
  }
  if ((input.blockers || '').trim().length > 600) {
    errors.blockers = 'Blockers note must be under 600 characters.';
  }
  if ((input.nextPlan || '').trim().length > 600) {
    errors.nextPlan = 'Next day plan must be under 600 characters.';
  }
  if (!Number.isFinite(input.hoursWorked) || input.hoursWorked < 0 || input.hoursWorked > 24) {
    errors.hoursWorked = 'Hours worked must be between 0 and 24.';
  }
  return { isValid: Object.keys(errors).length === 0, errors };
}
