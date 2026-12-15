import React, { useMemo, useState } from 'react';
import { Calendar, Clock, Edit3, Send, X, XCircle } from 'lucide-react';
import { AttendanceCorrectionRequest, AttendanceRecord } from '../../types/index.ts';
import {
  computeWorkedMinutes,
  formatAttendanceDayCount,
  formatDurationMinutes,
  formatIstDateLabel,
  formatIstShortDate,
  formatIstTime,
  getAttendanceDayValue,
  getIstDateKey,
  getIstMonthKey,
  isMissingPunchOut,
  resolveAttendanceDayType,
} from '../../utils/hrLogic.ts';
import { validateAttendanceCorrectionForm } from '../../utils/employeePortalLogic.ts';
import { HrEmptyState, HrErrorState, HrSkeletonCards, StatusChip } from './EmployeeSharedUi.tsx';
import { EmployeeAttendanceChart } from './EmployeeAttendanceChart.tsx';
import { ResponsiveTableWrapper } from '../ResponsiveTableWrapper.tsx';

interface EmployeeAttendanceViewProps {
  attendance: AttendanceRecord[];
  corrections: AttendanceCorrectionRequest[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onSubmitCorrection: (input: {
    workDate: string;
    requestedPunchIn: string;
    requestedPunchOut: string;
    reason: string;
  }) => Promise<void>;
  onCancelCorrection: (reqId: string) => Promise<void>;
}

export const EmployeeAttendanceView: React.FC<EmployeeAttendanceViewProps> = ({
  attendance,
  corrections,
  loading,
  error,
  onRetry,
  onSubmitCorrection,
  onCancelCorrection,
}) => {
  const [selectedMonth, setSelectedMonth] = useState<string>(() => getIstMonthKey());
  const todayIst = getIstDateKey();

  // Attendance correction form state
  const [showCorrectionForm, setShowCorrectionForm] = useState(false);
  const [corrDate, setCorrDate] = useState<string>(todayIst);
  const [corrPunchIn, setCorrPunchIn] = useState<string>('09:30');
  const [corrPunchOut, setCorrPunchOut] = useState<string>('18:30');
  const [corrReason, setCorrReason] = useState<string>('');
  const [corrErrors, setCorrErrors] = useState<Record<string, string>>({});
  const [submittingCorr, setSubmittingCorr] = useState(false);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const filteredRecords = useMemo(() => {
    return attendance.filter((rec) => rec.workDate.startsWith(`${selectedMonth}-`));
  }, [attendance, selectedMonth]);

  const summary = useMemo(() => {
    let totalMinutes = 0;
    let daysPresentSum = 0;
    let halfDaysCount = 0;
    for (const rec of filteredRecords) {
      if (rec.punchInAt) {
        daysPresentSum += getAttendanceDayValue(rec);
        if (resolveAttendanceDayType(rec) === 'half_day') {
          halfDaysCount += 1;
        }
      }
      if (rec.punchInAt && rec.punchOutAt) {
        totalMinutes += computeWorkedMinutes(rec.punchInAt, rec.punchOutAt);
      }
    }
    return {
      daysPresent: formatAttendanceDayCount(daysPresentSum),
      halfDaysCount,
      totalHours: formatDurationMinutes(totalMinutes),
    };
  }, [filteredRecords]);

  const openCorrectionForDate = (workDate: string) => {
    setCorrDate(workDate);
    setCorrErrors({});
    setShowCorrectionForm(true);
  };

  const handleSubmitCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateAttendanceCorrectionForm({
      workDate: corrDate,
      requestedPunchIn: corrPunchIn,
      requestedPunchOut: corrPunchOut,
      reason: corrReason,
    });
    if (!check.isValid) {
      setCorrErrors(check.errors);
      return;
    }
    setCorrErrors({});
    setSubmittingCorr(true);
    try {
      await onSubmitCorrection({
        workDate: corrDate,
        requestedPunchIn: corrPunchIn,
        requestedPunchOut: corrPunchOut,
        reason: corrReason,
      });
      setCorrReason('');
      setShowCorrectionForm(false);
    } finally {
      setSubmittingCorr(false);
    }
  };

  const handleCancelCorrection = async (reqId: string) => {
    setCancellingId(reqId);
    try {
      await onCancelCorrection(reqId);
    } finally {
      setCancellingId(null);
    }
  };

  if (loading) {
    return <HrSkeletonCards count={4} />;
  }

