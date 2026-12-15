import React, { useMemo, useState } from 'react';
import {
  CalendarCheck2,
  CalendarPlus,
  CheckCircle2,
  Clock,
  FilePenLine,
  Send,
  X,
  Zap,
} from 'lucide-react';
import {
  AttendanceRecord,
  DailyWorkReport,
  EmployeeRecord,
  LEAVE_TYPE_LIST,
  LeaveType,
} from '../../types/index.ts';
import {
  calculateInclusiveLeaveDays,
  computeWorkedMinutes,
  formatDurationMinutes,
  formatIstShortDate,
  formatIstTime,
  getIstDateKey,
  validateLeaveForm,
} from '../../utils/hrLogic.ts';
import { validateDailyReportForm } from '../../utils/employeePortalLogic.ts';
import { EmployeeDashboardNavTarget } from './EmployeeDashboardView.tsx';

interface EmployeeQuickActionsSidebarProps {
  employee: EmployeeRecord;
  attendance: AttendanceRecord[];
  dailyReports: DailyWorkReport[];
  onCheckAttendance: () => void;
  onSubmitDailyReport: (input: {
    reportDate: string;
    summary: string;
    blockers?: string;
    nextPlan?: string;
    hoursWorked: number;
  }) => Promise<void>;
  onSubmitLeave: (input: {
    leaveType: LeaveType;
    startDate: string;
    endDate: string;
    reason: string;
  }) => Promise<void>;
  onNavigateTab: (tab: EmployeeDashboardNavTarget) => void;
  mode: 'desktop-sidebar' | 'mobile-bar';
}

