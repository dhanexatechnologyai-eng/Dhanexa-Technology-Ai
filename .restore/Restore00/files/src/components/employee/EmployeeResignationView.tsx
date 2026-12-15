import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CalendarClock,
  Check,
  CheckCircle2,
  Circle,
  DoorOpen,
  Download,
  FileText,
  History,
  Loader2,
  Send,
  Undo2,
  XCircle,
} from 'lucide-react';
import {
  CanonicalResignationStatus,
  HrNotificationRecord,
  ResignationReasonCategory,
  ResignationRequest,
} from '../../types/index.ts';
import { computeNoticePeriodCountdown } from '../../utils/employeePortalLogic.ts';
import {
  addDaysToDateKey,
  canEmployeeWithdrawStatus,
  CLEARANCE_ITEMS,
  computeClearanceProgress,
  getReasonCategoryLabel,
  isActiveResignationStatus,
  normalizeExitChecklist,
  normalizeResignationStatus,
  RESIGNATION_REASON_CATEGORIES,
  RESIGNATION_STATUS_LABELS,
  validateResignationSubmission,
} from '../../utils/resignationWorkflowLogic.ts';
import { formatIstShortDate, getIstDateKey } from '../../utils/hrLogic.ts';
import { HrErrorState, HrSkeletonCards } from './EmployeeSharedUi.tsx';

interface EmployeeResignationViewProps {
  resignations: ResignationRequest[];
  hrNotifications?: HrNotificationRecord[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onMarkHrNotificationRead?: (notifId: string) => Promise<void>;
  onSubmitResignation: (input: {
    reasonCategory: ResignationReasonCategory;
    proposedLastWorkingDay: string;
    reason: string;
  }) => Promise<void>;
  onWithdrawResignation: (
    reqId: string,
    expectedUpdatedAt?: string,
    withdrawnNote?: string
  ) => Promise<void>;
  onDownloadLetter: (meta: {
    fileId?: string;
    fileUrl?: string;
    fileName?: string;
    title: string;
  }) => Promise<void>;
}

const PROGRESS_STEPS: Array<{ key: CanonicalResignationStatus; label: string }> = [
  { key: 'submitted', label: 'Submitted' },
  { key: 'under_review', label: 'Under Review' },
  { key: 'notice_period', label: 'Notice Period' },
  { key: 'completed', label: 'Completed' },
];

function getStepIndex(status: CanonicalResignationStatus): number {
  return PROGRESS_STEPS.findIndex((s) => s.key === status);
}

function closedBadgeClasses(status: CanonicalResignationStatus): string {
  if (status === 'completed') {
    return 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300';
  }
  if (status === 'rejected') {
    return 'bg-rose-500/15 border-rose-500/35 text-rose-300';
  }
  return 'bg-slate-500/15 border-slate-500/35 text-slate-300';
}

export const EmployeeResignationView: React.FC<EmployeeResignationViewProps> = ({
  resignations,
  hrNotifications = [],
  loading,
  error,
  onRetry,
  onMarkHrNotificationRead,
  onSubmitResignation,
  onWithdrawResignation,
  onDownloadLetter,
}) => {
  const todayIst = getIstDateKey();

  // Submit form state (notice period is default 30 days, editable by HR only)
  const [reasonCategory, setReasonCategory] =
    useState<ResignationReasonCategory>('better_opportunity');
  const [proposedLastWorkingDay, setProposedLastWorkingDay] = useState<string>(() =>
    addDaysToDateKey(todayIst, 30)
  );
  const [reason, setReason] = useState<string>('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [confirmSubmit, setConfirmSubmit] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);

  // Withdraw inline confirmation state
  const [confirmWithdraw, setConfirmWithdraw] = useState<boolean>(false);
  const [withdrawNote, setWithdrawNote] = useState<string>('');
  const [withdrawing, setWithdrawing] = useState<boolean>(false);

  // Letter download busy state
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);

  // Active resignation = submitted | under_review | notice_period (non-archived)
  const activeResignation = useMemo(
    () =>
      resignations.find((r) => !r.archived && isActiveResignationStatus(r.status)) || null,
    [resignations]
  );

  // Past / closed resignations = completed | rejected | withdrawn (non-archived)
  const pastResignations = useMemo(
    () =>
      resignations.filter((r) => !r.archived && r.id !== activeResignation?.id),
    [resignations, activeResignation]
  );

  const unreadNotifs = useMemo(
    () => hrNotifications.filter((n) => !n.read),
    [hrNotifications]
  );

  const handleRequestSubmitConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateResignationSubmission({
      reasonCategory,
      reason,
      proposedLastWorkingDay,
      existingResignations: resignations,
      todayDateKey: todayIst,
    });
    if (!check.isValid) {
      setFieldErrors(check.errors);
      setConfirmSubmit(false);
      return;
    }
    setFieldErrors({});
    setConfirmSubmit(true);
  };