  if (error) {
    return <HrErrorState message={error} onRetry={onRetry} />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-white">My Attendance</h1>
          <p className="text-xs text-slate-400 mt-1">
            Review your daily punch history or submit an attendance correction request to HR.
          </p>
        </div>

        <div className="flex items-end gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={() => {
              setCorrErrors({});
              setShowCorrectionForm((v) => !v);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>{showCorrectionForm ? 'Close Form' : 'Request Correction'}</span>
          </button>

          <div>
            <label htmlFor="emp-att-month" className="block text-[11px] font-semibold text-slate-400 mb-1">
              Month
            </label>
            <input
              id="emp-att-month"
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value || getIstMonthKey())}
              className="px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs font-semibold text-white focus:outline-none focus:ring-2 focus:ring-blue-500/50"
            />
          </div>
        </div>
      </div>

      {/* Attendance Correction Request Form */}
      {showCorrectionForm && (
        <form
          onSubmit={handleSubmitCorrection}
          noValidate
          className="rounded-2xl bg-slate-900 border border-blue-500/40 p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-white">Request Attendance Correction</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Missed a punch-in or punch-out? Submit the accurate IST times for HR review.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowCorrectionForm(false)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              aria-label="Close correction form"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label
                htmlFor="corr-date"
                className="block text-xs font-semibold text-slate-300 mb-1.5"
              >
                Work Date
              </label>
              <input
                id="corr-date"
                type="date"
                max={todayIst}
                value={corrDate}
                onChange={(e) => setCorrDate(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white focus:outline-none focus:ring-2 focus:ring-blue-500/50"
              />
              {corrErrors.workDate ? (
                <p className="text-xs text-rose-400 mt-1">{corrErrors.workDate}</p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="corr-in"
                className="block text-xs font-semibold text-slate-300 mb-1.5"
              >
                Correct Punch-In (IST)
              </label>
              <input
                id="corr-in"
                type="time"
                value={corrPunchIn}
                onChange={(e) => setCorrPunchIn(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white focus:outline-none focus:ring-2 focus:ring-blue-500/50"
              />
              {corrErrors.requestedPunchIn ? (
                <p className="text-xs text-rose-400 mt-1">{corrErrors.requestedPunchIn}</p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="corr-out"
                className="block text-xs font-semibold text-slate-300 mb-1.5"
              >
                Correct Punch-Out (IST)
              </label>
              <input
                id="corr-out"
                type="time"
                value={corrPunchOut}
                onChange={(e) => setCorrPunchOut(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white focus:outline-none focus:ring-2 focus:ring-blue-500/50"
              />
              {corrErrors.requestedPunchOut ? (
                <p className="text-xs text-rose-400 mt-1">{corrErrors.requestedPunchOut}</p>
              ) : null}
            </div>
          </div>

          <div>
            <label
              htmlFor="corr-reason"
              className="block text-xs font-semibold text-slate-300 mb-1.5"
            >
              Reason for Correction
            </label>
            <textarea
              id="corr-reason"
              rows={2}
              maxLength={400}
              value={corrReason}
              onChange={(e) => setCorrReason(e.target.value)}
              placeholder="e.g., Forgot to punch out after client demo, left office at 6:30 PM..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/50 resize-none"
            />
            {corrErrors.reason ? (
              <p className="text-xs text-rose-400 mt-1">{corrErrors.reason}</p>
            ) : null}
          </div>

          <button
            type="submit"
            disabled={submittingCorr}
            className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{submittingCorr ? 'Submitting...' : 'Submit Correction Request'}</span>
          </button>
        </form>
      )}

      {/* Month Summary */}
      <div className="grid grid-cols-2 gap-3 sm:max-w-md">
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <p className="text-xs text-slate-400">Days Present</p>
          <p className="text-2xl font-extrabold text-white mt-1 tabular-nums">
            {summary.daysPresent}
          </p>
          {summary.halfDaysCount > 0 && (
            <p className="text-[11px] text-orange-300 mt-0.5 tabular-nums">
              Includes {summary.halfDaysCount} half day{summary.halfDaysCount === 1 ? '' : 's'} (0.5)
            </p>
          )}
        </div>
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <p className="text-xs text-slate-400">Total Hours</p>
          <p className="text-2xl font-extrabold text-blue-400 mt-1 tabular-nums whitespace-nowrap">
            {summary.totalHours}
          </p>
        </div>
      </div>

      {/* Monthly Work Hours & Punch Consistency Chart */}
      <EmployeeAttendanceChart
        attendance={attendance}
        monthKey={selectedMonth}
        todayIst={todayIst}
      />

      {/* Attendance Correction Requests History */}
      {corrections.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-bold text-white">
            My Correction Requests ({corrections.length})
          </h2>
          <div className="space-y-2.5">
            {corrections.slice(0, 8).map((req) => (
              <div
                key={req.id}
                className="rounded-2xl bg-slate-900 border border-slate-800 p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-bold text-white">
                      {formatIstShortDate(req.workDate)}
                    </span>
                    <StatusChip status={req.status} />
                    <span className="text-xs text-slate-400 tabular-nums">
                      In {req.requestedPunchIn}
                      {req.requestedPunchOut ? ` · Out ${req.requestedPunchOut}` : ''}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">{req.reason}</p>
                  {req.reviewNote ? (
                    <p className="text-xs text-blue-300 bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 mt-1">
                      <strong>HR note:</strong> {req.reviewNote}
                    </p>
                  ) : null}
                </div>

                {req.status === 'pending' && (
                  <button
                    type="button"
                    disabled={cancellingId === req.id}
                    onClick={() => handleCancelCorrection(req.id)}
                    className="self-start inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 cursor-pointer shrink-0"
                  >
                    <XCircle className="w-3.5 h-3.5 text-rose-400" />
                    <span>{cancellingId === req.id ? 'Cancelling...' : 'Cancel'}</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Records Table */}
      {filteredRecords.length === 0 ? (
        <HrEmptyState
          icon={Calendar}
          title="No attendance records for this month"
          hint="Try choosing another month, or punch in from the Home screen to record today’s attendance."
        />
      ) : (
        <ResponsiveTableWrapper
          ariaLabel="My attendance history table"
          className="rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden"
          header={
            <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-white">Daily Attendance Log</h2>
              <span className="text-xs text-slate-400 tabular-nums">
                {filteredRecords.length} {filteredRecords.length === 1 ? 'record' : 'records'}
              </span>
            </div>
          }
        >
          <table className="w-full min-w-[580px] text-left text-xs">
            <thead className="bg-slate-950/70 text-[11px] uppercase tracking-wider text-slate-400 border-b border-slate-800">
              <tr>
                <th className="px-4 py-3 whitespace-nowrap">Date</th>
                <th className="px-4 py-3 whitespace-nowrap">Status</th>
                <th className="px-4 py-3 whitespace-nowrap">Punch In</th>
                <th className="px-4 py-3 whitespace-nowrap">Punch Out</th>
                <th className="px-4 py-3 text-right whitespace-nowrap">Worked</th>
                <th className="px-4 py-3 text-right whitespace-nowrap">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {filteredRecords.map((rec) => {
                const missingOut = isMissingPunchOut(rec, todayIst);
                const isWorking = Boolean(
                  rec.punchInAt && !rec.punchOutAt && rec.workDate === todayIst
                );
                const dayType = resolveAttendanceDayType(rec);
                const duration =
                  rec.punchInAt && rec.punchOutAt
                    ? formatDurationMinutes(computeWorkedMinutes(rec.punchInAt, rec.punchOutAt))
                    : isWorking
                    ? 'In progress'
                    : '—';

                return (
                  <tr key={rec.id} className="hover:bg-slate-800/30">
                    <td className="px-4 py-3 font-bold text-white whitespace-nowrap">
                      {formatIstDateLabel(rec.workDate)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {missingOut ? (
                          <StatusChip status="missing_punch_out" />
                        ) : isWorking ? (
                          <StatusChip status="working" />
                        ) : dayType === 'half_day' ? (
                          <StatusChip status="half_day" labelOverride="Half Day (0.5)" />
                        ) : (
                          <StatusChip status="present" />
                        )}
                        {(missingOut || isWorking) && dayType === 'half_day' && (
                          <StatusChip status="half_day" labelOverride="Half Day (0.5)" />
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 text-slate-200 font-semibold tabular-nums">
                        <Clock className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        {formatIstTime(rec.punchInAt)}
                      </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 text-slate-200 font-semibold tabular-nums">
                        <Clock className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                        {formatIstTime(rec.punchOutAt)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-white tabular-nums whitespace-nowrap">
                      {duration}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      {missingOut ? (
                        <button
                          type="button"
                          onClick={() => openCorrectionForDate(rec.workDate)}
                          className="text-xs font-semibold text-blue-400 hover:text-blue-300 cursor-pointer whitespace-nowrap"
                        >
                          Fix punch →
                        </button>
                      ) : (
                        <span className="text-slate-500">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </ResponsiveTableWrapper>
      )}
    </div>
  );
};
