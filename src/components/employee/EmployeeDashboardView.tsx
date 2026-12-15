import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Bell,
  Calendar,
  CalendarDays,
  CheckCircle2,
  Clock,
  FileText,
  LogIn,
  LogOut,
} from 'lucide-react';
import {
  AttendanceRecord,
  CompanyHoliday,
  EmployeeRecord,
  LeaveApplication,
} from '../../types/index.ts';
import {
  buildMonthCalendarStrip,
  computeWorkedMinutes,
  formatAttendanceDayCount,
  formatDurationMinutes,
  formatIstLiveClock,
  formatIstShortDate,
  formatIstTime,
  formatRunningElapsed,
  getAttendanceDayValue,
  getFirstName,
  getGreetingForIst,
  getIstDateKey,
  getIstMonthKey,
  isHalfDayIstTime,
  resolveAttendanceDayType,
} from '../../utils/hrLogic.ts';
import {
  computeLeaveBalances,
  EmployeeNotificationItem,
  getHolidayMapForMonth,
  getUpcomingHolidays,
  resolveEmployeeLeaveQuotas,
} from '../../utils/employeePortalLogic.ts';
import { HrEmptyState, HrErrorState, HrSkeletonCards, StatusChip } from './EmployeeSharedUi.tsx';
import { ResponsiveTableWrapper } from '../ResponsiveTableWrapper.tsx';

export type EmployeeDashboardNavTarget =
  | 'home'
  | 'attendance'
  | 'leave'
  | 'payslips'
  | 'notices'
  | 'resignation'
  | 'profile';

interface EmployeeDashboardViewProps {
  employee: EmployeeRecord;
  attendance: AttendanceRecord[];
  leaves: LeaveApplication[];
  holidays: CompanyHoliday[];
  notifications: EmployeeNotificationItem[];
  unreadCount: number;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onPunchIn: () => Promise<void>;
  onPunchOut: (workDate: string) => Promise<void>;
  onNavigateTab: (tab: EmployeeDashboardNavTarget) => void;
}

