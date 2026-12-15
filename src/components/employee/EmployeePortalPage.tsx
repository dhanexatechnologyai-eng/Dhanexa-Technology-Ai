import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  Bell,
  CalendarCheck2,
  CalendarPlus,
  DoorOpen,
  FileSpreadsheet,
  Home,
  Lock,
  LogOut,
  Menu,
  Moon,
  ShieldCheck,
  Sun,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import {
  AttendanceCorrectionRequest,
  AttendanceRecord,
  CompanyHoliday,
  CompanyNotice,
  DailyWorkReport,
  EmployeeDocumentRecord,
  EmployeeRecord,
  HrNotificationRecord,
  LeaveApplication,
  LeaveQuotaGrant,
  LeaveType,
  PayslipRecord,
  ProfileUpdateRequest,
  ResignationReasonCategory,
  ResignationRequest,
  SiteSettings,
} from '../../types/index.ts';
import {
  cancelMyLeaveApplication,
  claimEmployeeInviteForSignedInUser,
  punchInToday,
  punchOutToday,
  sendEmployeePasswordReset,
  submitLeaveApplication,
  subscribeMyAttendance,
  subscribeMyLeaveQuotaGrants,
  subscribeMyLeaves,
  subscribeOwnEmployeeProfile,
  toFriendlyHrError,
} from '../../lib/hrService.ts';
import { toSafeMediaUrl } from '../../utils/securityUtils.ts';
import {
  cancelMyAttendanceCorrection,
  cancelMyProfileUpdateRequest,
  downloadResignationLetter,
  markHrNotificationRead,
  markNoticeAsRead,
  submitAttendanceCorrection,
  submitDailyWorkReport,
  submitProfileUpdateRequest,
  submitResignationRequest,
  subscribeCompanyHolidays,
  subscribeCompanyNotices,
  subscribeMyAttendanceCorrections,
  subscribeMyDailyReports,
  subscribeMyEmployeeDocuments,
  subscribeMyHrNotifications,
  subscribeMyNoticeReads,
  subscribeMyPayslips,
  subscribeMyProfileUpdateRequests,
  subscribeMyResignations,
  withdrawMyResignation,
} from '../../lib/employeeExtrasService.ts';
import {
  computeWorkedMinutes,
  formatDurationMinutes,
  formatIstShortDate,
  formatIstTime,
  getIstDateKey,
} from '../../utils/hrLogic.ts';
import { buildEmployeeNotifications } from '../../utils/employeePortalLogic.ts';
import {
  EmployeeAvatar,
  EmployeeToastStack,
  HrErrorState,
  HrSkeletonCards,
  SimpleToastMessage,
} from './EmployeeSharedUi.tsx';
import { EmployeeLoginView } from './EmployeeLoginView.tsx';
import {
  EmployeeDashboardNavTarget,
  EmployeeDashboardView,
} from './EmployeeDashboardView.tsx';
import { EmployeeAttendanceView } from './EmployeeAttendanceView.tsx';
import { EmployeeLeaveView } from './EmployeeLeaveView.tsx';
import { EmployeePayslipsDocsView } from './EmployeePayslipsDocsView.tsx';
import { EmployeeNoticesHolidaysView } from './EmployeeNoticesHolidaysView.tsx';
import { EmployeeResignationView } from './EmployeeResignationView.tsx';
import { EmployeeProfileView } from './EmployeeProfileView.tsx';
import { EmployeeQuickActionsSidebar } from './EmployeeQuickActionsSidebar.tsx';

type EmployeeTabId = EmployeeDashboardNavTarget;

interface EmployeePortalPageProps {
  siteSettings: SiteSettings;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onExitPortal: () => void;
  onOpenAdminPanel?: () => void;
}