  const handleConfirmedSubmit = async () => {
    setSubmitting(true);
    try {
      await onSubmitResignation({
        reasonCategory,
        proposedLastWorkingDay,
        reason: reason.trim(),
      });
      setReason('');
      setConfirmSubmit(false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleWithdraw = async () => {
    if (!activeResignation) return;
    setWithdrawing(true);
    try {
      await onWithdrawResignation(
        activeResignation.id,
        activeResignation.updatedAt,
        withdrawNote.trim()
      );
      setConfirmWithdraw(false);
      setWithdrawNote('');
    } finally {
      setWithdrawing(false);
    }
  };

  const handleDownload = async (
    key: string,
    meta: { fileId?: string; fileUrl?: string; fileName?: string; title: string }
  ) => {
    setDownloadingKey(key);
    try {
      await onDownloadLetter(meta);
    } finally {
      setDownloadingKey(null);
    }
  };

  if (loading) return <HrSkeletonCards count={2} />;
  if (error) return <HrErrorState message={error} onRetry={onRetry} />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-white">
          Resignation &amp; Exit
        </h1>
        <p className="text-xs text-slate-400 mt-1">
          Submit a formal resignation request, track notice period progress, view clearance status,
          and download exit letters.
        </p>
      </div>

      {/* Unread HR Resignation Notifications */}
      {unreadNotifs.length > 0 && (
        <section className="rounded-2xl bg-blue-950/35 border border-blue-500/35 p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-blue-300 inline-flex items-center gap-1.5">
              <Bell className="w-3.5 h-3.5" />
              <span>HR Resignation Updates ({unreadNotifs.length})</span>
            </h2>
          </div>
          <div className="space-y-2">
            {unreadNotifs.slice(0, 4).map((notif) => (
              <div
                key={notif.id}
                className="rounded-xl bg-slate-900/90 border border-slate-800 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="space-y-0.5 min-w-0">
                  <p className="font-bold text-white">{notif.title}</p>
                  <p className="text-slate-300 leading-relaxed">{notif.message}</p>
                </div>
                {onMarkHrNotificationRead && (
                  <button
                    type="button"
                    onClick={() => onMarkHrNotificationRead(notif.id)}
                    className="self-start sm:self-center shrink-0 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Check className="w-3 h-3 text-emerald-400" />
                    <span>Mark read</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Active Resignation View OR Submit Form (never both simultaneously) */}
      {activeResignation ? (
        (() => {
          const activeStatus = normalizeResignationStatus(activeResignation.status);
          const currentIdx = getStepIndex(activeStatus);
          const canWithdraw = canEmployeeWithdrawStatus(activeStatus);
          const targetDate =
            activeResignation.approvedLastWorkingDay ||
            activeResignation.proposedLastWorkingDay;
          const countdown = computeNoticePeriodCountdown(targetDate, todayIst);
          const clearance = normalizeExitChecklist(activeResignation.exitChecklist);
          const progress = computeClearanceProgress(clearance);
          const publicHistory = [...(activeResignation.statusHistory || [])].reverse();

          return (
            <div className="space-y-5">
              <section className="rounded-2xl bg-slate-900 border border-slate-800 p-5 sm:p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-blue-400">
                      Active Resignation Request
                    </span>
                    <div className="flex items-center gap-2 flex-wrap mt-1">
                      <h2 className="text-lg font-extrabold text-white">
                        Status: {RESIGNATION_STATUS_LABELS[activeStatus]}
                      </h2>
                      <span className="px-2.5 py-0.5 rounded-full bg-slate-950 border border-slate-800 text-[11px] font-semibold text-slate-300">
                        {getReasonCategoryLabel(activeResignation.reasonCategory)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-1">
                      Submitted on {formatIstShortDate(activeResignation.submittedDate)} · Notice
                      Period{' '}
                      <strong className="text-slate-200 tabular-nums">
                        {activeResignation.noticePeriodDays} days
                      </strong>
                    </p>
                  </div>

                  {canWithdraw && !confirmWithdraw && (
                    <button
                      type="button"
                      data-testid="employee-withdraw-resignation-btn"
                      onClick={() => setConfirmWithdraw(true)}
                      className="self-start inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 cursor-pointer whitespace-nowrap"
                    >
                      <Undo2 className="w-3.5 h-3.5 text-amber-400" />
                      <span>Withdraw Resignation</span>
                    </button>
                  )}
                </div>

                {/* Withdraw Confirmation Panel */}
                {confirmWithdraw && (
                  <div className="rounded-xl bg-amber-950/35 border border-amber-500/35 p-4 space-y-3 text-xs">
                    <p className="text-amber-200 font-semibold">
                      Confirm withdrawing your resignation request? HR will be notified immediately.
                    </p>
                    <input
                      type="text"
                      maxLength={400}
                      value={withdrawNote}
                      onChange={(e) => setWithdrawNote(e.target.value)}
                      placeholder="Optional note for HR (e.g., Decided to continue with the team)..."
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        disabled={withdrawing}
                        onClick={() => {
                          setConfirmWithdraw(false);
                          setWithdrawNote('');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-200 font-semibold cursor-pointer"
                      >
                        Keep Active
                      </button>
                      <button
                        type="button"
                        disabled={withdrawing}
                        data-testid="employee-confirm-withdraw-btn"
                        onClick={handleWithdraw}
                        className="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-60 text-white font-bold cursor-pointer inline-flex items-center gap-1.5"
                      >
                        {withdrawing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        <span>{withdrawing ? 'Withdrawing...' : 'Yes, Withdraw Resignation'}</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* 4-Step Canonical Progress Tracker */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {PROGRESS_STEPS.map((step, idx) => {
                    const done = currentIdx >= idx;
                    const isCurrent = currentIdx === idx;
                    return (
                      <div
                        key={step.key}
                        className={`rounded-xl border px-3 py-2.5 text-center ${
                          isCurrent
                            ? 'bg-blue-500/15 border-blue-500/45 text-blue-300'
                            : done
                            ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-300'
                            : 'bg-slate-950 border-slate-800 text-slate-500'
                        }`}
                      >
                        <p className="text-[10px] font-bold uppercase tracking-wider tabular-nums">
                          Step {idx + 1}
                        </p>
                        <p className="text-xs font-bold mt-0.5">{step.label}</p>
                      </div>
                    );
                  })}
                </div>

                {/* Dates & Countdown */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-xl bg-slate-950 border border-slate-800 p-4">
                    <p className="text-[11px] font-medium text-slate-400">
                      {activeStatus === 'notice_period' && activeResignation.approvedLastWorkingDay
                        ? 'Approved Last Working Day'
                        : 'Proposed Last Working Day'}
                    </p>
                    <p className="text-lg font-extrabold text-white mt-1 tabular-nums">
                      {formatIstShortDate(targetDate)}
                    </p>
                    {activeStatus !== 'notice_period' && (
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Final LWD will be confirmed by HR upon acceptance.
                      </p>
                    )}
                  </div>
                  <div className="rounded-xl bg-slate-950 border border-slate-800 p-4 flex items-center justify-between">
                    <div>
                      <p className="text-[11px] font-medium text-slate-400">
                        {activeStatus === 'notice_period'
                          ? 'Days Remaining in Notice Period'
                          : 'Target Timeline'}
                      </p>
                      <p className="text-lg font-extrabold text-blue-400 mt-1 tabular-nums">
                        {countdown.label}
                      </p>
                    </div>
                    <CalendarClock className="w-6 h-6 text-blue-400 shrink-0" />
                  </div>
                </div>

                {/* Submitted Reason */}
                <div className="rounded-xl bg-slate-950 border border-slate-800 p-4 space-y-1">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Your Submitted Reason
                  </p>
                  <p className="text-xs text-slate-200 leading-relaxed whitespace-pre-line">
                    {activeResignation.reason}
                  </p>
                </div>

                {/* HR Remarks (Visible to Employee; internalNotes never loaded or exposed) */}
                {activeResignation.hrRemarks && (
                  <div className="rounded-xl bg-blue-500/10 border border-blue-500/30 p-4 space-y-1">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-blue-300">
                      HR Remarks
                    </p>
                    <p className="text-xs text-slate-200 leading-relaxed whitespace-pre-line">
                      {activeResignation.hrRemarks}
                    </p>
                  </div>
                )}

                {/* Status History (Date & Status Only — no internal notes) */}
                {publicHistory.length > 0 && (
                  <div className="rounded-xl bg-slate-950 border border-slate-800 p-4 space-y-2.5">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 inline-flex items-center gap-1.5">
                      <History className="w-3.5 h-3.5" />
                      <span>Status History</span>
                    </p>
                    <div className="space-y-1.5">
                      {publicHistory.map((entry, idx) => (
                        <div
                          key={`${entry.at}-${idx}`}
                          className="flex items-center justify-between gap-2 text-xs py-1 border-b border-slate-800/70 last:border-b-0"
                        >
                          <span className="font-semibold text-slate-200">
                            {RESIGNATION_STATUS_LABELS[normalizeResignationStatus(entry.to)]}
                          </span>
                          <span className="text-slate-400 tabular-nums">
                            {entry.at && /^\d{4}-\d{2}-\d{2}/.test(entry.at)
                              ? formatIstShortDate(entry.at.slice(0, 10))
                              : '—'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>

              {/* Read-Only 5-Item Exit Clearance Checklist (Shown during Notice Period) */}
              {activeStatus === 'notice_period' && (
                <section className="rounded-2xl bg-slate-900 border border-slate-800 p-5 sm:p-6 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-white">Exit Clearance Checklist</h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Read-only checklist updated by HR as each exit step is verified.
                      </p>
                    </div>
                    <span className="text-xs font-extrabold text-emerald-400 tabular-nums">
                      {progress.completedCount}/{progress.totalCount} ({progress.percent}%)
                    </span>
                  </div>

                  <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 transition-all duration-300"
                      style={{ width: `${progress.percent}%` }}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {CLEARANCE_ITEMS.map((item) => {
                      const done = clearance[item.key];
                      return (
                        <div
                          key={item.key}
                          className={`rounded-xl border px-3.5 py-2.5 flex items-center gap-2.5 text-xs font-semibold ${
                            done
                              ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-300'
                              : 'bg-slate-950 border-slate-800 text-slate-300'
                          }`}
                        >
                          {done ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                          ) : (
                            <Circle className="w-4 h-4 text-slate-500 shrink-0" />
                          )}
                          <span>{item.label}</span>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}
            </div>
          );
        })()
      ) : (
        <form
          onSubmit={handleRequestSubmitConfirm}
          noValidate
          className="rounded-2xl bg-slate-900 border border-slate-800 p-5 sm:p-6 space-y-5"
        >
          <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-4 flex items-start gap-3 text-xs text-amber-200">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Submitting a resignation formally notifies HR and starts the exit review process. The
              standard notice period is <strong>30 days</strong> (HR can adjust it during review).
              You can withdraw your request while it is Submitted, Under Review, or in Notice
              Period.
            </p>
          </div>

          {fieldErrors.active && (
            <div className="rounded-xl bg-rose-950/50 border border-rose-500/40 px-4 py-3 text-xs text-rose-200">
              {fieldErrors.active}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="resign-category"
                className="block text-xs font-semibold text-slate-300 mb-1.5"
              >
                Reason Category
              </label>
              <select
                id="resign-category"
                value={reasonCategory}
                onChange={(e) => setReasonCategory(e.target.value as ResignationReasonCategory)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white focus:outline-none focus:ring-2 focus:ring-blue-500/50"
              >
                {RESIGNATION_REASON_CATEGORIES.map((cat) => (
                  <option key={cat.value} value={cat.value}>
                    {cat.label}
                  </option>
                ))}
              </select>
              {fieldErrors.reasonCategory && (
                <p className="text-xs text-rose-400 mt-1">{fieldErrors.reasonCategory}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="resign-lwd"
                className="block text-xs font-semibold text-slate-300 mb-1.5"
              >
                Proposed Last Working Day
              </label>
              <input
                id="resign-lwd"
                type="date"
                min={todayIst}
                value={proposedLastWorkingDay}
                onChange={(e) => setProposedLastWorkingDay(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white focus:outline-none focus:ring-2 focus:ring-blue-500/50"
              />
              <p className="text-[11px] text-slate-400 mt-1">
                Defaulted to 30 days from today · Notice period is finalized by HR
              </p>
              {fieldErrors.proposedLastWorkingDay && (
                <p className="text-xs text-rose-400 mt-1">{fieldErrors.proposedLastWorkingDay}</p>
              )}
            </div>
          </div>

          <div>
            <label
              htmlFor="resign-reason"
              className="block text-xs font-semibold text-slate-300 mb-1.5"
            >
              Reason Details
            </label>
            <textarea
              id="resign-reason"
              rows={4}
              maxLength={1000}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Please share your reason and any handover notes for the HR team..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/50 resize-none"
            />
            <div className="flex items-center justify-between mt-1">
              {fieldErrors.reason ? (
                <p className="text-xs text-rose-400">{fieldErrors.reason}</p>
              ) : (
                <span className="text-[11px] text-slate-400">Minimum 10 characters required</span>
              )}
              <span className="text-[11px] text-slate-500 tabular-nums">{reason.length}/1000</span>
            </div>
          </div>

          {confirmSubmit ? (
            <div className="rounded-xl bg-rose-950/35 border border-rose-500/40 p-4 space-y-3 text-xs">
              <p className="font-bold text-rose-200">
                Confirm Formal Resignation Submission
              </p>
              <p className="text-slate-300 leading-relaxed">
                Category: <strong className="text-white">{getReasonCategoryLabel(reasonCategory)}</strong>{' '}
                · Proposed LWD:{' '}
                <strong className="text-white">{formatIstShortDate(proposedLastWorkingDay)}</strong>
              </p>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setConfirmSubmit(false)}
                  className="px-3.5 py-2 rounded-xl bg-slate-800 text-slate-200 font-semibold cursor-pointer"
                >
                  Review Form
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  data-testid="employee-confirm-submit-resignation-btn"
                  onClick={handleConfirmedSubmit}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  <span>{submitting ? 'Submitting...' : 'Confirm & Submit Resignation'}</span>
                </button>
              </div>
            </div>
          ) : (
            <button
              type="submit"
              disabled={submitting}
              data-testid="employee-submit-resignation-btn"
              className="w-full sm:w-auto px-6 py-3 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>Submit Resignation</span>
            </button>
          )}
        </form>
      )}

      {/* Past & Closed Resignations (Completed with Letters, Rejected with Reason, Withdrawn) */}
      {pastResignations.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <DoorOpen className="w-4 h-4 text-slate-400" />
            <span>Past Resignation Requests</span>
          </h2>
          <div className="space-y-3">
            {pastResignations.map((req) => {
              const st = normalizeResignationStatus(req.status);
              const withdrawnDate = req.updatedAt
                ? formatIstShortDate(req.updatedAt.slice(0, 10))
                : formatIstShortDate(req.submittedDate);
              const hasRelieving = Boolean(req.relievingLetterFileId || req.relievingLetterUrl);
              const hasExperience = Boolean(req.experienceLetterFileId || req.experienceLetterUrl);

              return (
                <div
                  key={req.id}
                  className="rounded-2xl bg-slate-900 border border-slate-800 p-4 sm:p-5 space-y-3 text-xs"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${closedBadgeClasses(
                          st
                        )}`}
                      >
                        {RESIGNATION_STATUS_LABELS[st]}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-slate-950 border border-slate-800 text-[11px] text-slate-300">
                        {getReasonCategoryLabel(req.reasonCategory)}
                      </span>
                      <span className="text-slate-400">
                        Submitted {formatIstShortDate(req.submittedDate)}
                      </span>
                    </div>
                    <span className="text-slate-300 tabular-nums shrink-0">
                      LWD:{' '}
                      <strong className="text-white">
                        {formatIstShortDate(
                          req.approvedLastWorkingDay || req.proposedLastWorkingDay
                        )}
                      </strong>
                    </span>
                  </div>

                  <p className="text-slate-300 whitespace-pre-line">{req.reason}</p>

                  {/* Rejected Details */}
                  {st === 'rejected' && (
                    <div className="rounded-xl bg-rose-950/35 border border-rose-500/35 px-3.5 py-2.5 space-y-1 text-rose-200">
                      <p className="font-bold flex items-center gap-1.5 text-rose-300">
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Rejection Reason</span>
                      </p>
                      <p>{req.rejectionReason || 'No reason provided.'}</p>
                      {req.hrRemarks && (
                        <p className="text-slate-300 pt-1 border-t border-rose-500/20">
                          <strong>HR Remarks:</strong> {req.hrRemarks}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Withdrawn Details */}
                  {st === 'withdrawn' && (
                    <div className="rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2.5 text-slate-300">
                      {req.withdrawnBy === 'hr'
                        ? `Resignation was withdrawn by HR on ${withdrawnDate}.`
                        : `You withdrew your resignation on ${withdrawnDate}.`}
                      {req.withdrawnNote ? ` Note: ${req.withdrawnNote}` : ''}
                    </div>
                  )}

                  {/* Completed Exit Letters */}
                  {st === 'completed' && (
                    <div className="rounded-xl bg-emerald-950/20 border border-emerald-500/30 p-3.5 space-y-2.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                        Exit Letters
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2.5 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-bold text-white flex items-center gap-1.5">
                              <FileText className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                              <span>Relieving Letter</span>
                            </p>
                            <p className="text-[11px] text-slate-400 truncate mt-0.5">
                              {hasRelieving
                                ? req.relievingLetterName || 'Ready to download'
                                : 'Letter will be shared by HR'}
                            </p>
                          </div>
                          {hasRelieving && (
                            <button
                              type="button"
                              disabled={downloadingKey === `${req.id}-relieving`}
                              onClick={() =>
                                handleDownload(`${req.id}-relieving`, {
                                  fileId: req.relievingLetterFileId,
                                  fileUrl: req.relievingLetterUrl,
                                  fileName: req.relievingLetterName,
                                  title: 'Relieving_Letter',
                                })
                              }
                              className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                            >
                              {downloadingKey === `${req.id}-relieving` ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <Download className="w-3 h-3" />
                              )}
                              <span>Download</span>
                            </button>
                          )}
                        </div>

                        <div className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2.5 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-bold text-white flex items-center gap-1.5">
                              <FileText className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                              <span>Experience Letter</span>
                            </p>
                            <p className="text-[11px] text-slate-400 truncate mt-0.5">
                              {hasExperience
                                ? req.experienceLetterName || 'Ready to download'
                                : 'Letter will be shared by HR'}
                            </p>
                          </div>
                          {hasExperience && (
                            <button
                              type="button"
                              disabled={downloadingKey === `${req.id}-experience`}
                              onClick={() =>
                                handleDownload(`${req.id}-experience`, {
                                  fileId: req.experienceLetterFileId,
                                  fileUrl: req.experienceLetterUrl,
                                  fileName: req.experienceLetterName,
                                  title: 'Experience_Letter',
                                })
                              }
                              className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                            >
                              {downloadingKey === `${req.id}-experience` ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <Download className="w-3 h-3" />
                              )}
                              <span>Download</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {req.hrRemarks && (
                        <p className="text-slate-300 pt-1">
                          <strong>HR Remarks:</strong> {req.hrRemarks}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
