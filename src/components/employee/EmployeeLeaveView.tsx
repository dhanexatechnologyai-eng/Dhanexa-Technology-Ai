import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { Award, CalendarDays, FileText, Send, XCircle } from 'lucide-react';
import {
  EmployeeRecord,
  LEAVE_TYPE_LIST,
  LeaveApplication,
  LeaveQuotaGrant,
  LeaveStatus,
  LeaveType,
} from '../../types/index.ts';
import {
  calculateInclusiveLeaveDays,
  formatIstShortDate,
  getIstDateKey,
  validateLeaveForm,
} from '../../utils/hrLogic.ts';
import {
  computeLeaveBalances,
  resolveEmployeeLeaveQuotas,
} from '../../utils/employeePortalLogic.ts';
import { HrEmptyState, HrErrorState, HrSkeletonCards, StatusChip } from './EmployeeSharedUi.tsx';

interface EmployeeLeaveViewProps {
  employee: EmployeeRecord;
  leaves: LeaveApplication[];
  leaveGrants?: LeaveQuotaGrant[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onSubmitLeave: (input: {
    leaveType: LeaveType;
    startDate: string;
    endDate: string;
    reason: string;
  }) => Promise<void>;
  onCancelLeave: (leaveId: string) => Promise<void>;
}

export const EmployeeLeaveView: React.FC<EmployeeLeaveViewProps> = ({
  employee,
  leaves,
  leaveGrants = [],
  loading,
  error,
  onRetry,
  onSubmitLeave,
  onCancelLeave,
}) => {
  const today = getIstDateKey();
  const currentYear = Number(today.slice(0, 4));
  const [leaveType, setLeaveType] = useState<LeaveType>('Casual');
  const [startDate, setStartDate] = useState<string>(today);
  const [endDate, setEndDate] = useState<string>(today);
  const [reason, setReason] = useState<string>('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'all' | LeaveStatus>('all');

  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const employeeQuotas = useMemo(
    () => resolveEmployeeLeaveQuotas(employee),
    [employee]
  );

  const balanceSummary = useMemo(
    () => computeLeaveBalances(leaves, currentYear, employeeQuotas),
    [leaves, currentYear, employeeQuotas]
  );

  const filteredLeaves = useMemo(() => {
    if (statusFilter === 'all') return leaves;
    return leaves.filter((l) => l.status === statusFilter);
  }, [leaves, statusFilter]);

  const calculatedDays = useMemo(
    () => calculateInclusiveLeaveDays(startDate, endDate),
    [startDate, endDate]
  );

  const handleStartDateChange = (nextStart: string) => {
    setStartDate(nextStart);
    if (nextStart && (!endDate || endDate < nextStart)) {
      setEndDate(nextStart);
    }
    if (fieldErrors.startDate || fieldErrors.endDate) {
      setFieldErrors((prev) => ({ ...prev, startDate: '', endDate: '' }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateLeaveForm({ leaveType, startDate, endDate, reason });
    if (!check.isValid) {
      setFieldErrors(check.errors);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      await onSubmitLeave({ leaveType, startDate, endDate, reason });
      setReason('');
      setStartDate(today);
      setEndDate(today);
      setLeaveType('Casual');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmCancel = async (leaveId: string) => {
    setCancellingId(leaveId);
    try {
      await onCancelLeave(leaveId);
      setConfirmCancelId(null);
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-white">
          Leave Balance &amp; Requests
        </h1>
        <p className="text-xs text-slate-400 mt-1">
          Annual policy: Casual Leave 4/month (48/yr), Sick Leave 2/month (24/yr), plus HR-granted Earned Leave for performance or special terms.
        </p>
      </div>

      {/* Annual Leave Balance Breakdown */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {balanceSummary.items.map((item) => (
          <div
            key={item.leaveType}
            className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-300">{item.label}</span>
              <span className="text-[11px] font-extrabold text-blue-400">{item.shortCode}</span>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl font-extrabold text-white tabular-nums">
                {item.remaining}
              </span>
              <span className="text-xs text-slate-400 tabular-nums">
                / {item.allocated} days left
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400 tabular-nums">
              <span>
                Used: <strong className="text-slate-200">{item.used}</strong> · Pending:{' '}
                <strong className="text-amber-300">{item.pending}</strong>
              </span>
              <span className="text-[10px] font-semibold text-slate-500">{item.rateLabel}</span>
            </div>
          </div>
        ))}

        <div className="rounded-2xl bg-blue-500/10 border border-blue-500/35 p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-blue-300">Total ({currentYear})</span>
            <span className="text-[11px] font-bold text-blue-300">Annual</span>
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-2xl font-extrabold text-white tabular-nums">
              {balanceSummary.totalRemaining}
            </span>
            <span className="text-xs text-slate-300 tabular-nums">
              / {balanceSummary.totalAllocated} left
            </span>
          </div>
          <p className="text-[11px] text-slate-300 tabular-nums">
            Approved: <strong>{balanceSummary.totalUsed}</strong> · Pending:{' '}
            <strong>{balanceSummary.totalPending}</strong>
          </p>
        </div>
      </section>

      {/* HR Earned Leave Credits (shown whenever HR has credited or adjusted Earned Leave) */}
      {(leaveGrants.length > 0 || (employee.earnedLeaveBonus ?? 0) > 0) && (
        <section className="rounded-2xl bg-slate-900 border border-emerald-500/25 p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Award className="w-4 h-4 text-emerald-400 shrink-0" />
              <h2 className="text-sm font-bold text-white">
                HR Earned Leave Credits ({employeeQuotas.Other} {employeeQuotas.Other === 1 ? 'day' : 'days'} allocated)
              </h2>
            </div>
            {employee.earnedLeaveBonusNote ? (
              <span className="text-[11px] text-emerald-300 font-medium">
                Latest: {employee.earnedLeaveBonusNote}
              </span>
            ) : null}
          </div>

          {leaveGrants.length > 0 ? (
            <div className="space-y-2">
              {leaveGrants.slice(0, 5).map((grant) => (
                <div
                  key={grant.id}
                  className="rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`font-extrabold tabular-nums ${
                          grant.daysDelta > 0 ? 'text-emerald-400' : 'text-amber-300'
                        }`}
                      >
                        {grant.daysDelta > 0 ? `+${grant.daysDelta}` : grant.daysDelta}{' '}
                        {Math.abs(grant.daysDelta) === 1 ? 'day' : 'days'}
                      </span>
                      <span className="text-[11px] font-semibold text-blue-300">
                        {grant.category}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        (EL Balance: {grant.resultingEarnedLeave})
                      </span>
                    </div>
                    <p className="text-slate-300">{grant.reason}</p>
                  </div>
                  <div className="text-[11px] text-slate-500 shrink-0 tabular-nums">
                    {formatIstShortDate(grant.grantedAt.slice(0, 10))}
                  </div>
                </div>
              ))}
            </div>
          ) : null}
        </section>
      )}

      {/* Leave Application Form */}
      <form
        onSubmit={handleSubmit}
        noValidate
        className="rounded-2xl bg-slate-900 border border-slate-800 p-5 sm:p-6 space-y-5"
      >
        <h2 className="text-sm font-bold text-white">Apply for Leave</h2>

        {/* Leave Type Chips */}
        <div>
          <span className="block text-xs font-semibold text-slate-300 mb-2">Leave Type</span>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Leave Type">
            {LEAVE_TYPE_LIST.map((type) => {
              const selected = leaveType === type;
              const rem = balanceSummary.byType[type]?.remaining ?? 0;
              return (
                <button
                  key={type}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setLeaveType(type)}
                  className={`px-4 py-2.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                    selected
                      ? 'bg-blue-600 border-blue-500 text-white shadow-sm'
                      : 'bg-slate-950 border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  {type} ({rem} left)
                </button>
              );
            })}
          </div>
          {fieldErrors.leaveType ? (
            <p className="text-xs text-rose-400 mt-1.5">{fieldErrors.leaveType}</p>
          ) : null}
        </div>

        {/* Date Range + Auto Day Count */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="leave-start-date"
              className="block text-xs font-semibold text-slate-300 mb-1.5"
            >
              Start Date
            </label>
            <input
              id="leave-start-date"
              type="date"
              value={startDate}
              onChange={(e) => handleStartDateChange(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white focus:outline-none focus:ring-2 focus:ring-blue-500/50"
            />
            {fieldErrors.startDate ? (
              <p className="text-xs text-rose-400 mt-1">{fieldErrors.startDate}</p>
            ) : null}
          </div>

          <div>
            <label
              htmlFor="leave-end-date"
              className="block text-xs font-semibold text-slate-300 mb-1.5"
            >
              End Date
            </label>
            <input
              id="leave-end-date"
              type="date"
              min={startDate || undefined}
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                if (fieldErrors.endDate) {
                  setFieldErrors((prev) => ({ ...prev, endDate: '' }));
                }
              }}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white focus:outline-none focus:ring-2 focus:ring-blue-500/50"
            />
            {fieldErrors.endDate ? (
              <p className="text-xs text-rose-400 mt-1">{fieldErrors.endDate}</p>
            ) : null}
          </div>
        </div>

        <div className="rounded-xl bg-slate-950 border border-slate-800 px-4 py-3 flex items-center justify-between gap-2 text-xs">
          <span className="inline-flex items-center gap-2 text-slate-300">
            <CalendarDays className="w-4 h-4 text-blue-400" />
            <span>Total duration</span>
          </span>
          <span className="font-bold text-white tabular-nums">
            {calculatedDays > 0
              ? `${calculatedDays} ${calculatedDays === 1 ? 'day' : 'days'}`
              : 'Select valid dates'}
          </span>
        </div>

        {/* Reason */}
        <div>
          <label
            htmlFor="leave-reason"
            className="block text-xs font-semibold text-slate-300 mb-1.5"
          >
            Reason
          </label>
          <textarea
            id="leave-reason"
            rows={3}
            maxLength={500}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              if (fieldErrors.reason) {
                setFieldErrors((prev) => ({ ...prev, reason: '' }));
              }
            }}
            placeholder="Briefly share the reason for your leave request..."
            className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/50 resize-none"
          />
          <div className="flex items-center justify-between mt-1">
            {fieldErrors.reason ? (
              <p className="text-xs text-rose-400">{fieldErrors.reason}</p>
            ) : (
              <span className="text-[11px] text-slate-400">Minimum 5 characters</span>
            )}
            <span className="text-[11px] text-slate-500 tabular-nums">{reason.length}/500</span>
          </div>
        </div>

        <motion.button
          whileTap={{ scale: 0.99 }}
          type="submit"
          disabled={submitting}
          className="w-full sm:w-auto px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <Send className="w-4 h-4" />
          <span>{submitting ? 'Submitting request...' : 'Submit Leave Request'}</span>
        </motion.button>
      </form>

      {/* My Leave Requests History */}
      <section className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 className="text-base font-bold text-white">Leave History ({filteredLeaves.length})</h2>
          <div className="flex flex-wrap gap-1.5">
            {(['all', 'pending', 'approved', 'rejected', 'cancelled'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold border capitalize cursor-pointer ${
                  statusFilter === st
                    ? 'bg-blue-600 border-blue-500 text-white'
                    : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <HrSkeletonCards count={3} />
        ) : error ? (
          <HrErrorState message={error} onRetry={onRetry} />
        ) : filteredLeaves.length === 0 ? (
          <HrEmptyState
            icon={FileText}
            title={leaves.length === 0 ? 'No leave requests yet' : 'No matching leave requests'}
            hint="Use the form above whenever you need time off. You can cancel a pending request before HR reviews it."
          />
        ) : (
          <div className="space-y-3">
            {filteredLeaves.map((leave) => {
              const isConfirming = confirmCancelId === leave.id;
              const isCancelling = cancellingId === leave.id;
              return (
                <div
                  key={leave.id}
                  className="rounded-2xl bg-slate-900 border border-slate-800 p-4 sm:p-5 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-white">
                          {leave.leaveType} Leave
                        </span>
                        <StatusChip status={leave.status} />
                      </div>
                      <p className="text-xs text-slate-400">
                        {formatIstShortDate(leave.startDate)}
                        {leave.endDate !== leave.startDate
                          ? ` – ${formatIstShortDate(leave.endDate)}`
                          : ''}
                        {' · '}
                        <strong className="text-slate-200">
                          {leave.days} {leave.days === 1 ? 'day' : 'days'}
                        </strong>
                      </p>
                    </div>

                    {leave.status === 'pending' && !isConfirming && (
                      <button
                        type="button"
                        onClick={() => setConfirmCancelId(leave.id)}
                        className="self-start inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 border border-slate-700 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5 text-rose-400" />
                        <span>Cancel Request</span>
                      </button>
                    )}
                  </div>

                  <p className="text-xs text-slate-300 leading-relaxed">{leave.reason}</p>

                  {leave.reviewNote ? (
                    <div className="rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2.5 text-xs text-slate-300">
                      <span className="font-semibold text-slate-200">HR note: </span>
                      {leave.reviewNote}
                    </div>
                  ) : null}

                  {isConfirming && (
                    <div className="rounded-xl bg-rose-950/35 border border-rose-500/35 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                      <span className="text-rose-200 font-medium">
                        Cancel this pending leave request?
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={isCancelling}
                          onClick={() => setConfirmCancelId(null)}
                          className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-200 font-semibold cursor-pointer"
                        >
                          Keep it
                        </button>
                        <button
                          type="button"
                          disabled={isCancelling}
                          onClick={() => handleConfirmCancel(leave.id)}
                          className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white font-bold cursor-pointer"
                        >
                          {isCancelling ? 'Cancelling...' : 'Yes, Cancel'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