export const EmployeeDashboardView: React.FC<EmployeeDashboardViewProps> = ({
  employee,
  attendance,
  leaves,
  holidays,
  notifications,
  unreadCount,
  loading,
  error,
  onRetry,
  onPunchIn,
  onPunchOut,
  onNavigateTab,
}) => {
  const [now, setNow] = useState<Date>(() => new Date());
  const [savingPunch, setSavingPunch] = useState(false);
  const [confirmPunchOut, setConfirmPunchOut] = useState(false);
  const todayCellRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const liveClock = useMemo(() => formatIstLiveClock(now), [now]);
  const greeting = useMemo(() => getGreetingForIst(now), [now]);
  const todayDateKey = useMemo(() => getIstDateKey(now), [now]);
  const currentMonthKey = useMemo(() => getIstMonthKey(now), [now]);

  useEffect(() => {
    if (todayCellRef.current) {
      todayCellRef.current.scrollIntoView({
        behavior: 'auto',
        inline: 'center',
        block: 'nearest',
      });
    }
  }, [todayDateKey, attendance.length]);

  const todayRecord = useMemo(
    () => attendance.find((rec) => rec.workDate === todayDateKey) || null,
    [attendance, todayDateKey]
  );

  const punchState: 'not_in' | 'working' | 'completed' = useMemo(() => {
    if (!todayRecord || !todayRecord.punchInAt) return 'not_in';
    if (!todayRecord.punchOutAt) return 'working';
    return 'completed';
  }, [todayRecord]);

  const isNowHalfDay = useMemo(() => isHalfDayIstTime(now), [now]);
  const todayDayType = useMemo(
    () => (todayRecord && todayRecord.punchInAt ? resolveAttendanceDayType(todayRecord) : null),
    [todayRecord]
  );

  const monthStats = useMemo(() => {
    const monthRecs = attendance.filter((r) => r.workDate.startsWith(`${currentMonthKey}-`));
    let daysPresentSum = 0;
    let halfDaysCount = 0;
    let totalMins = 0;
    for (const r of monthRecs) {
      if (r.punchInAt) {
        daysPresentSum += getAttendanceDayValue(r);
        if (resolveAttendanceDayType(r) === 'half_day') {
          halfDaysCount += 1;
        }
      }
      if (r.punchInAt && r.punchOutAt) {
        totalMins += computeWorkedMinutes(r.punchInAt, r.punchOutAt);
      }
    }
    return {
      daysPresent: Math.round(daysPresentSum * 10) / 10,
      daysPresentFormatted: formatAttendanceDayCount(daysPresentSum),
      halfDaysCount,
      totalHoursLabel: formatDurationMinutes(totalMins),
    };
  }, [attendance, currentMonthKey]);

  const calendarCells = useMemo(
    () => buildMonthCalendarStrip(currentMonthKey, attendance, todayDateKey),
    [currentMonthKey, attendance, todayDateKey]
  );

  const monthHolidayMap = useMemo(
    () => getHolidayMapForMonth(holidays, currentMonthKey),
    [holidays, currentMonthKey]
  );

  const upcomingHolidays = useMemo(
    () => getUpcomingHolidays(holidays, todayDateKey, 3),
    [holidays, todayDateKey]
  );

  const leaveBalances = useMemo(
    () =>
      computeLeaveBalances(
        leaves,
        Number(todayDateKey.slice(0, 4)),
        resolveEmployeeLeaveQuotas(employee)
      ),
    [leaves, todayDateKey, employee]
  );

  const monthLabel = useMemo(() => {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      month: 'long',
      year: 'numeric',
    }).format(now);
  }, [now]);

  const latestLeaves = useMemo(() => leaves.slice(0, 3), [leaves]);
  const topNotifications = useMemo(() => notifications.slice(0, 4), [notifications]);

  const handlePrimaryPunchIn = async () => {
    if (savingPunch || punchState !== 'not_in') return;
    setSavingPunch(true);
    try {
      await onPunchIn();
    } finally {
      setSavingPunch(false);
    }
  };

  const handleConfirmPunchOut = async () => {
    if (savingPunch || !todayRecord) return;
    setSavingPunch(true);
    try {
      await onPunchOut(todayRecord.workDate);
      setConfirmPunchOut(false);
    } finally {
      setSavingPunch(false);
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
      {/* 1. Friendly Greeting & Today's Date */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-blue-400">
            {liveClock.dateText}
          </p>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
            {greeting}, {getFirstName(employee.fullName)}
          </h1>
        </div>

        {unreadCount > 0 && (
          <button
            type="button"
            onClick={() => onNavigateTab('notices')}
            className="self-start sm:self-auto inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-blue-500/15 hover:bg-blue-500/25 border border-blue-500/35 text-xs font-bold text-blue-300 cursor-pointer whitespace-nowrap"
          >
            <Bell className="w-3.5 h-3.5 shrink-0" />
            <span>
              {unreadCount} unread {unreadCount === 1 ? 'notice' : 'notices'}
            </span>
          </button>
        )}
      </div>

      {/* 2. Hero Card: Live Clock + ONE Large Punch In / Punch Out Button + Today's Status Line */}
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22 }}
        className="rounded-2xl bg-slate-900 border border-slate-800 p-6 sm:p-8 shadow-xl space-y-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400">
              <Clock className="w-3.5 h-3.5 text-blue-400" />
              <span>India Standard Time (IST)</span>
            </span>
            <div
              className="text-3xl sm:text-4xl font-extrabold font-mono tracking-tight text-white tabular-nums"
              data-testid="employee-live-clock"
            >
              {liveClock.timeText}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {punchState === 'not_in' && (
              <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-300">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                <span>Not punched in</span>
              </span>
            )}
            {punchState === 'working' && <StatusChip status="working" size="md" />}
            {punchState === 'completed' && (
              <StatusChip
                status={todayDayType === 'half_day' ? 'half_day' : 'present'}
                labelOverride={todayDayType === 'half_day' ? 'Completed · Half Day' : 'Completed'}
                size="md"
              />
            )}
            {punchState === 'working' && todayDayType === 'half_day' && (
              <StatusChip status="half_day" labelOverride="Half Day (0.5)" size="md" />
            )}
          </div>
        </div>

        {/* Main Action Area */}
        <div className="space-y-3">
          {punchState === 'not_in' && isNowHalfDay && (
            <div className="rounded-xl bg-orange-500/10 border border-orange-500/35 px-4 py-2.5 text-xs text-orange-200 flex items-center gap-2">
              <Clock className="w-4 h-4 text-orange-400 shrink-0" />
              <span>
                It is past <strong className="text-white">12:00 PM IST</strong> — punching in now will be counted as a{' '}
                <strong className="text-orange-300">Half Day (0.5)</strong>.
              </span>
            </div>
          )}

          {punchState === 'not_in' && (
            <motion.button
              whileTap={{ scale: 0.99 }}
              type="button"
              disabled={savingPunch}
              onClick={handlePrimaryPunchIn}
              className="w-full py-4 sm:py-5 px-6 rounded-2xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white font-extrabold text-base sm:text-lg shadow-lg shadow-blue-950/35 flex items-center justify-center gap-3 transition-colors cursor-pointer"
            >
              <LogIn className="w-5 h-5" />
              <span>
                {savingPunch
                  ? 'Recording Punch In...'
                  : isNowHalfDay
                  ? 'Punch In (Half Day)'
                  : 'Punch In'}
              </span>
            </motion.button>
          )}

          {punchState === 'working' && !confirmPunchOut && (
            <motion.button
              whileTap={{ scale: 0.99 }}
              type="button"
              disabled={savingPunch}
              onClick={() => setConfirmPunchOut(true)}
              className="w-full py-4 sm:py-5 px-6 rounded-2xl bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white font-extrabold text-base sm:text-lg shadow-lg shadow-rose-950/30 flex items-center justify-center gap-3 transition-colors cursor-pointer"
            >
              <LogOut className="w-5 h-5" />
              <span>Punch Out</span>
            </motion.button>
          )}

          {punchState === 'working' && confirmPunchOut && (
            <div className="rounded-2xl bg-slate-950 border border-slate-700 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-white">Ready to finish for today?</p>
                <p className="text-xs text-slate-400 mt-0.5">
                  You can only punch out once for today.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={savingPunch}
                  onClick={() => setConfirmPunchOut(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={savingPunch}
                  onClick={handleConfirmPunchOut}
                  className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
                >
                  {savingPunch ? 'Saving Punch Out...' : 'Confirm Punch Out'}
                </button>
              </div>
            </div>
          )}

          {punchState === 'completed' && (
            <button
              type="button"
              disabled
              className="w-full py-4 px-6 rounded-2xl bg-emerald-950/40 border border-emerald-500/35 text-emerald-300 font-bold text-sm flex items-center justify-center gap-2.5 cursor-not-allowed"
            >
              <CheckCircle2 className="w-5 h-5 text-emerald-400" />
              <span>Attendance completed for today</span>
            </button>
          )}

          {/* Today's Status Line */}
          <div className="rounded-xl bg-slate-950/80 border border-slate-800/90 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            {punchState === 'not_in' && (
              <span className="text-slate-300">
                Not punched in yet — tap <strong className="text-white">Punch In</strong> when you start work.
              </span>
            )}

            {punchState === 'working' && todayRecord && (
              <>
                <span className="text-slate-200">
                  Working since{' '}
                  <strong className="text-white font-semibold">
                    {formatIstTime(todayRecord.punchInAt)}
                  </strong>
                </span>
                <span className="font-mono font-bold text-blue-400 tabular-nums">
                  {formatRunningElapsed(todayRecord.punchInAt, now.getTime())}
                </span>
              </>
            )}

            {punchState === 'completed' && todayRecord && (
              <>
                <span className="text-slate-200">
                  Completed · In{' '}
                  <strong className="text-white">{formatIstTime(todayRecord.punchInAt)}</strong> · Out{' '}
                  <strong className="text-white">{formatIstTime(todayRecord.punchOutAt)}</strong>
                </span>
                <span className="font-bold text-emerald-400 tabular-nums whitespace-nowrap">
                  Total:{' '}
                  {formatDurationMinutes(
                    computeWorkedMinutes(todayRecord.punchInAt, todayRecord.punchOutAt)
                  )}
                </span>
              </>
            )}
          </div>
        </div>
      </motion.section>

      {/* 3. "This month" Card (single-line Total Hours) + 4. Month Calendar Strip with Holidays */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section className="lg:col-span-5 min-w-0 rounded-2xl bg-slate-900 border border-slate-800 p-5 flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-white">This month</h2>
            <span className="text-xs text-slate-400 whitespace-nowrap">{monthLabel}</span>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-slate-950 border border-slate-800 p-3.5 min-w-0">
              <p className="text-[11px] font-medium text-slate-400">Days present</p>
              <p className="text-2xl font-extrabold text-white mt-1 tabular-nums whitespace-nowrap">
                {monthStats.daysPresentFormatted}
              </p>
              {monthStats.halfDaysCount > 0 && (
                <p className="text-[10px] text-orange-300 mt-0.5 tabular-nums">
                  Includes {monthStats.halfDaysCount} half day{monthStats.halfDaysCount === 1 ? '' : 's'}
                </p>
              )}
            </div>
            <div className="rounded-xl bg-slate-950 border border-slate-800 p-3.5 min-w-0">
              <p className="text-[11px] font-medium text-slate-400">Total hours</p>
              <p className="text-xl sm:text-2xl font-extrabold text-blue-400 mt-1 tabular-nums whitespace-nowrap">
                {monthStats.totalHoursLabel}
              </p>
            </div>
          </div>
        </section>

        <section className="lg:col-span-7 min-w-0 rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-blue-400" />
              <h2 className="text-sm font-bold text-white">Attendance strip</h2>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                Present
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-orange-400" />
                Half Day
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-blue-400" />
                Working
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-amber-400" />
                Holiday
              </span>
            </div>
          </div>

          <ResponsiveTableWrapper
            ariaLabel="Monthly attendance strip"
            showScrollHint={false}
            scrollClassName="pb-1.5"
          >
            <div className="flex gap-1.5 w-max">
              {calendarCells.map((cell) => {
                const holiday = monthHolidayMap[cell.dateKey];
                const tooltip = holiday
                  ? `${formatIstShortDate(cell.dateKey)} · Holiday: ${holiday.name}`
                  : cell.isHalfDay
                  ? `${formatIstShortDate(cell.dateKey)} · Half Day (0.5)`
                  : formatIstShortDate(cell.dateKey);
                return (
                  <div
                    key={cell.dateKey}
                    ref={cell.isToday ? todayCellRef : undefined}
                    title={tooltip}
                    className={`min-w-[40px] rounded-xl px-2 py-2 flex flex-col items-center gap-1 border text-center shrink-0 ${
                      cell.isToday
                        ? 'bg-blue-500/15 border-blue-500/50 text-white'
                        : holiday
                        ? 'bg-amber-500/10 border-amber-500/35 text-amber-200'
                        : cell.isFuture
                        ? 'bg-slate-950/40 border-slate-800/60 text-slate-500'
                        : 'bg-slate-950 border-slate-800 text-slate-300'
                    }`}
                  >
                    <span className="text-[10px] font-medium text-slate-400">{cell.weekdayShort}</span>
                    <span className="text-xs font-bold tabular-nums">{cell.dayNumber}</span>
                    <span
                      aria-label={
                        cell.isWorking
                          ? 'Working'
                          : cell.isHalfDay
                          ? 'Half Day'
                          : cell.isPresent
                          ? 'Present'
                          : holiday
                          ? `Holiday: ${holiday.name}`
                          : 'No record'
                      }
                      className={`w-2 h-2 rounded-full ${
                        cell.isWorking
                          ? 'bg-blue-400'
                          : cell.isHalfDay
                          ? 'bg-orange-400'
                          : cell.isPresent
                          ? 'bg-emerald-400'
                          : holiday
                          ? 'bg-amber-400'
                          : 'bg-slate-700/60'
                      }`}
                    />
                  </div>
                );
              })}
            </div>
          </ResponsiveTableWrapper>
        </section>
      </div>

      {/* 5. Quick Leave Balance & Upcoming Holidays Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section className="lg:col-span-6 min-w-0 rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-white">Leave balance ({leaveBalances.year})</h2>
            <button
              type="button"
              onClick={() => onNavigateTab('leave')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-400 hover:text-blue-300 cursor-pointer whitespace-nowrap"
            >
              <span>Apply</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            {leaveBalances.items.map((item) => (
              <div
                key={item.leaveType}
                className="rounded-xl bg-slate-950 border border-slate-800 p-3 text-center"
              >
                <p className="text-[11px] font-semibold text-slate-400">{item.shortCode}</p>
                <p className="text-xl font-extrabold text-white mt-0.5 tabular-nums">
                  {item.remaining}
                </p>
                <p className="text-[10px] text-slate-400 tabular-nums">
                  of {item.allocated} left
                </p>
              </div>
            ))}
          </div>
        </section>

        <section className="lg:col-span-6 min-w-0 rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CalendarDays className="w-4 h-4 text-amber-400" />
              <h2 className="text-sm font-bold text-white">Upcoming holidays</h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('notices')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-400 hover:text-blue-300 cursor-pointer whitespace-nowrap"
            >
              <span>Full list</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {upcomingHolidays.length === 0 ? (
            <p className="text-xs text-slate-400 py-2">
              No upcoming holidays listed yet for this year.
            </p>
          ) : (
            <div className="divide-y divide-slate-800">
              {upcomingHolidays.map((h) => (
                <div
                  key={h.id}
                  className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-xs"
                >
                  <span className="font-semibold text-white truncate">{h.name}</span>
                  <span className="text-slate-400 tabular-nums shrink-0">
                    {formatIstShortDate(h.date)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* 6. Recent Updates & Notifications */}
      {topNotifications.length > 0 && (
        <section className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-blue-400" />
              <h2 className="text-sm font-bold text-white">Updates &amp; notifications</h2>
            </div>
            <span className="text-[11px] text-slate-400 tabular-nums">
              {unreadCount > 0 ? `${unreadCount} unread` : 'Up to date'}
            </span>
          </div>

          <div className="divide-y divide-slate-800">
            {topNotifications.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigateTab(item.targetTab)}
                className="w-full py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-left hover:opacity-90 cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      item.unread ? 'bg-blue-400' : 'bg-slate-600'
                    }`}
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white truncate">{item.title}</p>
                    <p className="text-[11px] text-slate-400 truncate">{item.detail}</p>
                  </div>
                </div>
                <ArrowRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              </button>
            ))}
          </div>
        </section>
      )}

      {/* 7. Latest Leave Requests */}
      <section className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-white">Latest leave requests</h2>
          <button
            type="button"
            onClick={() => onNavigateTab('leave')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-400 hover:text-blue-300 cursor-pointer"
          >
            <span>View all</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {latestLeaves.length === 0 ? (
          <HrEmptyState
            icon={FileText}
            title="No leave requests yet"
            hint="When you apply for leave, your recent requests and approval status will appear here."
          />
        ) : (
          <div className="divide-y divide-slate-800">
            {latestLeaves.map((leave) => (
              <div
                key={leave.id}
                className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-bold text-white">{leave.leaveType} Leave</span>
                    <span className="text-xs text-slate-400">
                      {formatIstShortDate(leave.startDate)}
                      {leave.endDate !== leave.startDate
                        ? ` – ${formatIstShortDate(leave.endDate)}`
                        : ''}
                      {' · '}
                      {leave.days} {leave.days === 1 ? 'day' : 'days'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5 truncate">{leave.reason}</p>
                </div>
                <div className="shrink-0">
                  <StatusChip status={leave.status} />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