export const EmployeeQuickActionsSidebar: React.FC<EmployeeQuickActionsSidebarProps> = ({
  attendance,
  dailyReports,
  onCheckAttendance,
  onSubmitDailyReport,
  onSubmitLeave,
  onNavigateTab,
  mode,
}) => {
  const todayKey = getIstDateKey();

  const todayAttendance = useMemo(
    () => attendance.find((a) => a.workDate === todayKey) || null,
    [attendance, todayKey]
  );

  const todayReport = useMemo(
    () => dailyReports.find((r) => r.reportDate === todayKey) || null,
    [dailyReports, todayKey]
  );

  // Daily Report modal state
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportDate, setReportDate] = useState(todayKey);
  const [hoursWorked, setHoursWorked] = useState('8');
  const [summary, setSummary] = useState('');
  const [blockers, setBlockers] = useState('');
  const [nextPlan, setNextPlan] = useState('');
  const [reportErrors, setReportErrors] = useState<Record<string, string>>({});
  const [submittingReport, setSubmittingReport] = useState(false);

  // Quick Leave Request modal state
  const [leaveModalOpen, setLeaveModalOpen] = useState(false);
  const [leaveType, setLeaveType] = useState<LeaveType>('Casual');
  const [startDate, setStartDate] = useState(todayKey);
  const [endDate, setEndDate] = useState(todayKey);
  const [leaveReason, setLeaveReason] = useState('');
  const [leaveErrors, setLeaveErrors] = useState<Record<string, string>>({});
  const [submittingLeave, setSubmittingLeave] = useState(false);

  const todayStatus = useMemo(() => {
    if (!todayAttendance?.punchInAt) {
      return {
        label: 'Not punched in yet',
        detail: 'Open Attendance to log your shift.',
        tone: 'text-amber-300 border-amber-500/30 bg-amber-500/10',
      };
    }
    if (todayAttendance.punchOutAt) {
      const mins = computeWorkedMinutes(todayAttendance.punchInAt, todayAttendance.punchOutAt);
      return {
        label: `Shift complete · ${formatDurationMinutes(mins)}`,
        detail: `${formatIstTime(todayAttendance.punchInAt)} – ${formatIstTime(todayAttendance.punchOutAt)}`,
        tone: 'text-blue-300 border-blue-500/30 bg-blue-500/10',
      };
    }
    return {
      label: `Working since ${formatIstTime(todayAttendance.punchInAt)}`,
      detail: 'Live shift active in IST',
      tone: 'text-emerald-300 border-emerald-500/30 bg-emerald-500/10',
    };
  }, [todayAttendance]);

  const openDailyReportModal = () => {
    const existing = dailyReports.find((r) => r.reportDate === todayKey);
    const workedMins = todayAttendance?.punchInAt
      ? computeWorkedMinutes(todayAttendance.punchInAt, todayAttendance.punchOutAt, Date.now())
      : 0;
    const suggestedHours =
      existing != null
        ? String(existing.hoursWorked)
        : workedMins >= 30
        ? String(Math.min(24, Math.round((workedMins / 60) * 10) / 10))
        : '8';

    setReportDate(todayKey);
    setHoursWorked(suggestedHours);
    setSummary(existing?.summary || '');
    setBlockers(existing?.blockers || '');
    setNextPlan(existing?.nextPlan || '');
    setReportErrors({});
    setReportModalOpen(true);
  };

  const openLeaveModal = () => {
    setLeaveType('Casual');
    setStartDate(todayKey);
    setEndDate(todayKey);
    setLeaveReason('');
    setLeaveErrors({});
    setLeaveModalOpen(true);
  };

  const handleDailyReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericHours = Number(hoursWorked);
    const check = validateDailyReportForm({
      reportDate,
      summary,
      blockers,
      nextPlan,
      hoursWorked: numericHours,
    });
    if (!check.isValid) {
      setReportErrors(check.errors);
      return;
    }

    setSubmittingReport(true);
    setReportErrors({});
    try {
      await onSubmitDailyReport({
        reportDate,
        summary,
        blockers,
        nextPlan,
        hoursWorked: numericHours,
      });
      setReportModalOpen(false);
    } catch {
      // Toast is already triggered by EmployeePortalPage handler
    } finally {
      setSubmittingReport(false);
    }
  };

  const handleQuickLeaveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateLeaveForm({
      leaveType,
      startDate,
      endDate,
      reason: leaveReason,
    });
    if (!check.isValid) {
      setLeaveErrors(check.errors);
      return;
    }

    setSubmittingLeave(true);
    setLeaveErrors({});
    try {
      await onSubmitLeave({
        leaveType,
        startDate,
        endDate,
        reason: leaveReason,
      });
      setLeaveModalOpen(false);
    } catch {
      // Toast is already triggered by EmployeePortalPage handler
    } finally {
      setSubmittingLeave(false);
    }
  };

  const leavePreviewDays = calculateInclusiveLeaveDays(startDate, endDate);

  const modals = (
    <>
      {/* Submit Daily Report Modal */}
      {reportModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="quick-daily-report-title"
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !submittingReport && setReportModalOpen(false)}
        >
          <div
            className="w-full max-w-lg max-h-[90dvh] rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
                  <FilePenLine className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 id="quick-daily-report-title" className="text-sm font-extrabold text-white truncate">
                    {todayReport && reportDate === todayKey
                      ? 'Update Today’s Daily Report'
                      : 'Submit Daily Report'}
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    Synced to HR &amp; Management in real time.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={submittingReport}
                onClick={() => setReportModalOpen(false)}
                aria-label="Close daily report dialog"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleDailyReportSubmit} className="p-5 space-y-4 overflow-y-auto overscroll-contain flex-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="qa-report-date"
                    className="block text-xs font-semibold text-slate-300 mb-1"
                  >
                    Report Date
                  </label>
                  <input
                    id="qa-report-date"
                    type="date"
                    value={reportDate}
                    onChange={(e) => setReportDate(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                  />
                  {reportErrors.reportDate && (
                    <p className="text-[11px] text-rose-400 mt-1">{reportErrors.reportDate}</p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="qa-report-hours"
                    className="block text-xs font-semibold text-slate-300 mb-1"
                  >
                    Hours Worked
                  </label>
                  <input
                    id="qa-report-hours"
                    type="number"
                    min={0}
                    max={24}
                    step="0.5"
                    value={hoursWorked}
                    onChange={(e) => setHoursWorked(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                  />
                  {reportErrors.hoursWorked && (
                    <p className="text-[11px] text-rose-400 mt-1">{reportErrors.hoursWorked}</p>
                  )}
                </div>
              </div>

              <div>
                <label
                  htmlFor="qa-report-summary"
                  className="block text-xs font-semibold text-slate-300 mb-1"
                >
                  Work Completed Today *
                </label>
                <textarea
                  id="qa-report-summary"
                  rows={4}
                  maxLength={1500}
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="List key tasks completed, client updates, or deliverables shipped today..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white resize-none focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                />
                {reportErrors.summary && (
                  <p className="text-[11px] text-rose-400 mt-1">{reportErrors.summary}</p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="qa-report-blockers"
                    className="block text-xs font-semibold text-slate-300 mb-1"
                  >
                    Blockers (Optional)
                  </label>
                  <input
                    id="qa-report-blockers"
                    type="text"
                    maxLength={600}
                    value={blockers}
                    onChange={(e) => setBlockers(e.target.value)}
                    placeholder="Any dependencies or help needed?"
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                  />
                </div>
                <div>
                  <label
                    htmlFor="qa-report-next"
                    className="block text-xs font-semibold text-slate-300 mb-1"
                  >
                    Next Day Plan (Optional)
                  </label>
                  <input
                    id="qa-report-next"
                    type="text"
                    maxLength={600}
                    value={nextPlan}
                    onChange={(e) => setNextPlan(e.target.value)}
                    placeholder="Top priority for tomorrow"
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  disabled={submittingReport}
                  onClick={() => setReportModalOpen(false)}
                  className="px-4 min-h-[40px] rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingReport}
                  className="px-4 min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{submittingReport ? 'Submitting...' : 'Submit Daily Report'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Quick Request Leave Modal */}
      {leaveModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="quick-leave-title"
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !submittingLeave && setLeaveModalOpen(false)}
        >
          <div
            className="w-full max-w-lg max-h-[90dvh] rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
                  <CalendarPlus className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 id="quick-leave-title" className="text-sm font-extrabold text-white truncate">
                    Request Leave
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    Submit directly to HR for approval.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={submittingLeave}
                onClick={() => setLeaveModalOpen(false)}
                aria-label="Close leave request dialog"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleQuickLeaveSubmit} className="p-5 space-y-4 overflow-y-auto overscroll-contain flex-1">
              <div>
                <span className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Leave Type
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {LEAVE_TYPE_LIST.map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setLeaveType(type)}
                      className={`min-h-[40px] py-2 px-2 sm:px-3 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                        leaveType === type
                          ? 'bg-blue-600 border-blue-500 text-white'
                          : 'bg-slate-950 border-slate-700 text-slate-300 hover:text-white'
                      }`}
                    >
                      {type}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="qa-leave-start"
                    className="block text-xs font-semibold text-slate-300 mb-1"
                  >
                    Start Date
                  </label>
                  <input
                    id="qa-leave-start"
                    type="date"
                    value={startDate}
                    onChange={(e) => {
                      const next = e.target.value;
                      setStartDate(next);
                      if (endDate < next) setEndDate(next);
                    }}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                  />
                  {leaveErrors.startDate && (
                    <p className="text-[11px] text-rose-400 mt-1">{leaveErrors.startDate}</p>
                  )}
                </div>
                <div>
                  <label
                    htmlFor="qa-leave-end"
                    className="block text-xs font-semibold text-slate-300 mb-1"
                  >
                    End Date
                  </label>
                  <input
                    id="qa-leave-end"
                    type="date"
                    value={endDate}
                    min={startDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                  />
                  {leaveErrors.endDate && (
                    <p className="text-[11px] text-rose-400 mt-1">{leaveErrors.endDate}</p>
                  )}
                </div>
              </div>

              {leavePreviewDays > 0 && (
                <div className="px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-300 flex items-center justify-between">
                  <span>Duration</span>
                  <strong className="text-blue-400 tabular-nums">
                    {leavePreviewDays} {leavePreviewDays === 1 ? 'day' : 'days'}
                  </strong>
                </div>
              )}

              <div>
                <label
                  htmlFor="qa-leave-reason"
                  className="block text-xs font-semibold text-slate-300 mb-1"
                >
                  Reason *
                </label>
                <textarea
                  id="qa-leave-reason"
                  rows={3}
                  maxLength={500}
                  value={leaveReason}
                  onChange={(e) => setLeaveReason(e.target.value)}
                  placeholder="Briefly describe the reason for leave..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white resize-none focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                />
                {leaveErrors.reason && (
                  <p className="text-[11px] text-rose-400 mt-1">{leaveErrors.reason}</p>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setLeaveModalOpen(false);
                    onNavigateTab('leave');
                  }}
                  className="min-h-[36px] text-xs font-semibold text-blue-400 hover:text-blue-300 cursor-pointer"
                >
                  View Leave History
                </button>
                <div className="flex items-center gap-2 ml-auto">
                  <button
                    type="button"
                    disabled={submittingLeave}
                    onClick={() => setLeaveModalOpen(false)}
                    className="px-4 min-h-[40px] rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submittingLeave}
                    className="px-4 min-h-[40px] rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{submittingLeave ? 'Submitting...' : 'Submit Leave Request'}</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );

  if (mode === 'mobile-bar') {
    return (
      <>
        <section
          aria-label="Quick Actions"
          className="xl:hidden mb-6 rounded-2xl bg-slate-900 border border-slate-800 p-3.5 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-300">
              <Zap className="w-3.5 h-3.5 text-amber-400" />
              <span>Quick Actions</span>
            </span>
            <span className="text-[11px] text-slate-400 truncate">{todayStatus.label}</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <button
              type="button"
              onClick={onCheckAttendance}
              className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-blue-600/15 hover:bg-blue-600/25 border border-blue-500/35 text-blue-300 text-xs font-bold transition-colors cursor-pointer"
            >
              <CalendarCheck2 className="w-4 h-4 shrink-0" />
              <span>Check Attendance</span>
            </button>
            <button
              type="button"
              onClick={openDailyReportModal}
              className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-emerald-600/15 hover:bg-emerald-600/25 border border-emerald-500/35 text-emerald-300 text-xs font-bold transition-colors cursor-pointer"
            >
              <FilePenLine className="w-4 h-4 shrink-0" />
              <span>Submit Daily Report</span>
            </button>
            <button
              type="button"
              onClick={openLeaveModal}
              className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-300 text-xs font-bold transition-colors cursor-pointer"
            >
              <CalendarPlus className="w-4 h-4 shrink-0" />
              <span>Request Leave</span>
            </button>
          </div>
        </section>
        {modals}
      </>
    );
  }

  return (
    <>
      <aside
        aria-label="Quick Actions Sidebar"
        data-testid="employee-quick-actions-sidebar"
        className="hidden xl:flex xl:flex-col xl:sticky xl:top-0 xl:h-screen w-72 shrink-0 bg-slate-900 border-l border-slate-800"
      >
        <div className="h-16 px-5 border-b border-slate-800 flex items-center gap-2.5 shrink-0">
          <div className="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
            <Zap className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-extrabold text-white truncate">Quick Actions</h2>
            <p className="text-[11px] text-slate-400 truncate">Daily workspace shortcuts</p>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-5">
          {/* Today's Live Status Summary */}
          <div className={`rounded-xl border px-3.5 py-3 space-y-1 ${todayStatus.tone}`}>
            <div className="flex items-center gap-1.5 text-xs font-bold">
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{todayStatus.label}</span>
            </div>
            <p className="text-[11px] opacity-85">{todayStatus.detail}</p>
          </div>

          {/* 3 Primary Quick Action Shortcut Buttons */}
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={onCheckAttendance}
              className="w-full text-left p-3.5 rounded-xl bg-slate-950 hover:bg-slate-800/80 border border-slate-800 hover:border-blue-500/45 transition-colors cursor-pointer group"
            >
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-blue-500/15 border border-blue-500/35 text-blue-400 flex items-center justify-center shrink-0">
                  <CalendarCheck2 className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white group-hover:text-blue-300 transition-colors">
                    Check Attendance
                  </div>
                  <div className="text-[11px] text-slate-400 truncate">
                    View punch log &amp; monthly chart
                  </div>
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={openDailyReportModal}
              className="w-full text-left p-3.5 rounded-xl bg-slate-950 hover:bg-slate-800/80 border border-slate-800 hover:border-emerald-500/45 transition-colors cursor-pointer group"
            >
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-400 flex items-center justify-center shrink-0">
                  <FilePenLine className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white group-hover:text-emerald-300 transition-colors">
                      Submit Daily Report
                    </span>
                    {todayReport && (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    )}
                  </div>
                  <div className="text-[11px] text-slate-400 truncate">
                    {todayReport ? 'Today’s report submitted · edit' : 'Log today’s work summary'}
                  </div>
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={openLeaveModal}
              className="w-full text-left p-3.5 rounded-xl bg-slate-950 hover:bg-slate-800/80 border border-slate-800 hover:border-amber-500/45 transition-colors cursor-pointer group"
            >
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-400 flex items-center justify-center shrink-0">
                  <CalendarPlus className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white group-hover:text-amber-300 transition-colors">
                    Request Leave
                  </div>
                  <div className="text-[11px] text-slate-400 truncate">
                    Apply for Casual, Sick, or Other
                  </div>
                </div>
              </div>
            </button>
          </div>

          {/* Recent Daily Reports Feed */}
          <div className="pt-3 border-t border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Recent Daily Reports
              </h3>
              <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                {dailyReports.length}
              </span>
            </div>

            {dailyReports.length === 0 ? (
              <p className="text-[11px] text-slate-500 leading-relaxed">
                No daily reports submitted yet. Use &ldquo;Submit Daily Report&rdquo; above to log
                your progress.
              </p>
            ) : (
              <div className="space-y-2">
                {dailyReports.slice(0, 3).map((rep) => (
                  <div
                    key={rep.id}
                    className="rounded-xl bg-slate-950 border border-slate-800 p-3 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-bold text-slate-200 tabular-nums">
                        {formatIstShortDate(rep.reportDate)}
                      </span>
                      <span className="text-emerald-400 font-semibold tabular-nums">
                        {rep.hoursWorked}h
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 line-clamp-2 leading-relaxed">
                      {rep.summary}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </aside>
      {modals}
    </>
  );
};