const TABS: Array<{
  id: EmployeeTabId;
  label: string;
  mobileLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'home', label: 'Home', mobileLabel: 'Home', icon: Home },
  { id: 'attendance', label: 'Attendance', mobileLabel: 'Attend', icon: CalendarCheck2 },
  { id: 'leave', label: 'Leave', mobileLabel: 'Leave', icon: CalendarPlus },
  { id: 'payslips', label: 'Payslips & Docs', mobileLabel: 'Payslips', icon: FileSpreadsheet },
  { id: 'notices', label: 'Notices & Holidays', mobileLabel: 'Notices', icon: Bell },
  { id: 'resignation', label: 'Resignation', mobileLabel: 'Exit', icon: DoorOpen },
  { id: 'profile', label: 'Profile', mobileLabel: 'Profile', icon: UserIcon },
];

const MOBILE_PRIMARY_TABS: EmployeeTabId[] = ['home', 'attendance', 'leave', 'payslips'];

export const EmployeePortalPage: React.FC<EmployeePortalPageProps> = ({
  siteSettings,
  theme,
  onToggleTheme,
  onExitPortal,
  onOpenAdminPanel,
}) => {
  const { user, loading: authLoading, logout } = useAuth();

  const [activeTab, setActiveTab] = useState<EmployeeTabId>('home');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [employee, setEmployee] = useState<EmployeeRecord | null>(null);

  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [attendanceLoading, setAttendanceLoading] = useState(false);
  const [attendanceError, setAttendanceError] = useState<string | null>(null);

  const [leaves, setLeaves] = useState<LeaveApplication[]>([]);
  const [leavesLoading, setLeavesLoading] = useState(false);
  const [leavesError, setLeavesError] = useState<string | null>(null);

  const [payslips, setPayslips] = useState<PayslipRecord[]>([]);
  const [documents, setDocuments] = useState<EmployeeDocumentRecord[]>([]);
  const [corrections, setCorrections] = useState<AttendanceCorrectionRequest[]>([]);
  const [holidays, setHolidays] = useState<CompanyHoliday[]>([]);
  const [notices, setNotices] = useState<CompanyNotice[]>([]);
  const [readNoticeIds, setReadNoticeIds] = useState<Set<string>>(() => new Set());
  const [resignations, setResignations] = useState<ResignationRequest[]>([]);
  const [hrNotifications, setHrNotifications] = useState<HrNotificationRecord[]>([]);
  const [profileRequests, setProfileRequests] = useState<ProfileUpdateRequest[]>([]);
  const [dailyReports, setDailyReports] = useState<DailyWorkReport[]>([]);
  const [leaveGrants, setLeaveGrants] = useState<LeaveQuotaGrant[]>([]);
  const [extrasLoading, setExtrasLoading] = useState(false);
  const [extrasError, setExtrasError] = useState<string | null>(null);

  const [toasts, setToasts] = useState<SimpleToastMessage[]>([]);

  const notificationsData = useMemo(
    () =>
      buildEmployeeNotifications({
        leaves,
        corrections,
        payslips,
        documents,
        notices,
        readNoticeIds,
        resignations,
        profileRequests,
      }),
    [leaves, corrections, payslips, documents, notices, readNoticeIds, resignations, profileRequests]
  );

  const pushToast = useCallback(
    (title: string, variant: SimpleToastMessage['variant'] = 'success', description?: string) => {
      const id = `emp-toast-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      setToasts((prev) => [{ id, title, description, variant }, ...prev].slice(0, 3));
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Subscribe to signed-in user's own employees/{uid} doc (and auto-activate any pending project invite)
  useEffect(() => {
    if (!user?.uid) {
      setEmployee(null);
      setProfileLoading(false);
      setProfileError(null);
      setAttendance([]);
      setLeaves([]);
      setPayslips([]);
      setDocuments([]);
      setCorrections([]);
      setHolidays([]);
      setNotices([]);
      setReadNoticeIds(new Set());
      setResignations([]);
      setHrNotifications([]);
      setProfileRequests([]);
      setDailyReports([]);
      setLeaveGrants([]);
      return;
    }

    let cancelled = false;
    let claimAttempted = false;
    let claimingInProgress = false;
    setProfileLoading(true);
    setProfileError(null);

    const unsub = subscribeOwnEmployeeProfile(
      user.uid,
      (docData) => {
        if (docData) {
          claimingInProgress = false;
          setEmployee(docData);
          setProfileError(null);
          setProfileLoading(false);
          return;
        }

        if (claimingInProgress) {
          return;
        }

        if (!claimAttempted && user.email) {
          claimAttempted = true;
          claimingInProgress = true;
          claimEmployeeInviteForSignedInUser(user)
            .then((claimed) => {
              if (cancelled) return;
              claimingInProgress = false;
              if (claimed) {
                setEmployee(claimed);
              } else {
                setEmployee(null);
              }
              setProfileLoading(false);
            })
            .catch((err) => {
              if (cancelled) return;
              claimingInProgress = false;
              console.error('[Employee Portal] Invite activation failed:', err);
              setProfileError(
                toFriendlyHrError(
                  err,
                  'Could not activate your employee profile. Please tap Retry or sign in again.'
                )
              );
              setEmployee(null);
              setProfileLoading(false);
            });
          return;
        }

        setEmployee(null);
        setProfileLoading(false);
      },
      (err) => {
        setProfileError(
          toFriendlyHrError(err, 'Could not verify your employee profile. Please try again.')
        );
        setProfileLoading(false);
      }
    );

    return () => {
      cancelled = true;
      unsub();
    };
  }, [user, reloadNonce]);

  // Subscribe strictly to own private HR data + company notices/holidays when employee is active
  useEffect(() => {
    if (!user?.uid || !employee?.active) {
      setAttendance([]);
      setLeaves([]);
      setPayslips([]);
      setDocuments([]);
      setCorrections([]);
      setHolidays([]);
      setNotices([]);
      setReadNoticeIds(new Set());
      setResignations([]);
      setHrNotifications([]);
      setProfileRequests([]);
      setDailyReports([]);
      setLeaveGrants([]);
      setAttendanceLoading(false);
      setLeavesLoading(false);
      setExtrasLoading(false);
      return;
    }

    setAttendanceLoading(true);
    setAttendanceError(null);
    setLeavesLoading(true);
    setLeavesError(null);
    setExtrasLoading(true);
    setExtrasError(null);

    const onExtrasErr = (err: Error) => {
      setExtrasError(toFriendlyHrError(err, 'Could not sync some HR portal records. Please retry.'));
      setExtrasLoading(false);
    };

    const unsubs: Array<() => void> = [];

    unsubs.push(
      subscribeMyAttendance(
        user.uid,
        (rows) => {
          setAttendance(rows);
          setAttendanceLoading(false);
        },
        (err) => {
          setAttendanceError(
            toFriendlyHrError(err, 'Could not load your attendance history. Please retry.')
          );
          setAttendanceLoading(false);
        }
      )
    );

    unsubs.push(
      subscribeMyLeaves(
        user.uid,
        (rows) => {
          setLeaves(rows);
          setLeavesLoading(false);
        },
        (err) => {
          setLeavesError(toFriendlyHrError(err, 'Could not load your leave requests. Please retry.'));
          setLeavesLoading(false);
        }
      )
    );

    unsubs.push(subscribeMyLeaveQuotaGrants(user.uid, setLeaveGrants, onExtrasErr));

    unsubs.push(
      subscribeMyPayslips(
        user.uid,
        (rows) => {
          setPayslips(rows);
          setExtrasLoading(false);
        },
        onExtrasErr
      )
    );

    unsubs.push(subscribeMyEmployeeDocuments(user.uid, setDocuments, onExtrasErr));
    unsubs.push(subscribeMyAttendanceCorrections(user.uid, setCorrections, onExtrasErr));
    unsubs.push(subscribeCompanyHolidays(setHolidays, onExtrasErr));
    unsubs.push(subscribeCompanyNotices(setNotices, onExtrasErr));
    unsubs.push(subscribeMyNoticeReads(user.uid, setReadNoticeIds, onExtrasErr));
    unsubs.push(subscribeMyResignations(user.uid, setResignations, onExtrasErr));
    unsubs.push(subscribeMyHrNotifications(user.uid, setHrNotifications, onExtrasErr));
    unsubs.push(subscribeMyProfileUpdateRequests(user.uid, setProfileRequests, onExtrasErr));
    unsubs.push(subscribeMyDailyReports(user.uid, setDailyReports, onExtrasErr));

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [user?.uid, employee?.active, reloadNonce]);

  const handleRetryData = () => setReloadNonce((n) => n + 1);

  const handlePunchIn = async () => {
    if (!employee) return;
    try {
      const result = await punchInToday(employee);
      const timeNow = formatIstTime(new Date().toISOString());
      if (result.attendanceType === 'half_day') {
        pushToast(
          `Punched in at ${timeNow} (Half Day)`,
          'info',
          'Punch-in recorded at or after 12:00 PM IST — counted as 0.5 day.'
        );
      } else {
        pushToast(
          `Punched in at ${timeNow} (Full Day)`,
          'success',
          'Have a productive day!'
        );
      }
    } catch (err) {
      pushToast(
        'Could not record Punch In',
        'error',
        toFriendlyHrError(err, 'Please check your connection and try again.')
      );
    }
  };

  const handlePunchOut = async (workDate: string) => {
    if (!employee) return;
    try {
      await punchOutToday(employee, workDate);
      const timeNow = formatIstTime(new Date().toISOString());
      pushToast(`Punched out at ${timeNow}`, 'success', 'Your workday has been saved.');
    } catch (err) {
      pushToast(
        'Could not record Punch Out',
        'error',
        toFriendlyHrError(err, 'Please check your connection and try again.')
      );
    }
  };

  const handleSubmitLeave = async (input: {
    leaveType: LeaveType;
    startDate: string;
    endDate: string;
    reason: string;
  }) => {
    if (!employee) return;
    try {
      await submitLeaveApplication(employee, input);
      pushToast(
        'Leave request submitted',
        'success',
        'Your request is now pending review by HR.'
      );
    } catch (err) {
      pushToast(
        'Could not submit leave request',
        'error',
        toFriendlyHrError(err, 'Please check your details and try again.')
      );
      throw err;
    }
  };

  const handleCancelLeave = async (leaveId: string) => {
    try {
      await cancelMyLeaveApplication(leaveId);
      pushToast('Leave request cancelled', 'info');
    } catch (err) {
      pushToast(
        'Could not cancel request',
        'error',
        toFriendlyHrError(err, 'This request may have already been reviewed by HR.')
      );
    }
  };

  const handleSubmitCorrection = async (input: {
    workDate: string;
    requestedPunchIn: string;
    requestedPunchOut: string;
    reason: string;
  }) => {
    if (!employee) return;
    try {
      await submitAttendanceCorrection(employee, input);
      pushToast(
        'Correction request submitted',
        'success',
        'HR will review and update your attendance log.'
      );
    } catch (err) {
      pushToast(
        'Could not submit correction',
        'error',
        toFriendlyHrError(err, 'Please check the date and times and try again.')
      );
      throw err;
    }
  };

  const handleCancelCorrection = async (reqId: string) => {
    try {
      await cancelMyAttendanceCorrection(reqId);
      pushToast('Correction request cancelled', 'info');
    } catch (err) {
      pushToast(
        'Could not cancel request',
        'error',
        toFriendlyHrError(err, 'Please try again.')
      );
    }
  };

  const handleMarkNoticeRead = async (noticeId: string) => {
    if (!user?.uid) return;
    try {
      await markNoticeAsRead(user.uid, noticeId);
      pushToast('Marked as read', 'info');
    } catch (err) {
      pushToast(
        'Could not mark notice as read',
        'error',
        toFriendlyHrError(err, 'Please try again.')
      );
    }
  };

  const handleSubmitResignation = async (input: {
    reasonCategory: ResignationReasonCategory;
    proposedLastWorkingDay: string;
    reason: string;
  }) => {
    if (!employee) return;
    try {
      await submitResignationRequest(employee, input);
      pushToast(
        'Resignation submitted',
        'info',
        'HR has been notified and will update your status here.'
      );
    } catch (err) {
      pushToast(
        'Could not submit resignation',
        'error',
        toFriendlyHrError(err, 'Please review your form and try again.')
      );
      throw err;
    }
  };

  const handleWithdrawResignation = async (
    reqId: string,
    expectedUpdatedAt?: string,
    withdrawnNote?: string
  ) => {
    if (!employee) return;
    try {
      await withdrawMyResignation(employee, reqId, expectedUpdatedAt, withdrawnNote);
      pushToast('Resignation withdrawn', 'success', 'HR has been notified.');
    } catch (err) {
      pushToast(
        'Could not withdraw resignation',
        'error',
        toFriendlyHrError(err, 'Please contact HR directly.')
      );
    }
  };

  const handleDownloadResignationLetter = async (meta: {
    fileId?: string;
    fileUrl?: string;
    fileName?: string;
    title: string;
  }) => {
    try {
      const res = await downloadResignationLetter(meta);
      pushToast(`Downloaded ${res.fileName}`, 'success');
    } catch (err) {
      pushToast(
        'Could not download exit letter',
        'error',
        toFriendlyHrError(err, 'Please try again or contact HR.')
      );
    }
  };

  const handleMarkHrNotificationRead = async (notifId: string) => {
    await markHrNotificationRead(notifId);
  };

  const handleSubmitProfileUpdate = async (input: {
    phone?: string;
    address?: string;
    emergencyContactName?: string;
    emergencyContactPhone?: string;
    bankAccountHolder?: string;
    bankName?: string;
    bankAccountNumber?: string;
    bankIfsc?: string;
    note: string;
  }) => {
    if (!employee) return;
    try {
      await submitProfileUpdateRequest(employee, input);
      pushToast(
        'Profile update request sent',
        'success',
        'HR will review and apply your updated details.'
      );
    } catch (err) {
      pushToast(
        'Could not submit update request',
        'error',
        toFriendlyHrError(err, 'Please review the highlighted fields.')
      );
      throw err;
    }
  };

  const handleCancelProfileUpdate = async (reqId: string) => {
    try {
      await cancelMyProfileUpdateRequest(reqId);
      pushToast('Profile update request cancelled', 'info');
    } catch (err) {
      pushToast('Could not cancel request', 'error', toFriendlyHrError(err, 'Please try again.'));
    }
  };

  const handleSendPasswordReset = async () => {
    if (!employee?.email) return;
    try {
      await sendEmployeePasswordReset(employee.email);
      pushToast(
        'Password reset email sent',
        'success',
        `Check ${employee.email} (including Spam/Promotions) for the reset link.`
      );
    } catch (err) {
      pushToast(
        'Could not send reset email',
        'error',
        toFriendlyHrError(err, 'Please try again shortly.')
      );
    }
  };

  const handleQuickCheckAttendance = () => {
    const todayKey = getIstDateKey();
    const todayRec = attendance.find((a) => a.workDate === todayKey);
    setActiveTab('attendance');
    if (!todayRec?.punchInAt) {
      pushToast(
        'Attendance checked — Not punched in yet',
        'info',
        'Go to Home to punch in for today’s shift.'
      );
    } else if (todayRec.punchOutAt) {
      const mins = computeWorkedMinutes(todayRec.punchInAt, todayRec.punchOutAt);
      pushToast(
        `Shift complete (${formatDurationMinutes(mins)})`,
        'success',
        `In ${formatIstTime(todayRec.punchInAt)} · Out ${formatIstTime(todayRec.punchOutAt)}`
      );
    } else {
      pushToast(
        `Punched in at ${formatIstTime(todayRec.punchInAt)}`,
        'success',
        'Your shift is currently active in IST.'
      );
    }
  };

  const handleSubmitDailyReport = async (input: {
    reportDate: string;
    summary: string;
    blockers?: string;
    nextPlan?: string;
    hoursWorked: number;
  }) => {
    if (!employee) return;
    try {
      const res = await submitDailyWorkReport(employee, input);
      pushToast(
        res.isUpdate ? 'Daily report updated' : 'Daily report submitted',
        'success',
        `${formatIstShortDate(res.report.reportDate)} · ${res.report.hoursWorked}h logged`
      );
    } catch (err) {
      pushToast(
        'Could not submit daily report',
        'error',
        toFriendlyHrError(err, 'Please check your report details and try again.')
      );
      throw err;
    }
  };

  // 1. Auth loading
  if (authLoading) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
        <div className="w-full max-w-md">
          <HrSkeletonCards count={2} />
        </div>
      </div>
    );
  }

  // 2. Signed out -> Employee Login
  if (!user) {
    return (
      <EmployeeLoginView
        logoUrl={siteSettings.logoUrl}
        siteName={siteSettings.siteName}
        theme={theme}
        onToggleTheme={onToggleTheme}
        onBackToSite={onExitPortal}
      />
    );
  }

  // 3. Loading employee profile
  if (profileLoading) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
        <div className="w-full max-w-md">
          <HrSkeletonCards count={2} />
        </div>
      </div>
    );
  }

  // 4. Error loading employee profile
  if (profileError) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
        <div className="w-full max-w-md space-y-4">
          <HrErrorState message={profileError} onRetry={handleRetryData} />
          <div className="flex justify-center gap-3">
            <button
              type="button"
              onClick={onExitPortal}
              className="px-4 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs font-semibold text-slate-200 cursor-pointer"
            >
              Back to Website
            </button>
            <button
              type="button"
              onClick={() => logout()}
              className="px-4 py-2 rounded-xl bg-slate-800 text-xs font-semibold text-white cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 5. Signed in but no active employees/{uid} doc -> safe Access Denied screen
  if (!employee || !employee.active) {
    return (
      <div
        data-testid="employee-access-denied"
        className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4"
      >
        <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-800 p-6 sm:p-8 text-center space-y-5 shadow-2xl">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-500/15 border border-amber-500/35 flex items-center justify-center text-amber-400">
            <Lock className="w-6 h-6" />
          </div>
          <div className="space-y-2">
            <h1 className="text-lg font-extrabold text-white">Access Denied</h1>
            <p className="text-xs text-slate-300 leading-relaxed">
              {employee && !employee.active
                ? 'Your employee account is currently inactive. Please contact HR if you believe this is a mistake.'
                : 'This account does not have access to the Dhanexa Employee Portal. Please sign in with your work email or contact HR.'}
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => logout()}
              className="flex-1 py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
            <button
              type="button"
              onClick={onExitPortal}
              className="flex-1 py-3 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Website</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 6. Active Employee Workspace
  return (
    <div
      data-testid="employee-portal-shell"
      className="min-h-screen w-full max-w-full overflow-x-clip bg-slate-950 text-slate-100 flex flex-col lg:flex-row"
    >
      <EmployeeToastStack toasts={toasts} onDismiss={dismissToast} />

      {/* Desktop Slim Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:sticky lg:top-0 lg:h-screen w-64 shrink-0 bg-slate-900 border-r border-slate-800">
        <div className="h-16 px-4 border-b border-slate-800 flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-slate-950 border border-slate-800 p-1 flex items-center justify-center shrink-0 overflow-hidden">
            <img
              src={toSafeMediaUrl(siteSettings.logoUrl) || '/assets/logo.png'}
              alt={siteSettings.siteName}
              className="w-full h-full object-contain rounded-lg"
            />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-extrabold text-white truncate">Dhanexa</div>
            <div className="text-[11px] font-semibold text-blue-400 truncate">Employee Portal</div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="Employee Portal Navigation">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                aria-current={active ? 'page' : undefined}
                className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-blue-500/15 text-blue-300 border border-blue-500/35'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white border border-transparent'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{tab.label}</span>
                </span>
                {tab.id === 'notices' && notificationsData.unreadCount > 0 ? (
                  <span className="text-[11px] font-extrabold tabular-nums text-blue-400 shrink-0">
                    {notificationsData.unreadCount}
                  </span>
                ) : null}
                {tab.id === 'resignation' && hrNotifications.some((n) => !n.read) ? (
                  <span className="px-1.5 py-0.5 rounded-full bg-blue-500/20 text-[10px] font-extrabold tabular-nums text-blue-300 shrink-0">
                    {hrNotifications.filter((n) => !n.read).length}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-800 space-y-2.5">
          <div className="flex items-center gap-2.5 px-2 py-1.5">
            <EmployeeAvatar
              fullName={employee.fullName}
              photoURL={user.photoURL}
              seed={employee.employeeId}
              size="sm"
            />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-white truncate">{employee.fullName}</p>
              <p className="text-[11px] text-slate-400 truncate">{employee.designation}</p>
            </div>
          </div>

          {onOpenAdminPanel && (
            <button
              type="button"
              onClick={onOpenAdminPanel}
              data-testid="employee-sidebar-admin-panel-btn"
              className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition-colors cursor-pointer shadow-sm"
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>Admin Panel (Leads &amp; Work)</span>
            </button>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-xs font-semibold text-slate-200 cursor-pointer"
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-amber-400" />
                  <span>Light</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5 text-blue-500" />
                  <span>Dark</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onExitPortal}
              className="px-3 py-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-xs font-semibold text-slate-200 cursor-pointer"
              title="Back to Website"
            >
              Site
            </button>
          </div>

          <button
            type="button"
            onClick={() => logout()}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-rose-300 hover:bg-rose-950/40 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Slim Top Header */}
      <header className="lg:hidden sticky top-0 z-30 h-14 px-4 bg-slate-950/90 backdrop-blur-md border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-slate-900 border border-slate-800 p-1 flex items-center justify-center shrink-0 overflow-hidden">
            <img
              src={toSafeMediaUrl(siteSettings.logoUrl) || '/assets/logo.png'}
              alt={siteSettings.siteName}
              className="w-full h-full object-contain rounded-lg"
            />
          </div>
          <span className="text-sm font-extrabold text-white truncate">Employee Portal</span>
        </div>

        <div className="flex items-center gap-1.5">
          {onOpenAdminPanel && (
            <button
              type="button"
              onClick={onOpenAdminPanel}
              aria-label="Open Admin Panel"
              className="px-2.5 h-9 rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>Admin</span>
            </button>
          )}
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            className="w-9 h-9 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-300 cursor-pointer"
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4 text-amber-400" />
            ) : (
              <Moon className="w-4 h-4 text-blue-500" />
            )}
          </button>
          <button
            type="button"
            onClick={() => logout()}
            aria-label="Sign Out"
            className="w-9 h-9 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center text-rose-400 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Mobile "More" Menu Sheet */}
      {mobileMenuOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="w-full max-h-[85dvh] overflow-y-auto overscroll-contain rounded-t-2xl bg-slate-900 border-t border-slate-800 p-4 space-y-2 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-1 pb-2 border-b border-slate-800">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                More Portal Sections
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white cursor-pointer"
                aria-label="Close menu"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {TABS.filter((t) => !MOBILE_PRIMARY_TABS.includes(t.id)).map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-4 py-3 rounded-xl text-sm font-semibold cursor-pointer ${
                    active
                      ? 'bg-blue-500/15 text-blue-300 border border-blue-500/35'
                      : 'bg-slate-950 text-slate-200 border border-slate-800'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Icon className="w-4 h-4" />
                    <span>{tab.label}</span>
                  </span>
                  {tab.id === 'notices' && notificationsData.unreadCount > 0 && (
                    <span className="text-xs font-bold text-blue-400 tabular-nums">
                      {notificationsData.unreadCount} new
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Page Content */}
      <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-10 py-6 pb-24 lg:pb-10">
        <div className="max-w-4xl mx-auto min-w-0">
          {/* Mobile & Tablet Quick Actions Bar */}
          <EmployeeQuickActionsSidebar
            mode="mobile-bar"
            employee={employee}
            attendance={attendance}
            dailyReports={dailyReports}
            onCheckAttendance={handleQuickCheckAttendance}
            onSubmitDailyReport={handleSubmitDailyReport}
            onSubmitLeave={handleSubmitLeave}
            onNavigateTab={(tab) => setActiveTab(tab)}
          />

          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16 }}
            >
              {activeTab === 'home' && (
                <EmployeeDashboardView
                  employee={employee}
                  attendance={attendance}
                  leaves={leaves}
                  holidays={holidays}
                  notifications={notificationsData.items}
                  unreadCount={notificationsData.unreadCount}
                  loading={attendanceLoading && attendance.length === 0}
                  error={attendanceError || leavesError}
                  onRetry={handleRetryData}
                  onPunchIn={handlePunchIn}
                  onPunchOut={handlePunchOut}
                  onNavigateTab={(tab) => setActiveTab(tab)}
                />
              )}

              {activeTab === 'attendance' && (
                <EmployeeAttendanceView
                  attendance={attendance}
                  corrections={corrections}
                  loading={attendanceLoading && attendance.length === 0}
                  error={attendanceError}
                  onRetry={handleRetryData}
                  onSubmitCorrection={handleSubmitCorrection}
                  onCancelCorrection={handleCancelCorrection}
                />
              )}

              {activeTab === 'leave' && (
                <EmployeeLeaveView
                  employee={employee}
                  leaves={leaves}
                  leaveGrants={leaveGrants}
                  loading={leavesLoading && leaves.length === 0}
                  error={leavesError}
                  onRetry={handleRetryData}
                  onSubmitLeave={handleSubmitLeave}
                  onCancelLeave={handleCancelLeave}
                />
              )}

              {activeTab === 'payslips' && (
                <EmployeePayslipsDocsView
                  employee={employee}
                  siteSettings={siteSettings}
                  payslips={payslips}
                  documents={documents}
                  loading={extrasLoading && payslips.length === 0 && documents.length === 0}
                  error={extrasError}
                  onRetry={handleRetryData}
                />
              )}

              {activeTab === 'notices' && (
                <EmployeeNoticesHolidaysView
                  notices={notices}
                  readNoticeIds={readNoticeIds}
                  holidays={holidays}
                  loading={extrasLoading && notices.length === 0 && holidays.length === 0}
                  error={extrasError}
                  onRetry={handleRetryData}
                  onMarkNoticeRead={handleMarkNoticeRead}
                  onNotify={pushToast}
                />
              )}

              {activeTab === 'resignation' && (
                <EmployeeResignationView
                  resignations={resignations}
                  hrNotifications={hrNotifications}
                  loading={extrasLoading && resignations.length === 0}
                  error={extrasError}
                  onRetry={handleRetryData}
                  onMarkHrNotificationRead={handleMarkHrNotificationRead}
                  onSubmitResignation={handleSubmitResignation}
                  onWithdrawResignation={handleWithdrawResignation}
                  onDownloadLetter={handleDownloadResignationLetter}
                />
              )}

              {activeTab === 'profile' && (
                <EmployeeProfileView
                  employee={employee}
                  photoURL={user.photoURL}
                  profileRequests={profileRequests}
                  onSubmitProfileUpdate={handleSubmitProfileUpdate}
                  onCancelProfileUpdate={handleCancelProfileUpdate}
                  onSendPasswordReset={handleSendPasswordReset}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </main>

      {/* Desktop Right Quick Actions Sidebar */}
      <EmployeeQuickActionsSidebar
        mode="desktop-sidebar"
        employee={employee}
        attendance={attendance}
        dailyReports={dailyReports}
        onCheckAttendance={handleQuickCheckAttendance}
        onSubmitDailyReport={handleSubmitDailyReport}
        onSubmitLeave={handleSubmitLeave}
        onNavigateTab={(tab) => setActiveTab(tab)}
      />

      {/* Mobile Bottom Tab Bar (4 Primary Tabs + More Sheet) */}
      <nav
        aria-label="Mobile Navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-slate-900/95 backdrop-blur-md border-t border-slate-800 px-2 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))]"
      >
        <div className="grid grid-cols-5 gap-1 max-w-md mx-auto">
          {TABS.filter((t) => MOBILE_PRIMARY_TABS.includes(t.id)).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                aria-current={active ? 'page' : undefined}
                className={`min-h-[52px] rounded-xl flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                  active ? 'bg-blue-500/15 text-blue-400' : 'text-slate-400 hover:text-white'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span>{tab.mobileLabel}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className={`min-h-[52px] rounded-xl flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors cursor-pointer ${
              !MOBILE_PRIMARY_TABS.includes(activeTab)
                ? 'bg-blue-500/15 text-blue-400'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Menu className="w-5 h-5" />
            <span>More</span>
          </button>
        </div>
      </nav>
    </div>
  );
};
