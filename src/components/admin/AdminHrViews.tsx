import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Calendar,
  CalendarCheck2,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  Download,
  Edit3,
  FileText,
  KeyRound,
  Link2,
  Plus,
  Search,
  ShieldAlert,
  ShieldOff,
  Trash2,
  UserCheck,
  UserMinus,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  AdminMember,
  AttendanceDayType,
  AttendanceRecord,
  EARNED_LEAVE_GRANT_CATEGORIES,
  EarnedLeaveGrantCategory,
  EmployeeInviteRecord,
  EmployeeRecord,
  LeaveApplication,
  LeaveQuotaGrant,
  MonthlyAttendanceReportRow,
} from '../../types/index.ts';
import { formatAdminRoleLabel } from '../../utils/adminLogic.ts';
import { formatJoiningCalendarDate } from '../../utils/accountProfileLogic.ts';
import {
  filterEmployeesVisibleToRole,
  filterInvitesVisibleToRole,
  isFounderExecutiveEmployee,
} from '../../utils/founderConfig.ts';
import { AdminActor } from '../../lib/adminService.ts';
import { ResponsiveTableWrapper } from '../ResponsiveTableWrapper.tsx';
import {
  CreateEmployeeResult,
  activateEmployeeInviteFromExistingUser,
  cancelEmployeeInvite,
  completeEmployeeProfileSetup,
  createEmployeeAccount,
  deleteEmployeePermanently,
  hrAdjustEmployeeEarnedLeave,
  hrCorrectAttendance,
  hrDeleteLeaveApplication,
  hrReviewLeaveApplication,
  sendEmployeePasswordReset,
  setEmployeeActiveStatus,
  toFriendlyHrError,
  updateEmployeeProfileByHr,
} from '../../lib/hrService.ts';
import {
  EmployeeFormInput,
  buildIstDateFromDateAndTime,
  buildMonthlyAttendanceReport,
  canPermanentlyDeleteEmployee,
  computeHrOverviewSummary,
  computeWorkedMinutes,
  extractIstTimeInputValue,
  formatAttendanceDayCount,
  formatDurationMinutes,
  formatEmployeeMonthlyAttendanceCsv,
  formatIstDateLabel,
  formatIstShortDate,
  formatIstTime,
  formatMonthlyAttendanceCsv,
  getIstDateKey,
  getIstMonthKey,
  isHalfDayIstTime,
  isMissingPunchOut,
  resolveAttendanceDayType,
  sortEmployeesSerially,
  validateEmployeeForm,
} from '../../utils/hrLogic.ts';
import {
  computeLeaveBalances,
  DEFAULT_ANNUAL_LEAVE_QUOTAS,
  resolveEmployeeLeaveQuotas,
  sanitizeEarnedLeaveBonus,
  validateEarnedLeaveGrantForm,
} from '../../utils/employeePortalLogic.ts';
import {
  EmployeeAvatar,
  HrEmptyState,
  HrErrorState,
  HrSkeletonCards,
  StatusChip,
} from '../employee/EmployeeSharedUi.tsx';

/* ==================== 1. HR OVERVIEW VIEW ==================== */

interface AdminHrOverviewViewProps {
  employees: EmployeeRecord[];
  invites?: EmployeeInviteRecord[];
  attendance: AttendanceRecord[];
  leaves: LeaveApplication[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onNavigateHr: (moduleId: 'hr-employees' | 'hr-attendance' | 'hr-leaves') => void;
}

export const AdminHrOverviewView: React.FC<AdminHrOverviewViewProps> = ({
  employees,
  invites = [],
  attendance,
  leaves,
  loading,
  error,
  onRetry,
  onNavigateHr,
}) => {
  const todayKey = getIstDateKey();
  const summary = useMemo(
    () => computeHrOverviewSummary(employees, attendance, leaves, todayKey),
    [employees, attendance, leaves, todayKey]
  );

  const presentPercent =
    summary.totalActiveEmployees > 0
      ? Math.round((summary.presentTodayCount / summary.totalActiveEmployees) * 100)
      : 0;

  if (loading && employees.length === 0) {
    return <HrSkeletonCards count={4} />;
  }

  if (error) {
    return <HrErrorState message={error} onRetry={onRetry} />;
  }

  const inactiveCount = employees.length - summary.totalActiveEmployees;
  const totalEmployeesHint =
    invites.length > 0
      ? `${invites.length} pending first sign-in${inactiveCount > 0 ? ` · ${inactiveCount} inactive` : ''}`
      : `${inactiveCount} inactive`;

  const cards = [
    {
      label: 'Total Employees',
      value: summary.totalActiveEmployees,
      hint: totalEmployeesHint,
      icon: Users,
      tone: 'bg-blue-500/15 border-blue-500/30 text-blue-400',
      onClick: () => onNavigateHr('hr-employees'),
    },
    {
      label: 'Present Today',
      value: summary.presentTodayCount,
      hint:
        summary.halfDayTodayCount > 0
          ? `${presentPercent}% of team · ${summary.halfDayTodayCount} half day`
          : `${presentPercent}% of active team`,
      icon: CalendarCheck2,
      tone: 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400',
      onClick: () => onNavigateHr('hr-attendance'),
    },
    {
      label: 'On Approved Leave',
      value: summary.onApprovedLeaveTodayCount,
      hint: formatIstShortDate(todayKey),
      icon: Calendar,
      tone: 'bg-indigo-500/15 border-indigo-500/30 text-indigo-400',
      onClick: () => onNavigateHr('hr-leaves'),
    },
    {
      label: 'Pending Leave Requests',
      value: summary.pendingLeavesCount,
      hint: summary.pendingLeavesCount > 0 ? 'Needs HR review' : 'All caught up',
      icon: CalendarClock,
      tone: 'bg-amber-500/15 border-amber-500/30 text-amber-400',
      onClick: () => onNavigateHr('hr-leaves'),
    },
  ];

  return (
    <div className="space-y-6">
      {/* 4 Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.label}
              type="button"
              onClick={card.onClick}
              className="text-left rounded-2xl bg-slate-900 border border-slate-800 hover:border-blue-500/40 p-5 transition-colors cursor-pointer space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-400 truncate">{card.label}</span>
                <div
                  className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${card.tone}`}
                >
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <div>
                <div className="text-2xl sm:text-3xl font-extrabold text-white tabular-nums">
                  {card.value}
                </div>
                <p className="text-[11px] text-slate-400 mt-1 truncate">{card.hint}</p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Simple CSS Attendance Progress Bar */}
      <section className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-white">Today’s Attendance Progress</h2>
            <p className="text-xs text-slate-400 mt-0.5">{formatIstDateLabel(todayKey)}</p>
          </div>
          <span className="text-sm font-extrabold text-blue-400 tabular-nums">
            {summary.presentTodayCount} / {summary.totalActiveEmployees} ({presentPercent}%)
          </span>
        </div>
        <div
          className="h-2.5 w-full rounded-full bg-slate-800 overflow-hidden"
          role="progressbar"
          aria-valuenow={presentPercent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Today's attendance percentage"
        >
          <div
            className="h-full rounded-full bg-blue-500 transition-all duration-500"
            style={{ width: `${presentPercent}%` }}
          />
        </div>
      </section>

      {/* Today: Punched In vs Not Yet In */}
      {summary.totalActiveEmployees === 0 ? (
        <HrEmptyState
          icon={Users}
          title={
            invites.length > 0
              ? `${invites.length} employee${invites.length > 1 ? 's' : ''} ready for first sign-in`
              : 'No active employees yet'
          }
          hint={
            invites.length > 0
              ? 'Resetting a password updates their password, and their active employee profile activates automatically the moment they sign in at /employee.'
              : 'Add your first employee from the Employees tab to start tracking daily attendance and leaves.'
          }
          action={
            <button
              type="button"
              onClick={() => onNavigateHr('hr-employees')}
              className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{invites.length > 0 ? 'Manage Pending Employees' : 'Add First Employee'}</span>
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Punched In Today */}
          <section className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-white">Punched In Today</h2>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/35 tabular-nums">
                {summary.punchedInToday.length}
              </span>
            </div>

            {summary.punchedInToday.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">
                No one has punched in yet today.
              </p>
            ) : (
              <div className="divide-y divide-slate-800">
                {summary.punchedInToday.map(({ employee, record }) => {
                  const isHalfDay = resolveAttendanceDayType(record) === 'half_day';
                  return (
                    <div
                      key={employee.uid}
                      className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <EmployeeAvatar
                          fullName={employee.fullName}
                          seed={employee.employeeId}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-white truncate">{employee.fullName}</p>
                          <p className="text-[11px] text-slate-400 truncate">
                            {employee.department} · In {formatIstTime(record.punchInAt)}
                            {record.punchOutAt ? ` · Out ${formatIstTime(record.punchOutAt)}` : ''}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
                        {isHalfDay && <StatusChip status="half_day" labelOverride="Half Day" />}
                        <StatusChip status={record.punchOutAt ? 'present' : 'working'} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Not Yet In */}
          <section className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-white">Not Yet In</h2>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-800 text-slate-300 border border-slate-700 tabular-nums">
                {summary.notYetInToday.length}
              </span>
            </div>

            {summary.notYetInToday.length === 0 ? (
              <p className="text-xs text-emerald-400 py-6 text-center font-medium">
                Everyone on the active team has punched in today.
              </p>
            ) : (
              <div className="divide-y divide-slate-800">
                {summary.notYetInToday.map(({ employee, onApprovedLeave }) => (
                  <div
                    key={employee.uid}
                    className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <EmployeeAvatar
                        fullName={employee.fullName}
                        seed={employee.employeeId}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white truncate">{employee.fullName}</p>
                        <p className="text-[11px] text-slate-400 truncate">
                          {employee.employeeId} · {employee.department}
                        </p>
                      </div>
                    </div>
                    {onApprovedLeave ? (
                      <StatusChip status="approved" labelOverride="On Leave" />
                    ) : (
                      <span className="text-[11px] font-medium text-slate-400 whitespace-nowrap">
                        Not punched in
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};

/* ==================== 2. HR EMPLOYEES VIEW ==================== */

interface AdminHrEmployeesViewProps {
  actor: AdminActor;
  employees: EmployeeRecord[];
  invites: EmployeeInviteRecord[];
  admins?: AdminMember[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onNotify: (msg: string) => void;
  onRevokeAdminRole?: (member: AdminMember) => Promise<void>;
}

const EMPTY_EMP_FORM: EmployeeFormInput = {
  employeeId: '',
  fullName: '',
  email: '',
  phone: '',
  department: '',
  designation: '',
  joiningDate: getIstDateKey(),
};

export const AdminHrEmployeesView: React.FC<AdminHrEmployeesViewProps> = ({
  actor,
  employees,
  invites,
  admins = [],
  loading,
  error,
  onRetry,
  onNotify,
  onRevokeAdminRole,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');

  // Add Employee modal state
  const [addOpen, setAddOpen] = useState(false);
  const [addForm, setAddForm] = useState<EmployeeFormInput>({ ...EMPTY_EMP_FORM });
  const [addErrors, setAddErrors] = useState<Record<string, string>>({});
  const [addSubmitting, setAddSubmitting] = useState(false);
  const [addBannerError, setAddBannerError] = useState<string | null>(null);
  const [addSuccess, setAddSuccess] = useState<{
    email: string;
    fullName: string;
    resetEmailSent: boolean;
    linkedExistingAuth?: boolean;
    pendingFirstSignIn?: boolean;
  } | null>(null);
  const [partialSetup, setPartialSetup] = useState<{
    uid: string;
    email: string;
  } | null>(null);

  // Edit Employee modal state
  const [editTarget, setEditTarget] = useState<EmployeeRecord | null>(null);
  const [editForm, setEditForm] = useState<EmployeeFormInput>({ ...EMPTY_EMP_FORM });
  const [editErrors, setEditErrors] = useState<Record<string, string>>({});
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [editBannerError, setEditBannerError] = useState<string | null>(null);

  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<EmployeeRecord | null>(null);
  const [deleteSubmitting, setDeleteSubmitting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const activeAdminByUid = useMemo(() => {
    const map = new Map<string, AdminMember>();
    for (const member of admins) {
      if (member.active !== false) {
        map.set(member.uid, member);
      }
    }
    return map;
  }, [admins]);

  const activeAdminUidSet = useMemo(() => new Set(activeAdminByUid.keys()), [activeAdminByUid]);

  const visibleEmployees = useMemo(
    () => filterEmployeesVisibleToRole(employees, actor.role),
    [employees, actor.role]
  );

  const visibleInvites = useMemo(
    () => filterInvitesVisibleToRole(invites, actor.role),
    [invites, actor.role]
  );

  const sortedInvites = useMemo(() => sortEmployeesSerially(visibleInvites), [visibleInvites]);

  const filteredEmployees = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = visibleEmployees.filter((emp) => {
      if (statusFilter === 'active' && !emp.active) return false;
      if (statusFilter === 'inactive' && emp.active) return false;
      if (!q) return true;
      return (
        emp.fullName.toLowerCase().includes(q) ||
        emp.email.toLowerCase().includes(q) ||
        emp.employeeId.toLowerCase().includes(q) ||
        emp.department.toLowerCase().includes(q) ||
        emp.designation.toLowerCase().includes(q)
      );
    });
    return sortEmployeesSerially(filtered);
  }, [visibleEmployees, search, statusFilter]);

  const handleRevokeAdminAccess = async (member: AdminMember) => {
    if (!onRevokeAdminRole) return;
    setBusyUid(member.uid);
    try {
      await onRevokeAdminRole(member);
    } catch (err) {
      onNotify(toFriendlyHrError(err, 'Could not revoke Admin Portal access right now.'));
    } finally {
      setBusyUid(null);
    }
  };

  const openAddModal = () => {
    setAddForm({ ...EMPTY_EMP_FORM, joiningDate: getIstDateKey() });
    setAddErrors({});
    setAddBannerError(null);
    setAddSuccess(null);
    setPartialSetup(null);
    setAddOpen(true);
  };

  const handleCreateEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateEmployeeForm(addForm);
    if (!check.isValid) {
      setAddErrors(check.errors);
      return;
    }

    setAddErrors({});
    setAddBannerError(null);
    setAddSubmitting(true);
    try {
      const res: CreateEmployeeResult = await createEmployeeAccount(actor, addForm);
      if (res.ok && res.employee) {
        setAddSuccess({
          email: res.employee.email,
          fullName: res.employee.fullName,
          resetEmailSent: Boolean(res.resetEmailSent),
          linkedExistingAuth: Boolean(res.linkedExistingAuth),
          pendingFirstSignIn: false,
        });
        setPartialSetup(null);
        onNotify(
          res.linkedExistingAuth
            ? `${res.employee.fullName} added and linked to their existing login account.`
            : `Employee account created for ${res.employee.fullName}.`
        );
      } else if (res.ok && res.invite) {
        setAddSuccess({
          email: res.invite.email,
          fullName: res.invite.fullName,
          resetEmailSent: false,
          linkedExistingAuth: true,
          pendingFirstSignIn: true,
        });
        setPartialSetup(null);
        onNotify(
          `${res.invite.fullName} added for Dhanexa Employee Portal (activates automatically on first /employee sign-in).`
        );
      } else {
        setAddBannerError(res.error || 'Could not create employee account.');
        if (res.partialAuthCreated) {
          setPartialSetup(res.partialAuthCreated);
        }
      }
    } finally {
      setAddSubmitting(false);
    }
  };

  const handleRetryPartialSetup = async () => {
    if (!partialSetup) return;
    setAddBannerError(null);
    setAddSubmitting(true);
    try {
      const res = await completeEmployeeProfileSetup(actor, partialSetup.uid, addForm);
      if (res.ok && res.employee) {
        setAddSuccess({
          email: res.employee.email,
          fullName: res.employee.fullName,
          resetEmailSent: Boolean(res.resetEmailSent),
        });
        setPartialSetup(null);
        onNotify(`Setup completed for ${res.employee.fullName}.`);
      } else {
        setAddBannerError(res.error || 'Could not finish saving the employee profile.');
      }
    } finally {
      setAddSubmitting(false);
    }
  };

  const openEditModal = (emp: EmployeeRecord) => {
    setEditTarget(emp);
    setEditForm({
      employeeId: emp.employeeId,
      fullName: emp.fullName,
      email: emp.email,
      phone: emp.phone,
      department: emp.department,
      designation: emp.designation,
      joiningDate: emp.joiningDate,
    });
    setEditErrors({});
    setEditBannerError(null);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    const check = validateEmployeeForm(editForm);
    if (!check.isValid) {
      setEditErrors(check.errors);
      return;
    }

    setEditErrors({});
    setEditBannerError(null);
    setEditSubmitting(true);
    try {
      await updateEmployeeProfileByHr(actor, editTarget, {
        fullName: editForm.fullName,
        email: editForm.email,
        phone: editForm.phone,
        department: editForm.department,
        designation: editForm.designation,
        joiningDate: editForm.joiningDate,
      });
      onNotify(`Updated details for ${editForm.fullName.trim()}.`);
      setEditTarget(null);
    } catch (err) {
      setEditBannerError(toFriendlyHrError(err, 'Could not update employee details.'));
    } finally {
      setEditSubmitting(false);
    }
  };

  const handleToggleActive = async (emp: EmployeeRecord) => {
    setBusyUid(emp.uid);
    try {
      await setEmployeeActiveStatus(actor, emp, !emp.active);
      onNotify(
        !emp.active
          ? `${emp.fullName} has been reactivated.`
          : `${emp.fullName} has been deactivated and blocked from portal access.`
      );
    } catch (err) {
      onNotify(toFriendlyHrError(err, 'Could not update employee status.'));
    } finally {
      setBusyUid(null);
    }
  };

  const openPermanentDeleteModal = (emp: EmployeeRecord) => {
    setDeleteTarget(emp);
    setDeleteError(null);
  };

  const handleConfirmPermanentDelete = async () => {
    if (!deleteTarget) return;
    setDeleteError(null);
    setDeleteSubmitting(true);
    setBusyUid(deleteTarget.uid);
    try {
      await deleteEmployeePermanently(actor, deleteTarget);
      onNotify(
        `${deleteTarget.fullName} (${deleteTarget.employeeId}) removed from portals; full join/exit archive saved in database.`
      );
      setDeleteTarget(null);
    } catch (err) {
      setDeleteError(
        toFriendlyHrError(err, 'Could not permanently delete this employee right now.')
      );
    } finally {
      setDeleteSubmitting(false);
      setBusyUid(null);
    }
  };

  const handleResendPasswordLink = async (emp: { uid?: string; email: string }) => {
    setBusyUid(emp.uid || emp.email);
    try {
      await sendEmployeePasswordReset(emp.email);
      onNotify(`Password setup email sent to ${emp.email}.`);
    } catch (err) {
      onNotify(toFriendlyHrError(err, 'Could not send password reset email.'));
    } finally {
      setBusyUid(null);
    }
  };

  const handleCancelInvite = async (invite: EmployeeInviteRecord) => {
    setBusyUid(invite.email);
    try {
      await cancelEmployeeInvite(actor, invite);
      onNotify(`Removed pending activation for ${invite.fullName}.`);
    } catch (err) {
      onNotify(toFriendlyHrError(err, 'Could not cancel pending invite.'));
    } finally {
      setBusyUid(null);
    }
  };

  const handleLinkInviteNow = async (invite: EmployeeInviteRecord) => {
    setBusyUid(invite.email);
    try {
      const res = await activateEmployeeInviteFromExistingUser(actor, invite);
      onNotify(res.message);
    } catch (err) {
      onNotify(toFriendlyHrError(err, 'Could not link employee account right now.'));
    } finally {
      setBusyUid(null);
    }
  };

  const handleCopyEmployeePortalLink = async () => {
    const portalUrl =
      typeof window !== 'undefined' ? `${window.location.origin}/employee` : '/employee';
    try {
      await navigator.clipboard.writeText(portalUrl);
      onNotify(`Copied Employee Portal login link: ${portalUrl}`);
    } catch {
      onNotify(`Share this login link with the employee: ${portalUrl}`);
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar: Search + Filter + One Primary CTA */}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1 min-w-0">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, ID, email, or department..."
              aria-label="Search employees"
              className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
            />
          </div>

          <div className="inline-flex rounded-xl bg-slate-950 border border-slate-800 p-1 self-start">
            {(['all', 'active', 'inactive'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors cursor-pointer ${
                  statusFilter === status
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {status}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={openAddModal}
          className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Add Employee</span>
        </button>
      </div>

      {/* Pending First Sign-In (Emails linked from shared Firebase Auth project) */}
      {invites.length > 0 && (
        <section className="rounded-2xl bg-slate-900 border border-blue-500/35 p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-white">
                Ready for First Sign-In ({invites.length})
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                These emails already exist in your shared Firebase Auth project. After setting or resetting their password, ask them to sign in once at <span className="font-mono text-blue-400">/employee</span> — they will move into Active Employees automatically.
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopyEmployeePortalLink}
              className="px-3 py-1.5 rounded-lg bg-blue-500/15 hover:bg-blue-500/25 text-blue-400 border border-blue-500/35 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Copy /employee Link</span>
            </button>
          </div>

          <div className="divide-y divide-slate-800">
            {sortedInvites.map((inv) => (
              <div
                key={inv.email}
                className="py-3 first:pt-1 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <EmployeeAvatar fullName={inv.fullName} seed={inv.employeeId} size="sm" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold text-white truncate">{inv.fullName}</span>
                      <span className="text-[11px] font-mono text-slate-400">{inv.employeeId}</span>
                      <StatusChip status="pending" labelOverride="Pending Sign-In" />
                    </div>
                    <p className="text-[11px] text-slate-400 truncate">
                      {inv.email} · {inv.designation} ({inv.department})
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {actor.role === 'super_admin' && (
                    <button
                      type="button"
                      disabled={busyUid === inv.email}
                      onClick={() => handleLinkInviteNow(inv)}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 border border-emerald-500/35 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      title="Link immediately if this user has already signed in to Dhanexa"
                    >
                      <Link2 className="w-3.5 h-3.5" />
                      <span>Link Now</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busyUid === inv.email}
                    onClick={() => handleResendPasswordLink({ email: inv.email })}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-blue-400 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    title="Send password reset email (redirects to /employee after reset)"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>Reset Link</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyUid === inv.email}
                    onClick={() => handleCancelInvite(inv)}
                    className="px-2.5 py-1.5 rounded-lg bg-rose-950/50 hover:bg-rose-900/60 text-rose-300 border border-rose-500/30 text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Content */}
      {loading && employees.length === 0 ? (
        <HrSkeletonCards count={4} />
      ) : error ? (
        <HrErrorState message={error} onRetry={onRetry} />
      ) : filteredEmployees.length === 0 && invites.length === 0 ? (
        <HrEmptyState
          icon={Users}
          title={employees.length === 0 ? 'No employees added yet' : 'No matching employees'}
          hint={
            employees.length === 0
              ? 'Click "Add Employee" to create your first employee account and send their password setup email.'
              : 'Try adjusting your search query or status filter.'
          }
        />
      ) : filteredEmployees.length === 0 ? null : (
        <>
          {/* Desktop / Tablet Table */}
          <ResponsiveTableWrapper
            ariaLabel="Employees directory table"
            className="hidden md:block rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden"
            scrollClassName="max-h-[600px] overflow-y-auto"
          >
            <table className="w-full min-w-[780px] text-left text-xs">
                <thead className="sticky top-0 z-10 bg-slate-950 border-b border-slate-800 text-slate-400">
                  <tr>
                    <th className="py-3.5 px-4 font-semibold">Employee</th>
                    <th className="py-3.5 px-4 font-semibold">Department &amp; Role</th>
                    <th className="py-3.5 px-4 font-semibold">Contact</th>
                    <th className="py-3.5 px-4 font-semibold">Joined</th>
                    <th className="py-3.5 px-4 font-semibold">Status</th>
                    <th className="py-3.5 px-4 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {filteredEmployees.map((emp) => {
                    const adminAccess = activeAdminByUid.get(emp.uid);
                    const isProtectedFounder = isFounderExecutiveEmployee(emp);
                    const canRevokeAdmin =
                      Boolean(adminAccess) &&
                      Boolean(onRevokeAdminRole) &&
                      emp.uid !== actor.uid &&
                      !isProtectedFounder;
                    const deleteCheck = canPermanentlyDeleteEmployee(
                      emp,
                      actor.uid,
                      activeAdminUidSet,
                      isProtectedFounder
                    );
                    return (
                      <tr key={emp.uid} className="hover:bg-slate-800/40 transition-colors">
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            <EmployeeAvatar
                              fullName={emp.fullName}
                              seed={emp.employeeId}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-bold text-white truncate">
                                  {emp.fullName}
                                </span>
                                {adminAccess && (
                                  <span
                                    className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/35 inline-flex items-center gap-1 whitespace-nowrap"
                                    title="This employee also has an active record in the Admin Users collection"
                                  >
                                    <ShieldAlert className="w-3 h-3" />
                                    <span>Admin: {formatAdminRoleLabel(adminAccess.role)}</span>
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] font-mono text-slate-400">
                                {emp.employeeId}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-slate-200">{emp.designation}</div>
                          <div className="text-[11px] text-slate-400">{emp.department}</div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="text-slate-200">{emp.email}</div>
                          <div className="text-[11px] text-slate-400">{emp.phone}</div>
                        </td>
                        <td className="py-3.5 px-4 text-slate-300 whitespace-nowrap">
                          {formatJoiningCalendarDate(emp.joiningDate)}
                        </td>
                        <td className="py-3.5 px-4">
                          <StatusChip status={emp.active ? 'active' : 'inactive'} />
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {canRevokeAdmin && adminAccess && (
                              <button
                                type="button"
                                disabled={busyUid === emp.uid}
                                onClick={() => handleRevokeAdminAccess(adminAccess)}
                                className="px-2.5 py-1.5 rounded-lg bg-amber-950/60 hover:bg-amber-900/70 text-amber-300 border border-amber-500/40 font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                title="Remove Admin Portal role while keeping this person as an Active Employee"
                              >
                                <ShieldOff className="w-3.5 h-3.5" />
                                <span>Revoke Admin</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openEditModal(emp)}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold inline-flex items-center gap-1 cursor-pointer"
                              title="Edit details"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              disabled={busyUid === emp.uid}
                              onClick={() => handleResendPasswordLink(emp)}
                              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-blue-400 cursor-pointer disabled:opacity-50"
                              title="Send password reset email"
                              aria-label={`Send password reset email to ${emp.fullName}`}
                            >
                              <KeyRound className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={busyUid === emp.uid}
                              onClick={() => handleToggleActive(emp)}
                              className={`px-2.5 py-1.5 rounded-lg font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                                emp.active
                                  ? 'bg-rose-950/50 hover:bg-rose-900/60 text-rose-300 border border-rose-500/30'
                                  : 'bg-emerald-950/50 hover:bg-emerald-900/60 text-emerald-300 border border-emerald-500/30'
                              }`}
                            >
                              {emp.active ? (
                                <>
                                  <UserMinus className="w-3.5 h-3.5" />
                                  <span>Deactivate</span>
                                </>
                              ) : (
                                <>
                                  <UserCheck className="w-3.5 h-3.5" />
                                  <span>Activate</span>
                                </>
                              )}
                            </button>
                            {!emp.active && (
                              <button
                                type="button"
                                disabled={busyUid === emp.uid || !deleteCheck.allowed}
                                onClick={() => openPermanentDeleteModal(emp)}
                                title={
                                  deleteCheck.allowed
                                    ? 'Permanently delete inactive employee and all HR records'
                                    : deleteCheck.reason
                                }
                                aria-label={`Permanently delete ${emp.fullName}`}
                                className="px-2.5 py-1.5 rounded-lg bg-rose-950/60 hover:bg-rose-900/70 text-rose-300 border border-rose-500/40 font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Delete</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
          </ResponsiveTableWrapper>

          {/* Mobile Stacked Cards */}
          <div className="md:hidden space-y-3">
            {filteredEmployees.map((emp) => {
              const adminAccess = activeAdminByUid.get(emp.uid);
              const isProtectedFounder = isFounderExecutiveEmployee(emp);
              const canRevokeAdmin =
                Boolean(adminAccess) &&
                Boolean(onRevokeAdminRole) &&
                emp.uid !== actor.uid &&
                !isProtectedFounder;
              const deleteCheck = canPermanentlyDeleteEmployee(
                emp,
                actor.uid,
                activeAdminUidSet,
                isProtectedFounder
              );
              return (
                <div
                  key={emp.uid}
                  className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <EmployeeAvatar fullName={emp.fullName} seed={emp.employeeId} size="md" />
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-white truncate">{emp.fullName}</p>
                        <p className="text-xs text-slate-400 truncate">
                          {emp.employeeId} · {emp.designation}
                        </p>
                        {adminAccess && (
                          <span className="mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/35 inline-flex items-center gap-1">
                            <ShieldAlert className="w-3 h-3" />
                            <span>Admin: {formatAdminRoleLabel(adminAccess.role)}</span>
                          </span>
                        )}
                      </div>
                    </div>
                    <StatusChip status={emp.active ? 'active' : 'inactive'} />
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs text-slate-300 bg-slate-950 rounded-xl p-3 border border-slate-800">
                    <div>
                      <span className="text-[10px] text-slate-400 block">Department</span>
                      <span className="font-medium">{emp.department}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block">Joined</span>
                      <span className="font-medium">{formatJoiningCalendarDate(emp.joiningDate)}</span>
                    </div>
                    <div className="col-span-2">
                      <span className="text-[10px] text-slate-400 block">Email &amp; Phone</span>
                      <span className="font-medium break-all">{emp.email}</span>
                      <span className="block text-slate-400">{emp.phone}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {canRevokeAdmin && adminAccess && (
                      <button
                        type="button"
                        disabled={busyUid === emp.uid}
                        onClick={() => handleRevokeAdminAccess(adminAccess)}
                        className="w-full py-2 px-3 rounded-xl bg-amber-950/60 hover:bg-amber-900/70 text-amber-300 border border-amber-500/40 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <ShieldOff className="w-3.5 h-3.5" />
                        <span>Revoke Admin Role (Keep as Employee)</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openEditModal(emp)}
                      className="flex-1 min-h-[40px] py-2 px-3 rounded-xl bg-slate-800 text-xs font-semibold text-white cursor-pointer"
                    >
                      Edit Details
                    </button>
                    <button
                      type="button"
                      disabled={busyUid === emp.uid}
                      onClick={() => handleToggleActive(emp)}
                      className={`flex-1 min-h-[40px] py-2 px-3 rounded-xl text-xs font-semibold cursor-pointer ${
                        emp.active
                          ? 'bg-rose-950/50 text-rose-300 border border-rose-500/30'
                          : 'bg-emerald-950/50 text-emerald-300 border border-emerald-500/30'
                      }`}
                    >
                      {emp.active ? 'Deactivate' : 'Activate'}
                    </button>
                    {!emp.active && (
                      <button
                        type="button"
                        disabled={busyUid === emp.uid || !deleteCheck.allowed}
                        onClick={() => openPermanentDeleteModal(emp)}
                        title={
                          deleteCheck.allowed
                            ? 'Permanently delete inactive employee'
                            : deleteCheck.reason
                        }
                        className="flex-1 min-h-[40px] py-2 px-3 rounded-xl bg-rose-950/60 hover:bg-rose-900/70 text-rose-300 border border-rose-500/40 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Add Employee Modal (Single-Column Form + Success Card + Complete Setup Recovery) */}
      {addOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
          <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto overscroll-contain rounded-2xl bg-slate-900 border border-slate-700 p-5 sm:p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-extrabold text-white">
                {addSuccess ? 'Employee Account Ready' : 'Add New Employee'}
              </h3>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                aria-label="Close modal"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {addSuccess ? (
              <div className="space-y-4 text-center py-2">
                <div className="w-12 h-12 mx-auto rounded-2xl bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center text-emerald-400">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div className="space-y-1.5">
                  <p className="text-sm font-bold text-white">{addSuccess.fullName}</p>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {addSuccess.linkedExistingAuth
                      ? addSuccess.pendingFirstSignIn
                        ? `Employee added for Dhanexa! ${addSuccess.email} already has a login in your shared Firebase project, so they can sign in directly at /employee with their existing password (or use Forgot password). Their Dhanexa profile will activate automatically on first sign-in.`
                        : `Employee added and linked to their existing login account (${addSuccess.email}). They can sign in directly at /employee right now.`
                      : addSuccess.resetEmailSent
                      ? `Account created, password setup email sent to ${addSuccess.email}.`
                      : `Account created for ${addSuccess.email}. Use the password reset button to resend their setup email.`}
                  </p>
                </div>
                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={openAddModal}
                    className="flex-1 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white cursor-pointer"
                  >
                    Add Another
                  </button>
                  <button
                    type="button"
                    onClick={() => setAddOpen(false)}
                    className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-bold text-white cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleCreateEmployee} noValidate className="space-y-3.5 text-xs">
                {addBannerError && (
                  <div
                    role="alert"
                    className="rounded-xl bg-rose-950/50 border border-rose-500/40 p-3 text-rose-200 leading-relaxed"
                  >
                    {addBannerError}
                  </div>
                )}

                {partialSetup && (
                  <div className="rounded-xl bg-amber-950/40 border border-amber-500/40 p-3.5 space-y-2.5">
                    <p className="text-amber-200 font-semibold">
                      Login account created, but profile saving needs a retry:
                    </p>
                    <div className="text-[11px] font-mono text-slate-300 space-y-0.5 break-all">
                      <div>Email: {partialSetup.email}</div>
                    </div>
                    <button
                      type="button"
                      disabled={addSubmitting}
                      onClick={handleRetryPartialSetup}
                      className="w-full py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold cursor-pointer"
                    >
                      {addSubmitting ? 'Completing setup...' : 'Complete setup'}
                    </button>
                  </div>
                )}

                <div>
                  <label htmlFor="add-emp-id" className="block font-semibold text-slate-300 mb-1">
                    Employee ID *
                  </label>
                  <input
                    id="add-emp-id"
                    type="text"
                    value={addForm.employeeId}
                    onChange={(e) => setAddForm((f) => ({ ...f, employeeId: e.target.value }))}
                    placeholder="e.g. DX-101"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white uppercase focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                  />
                  {addErrors.employeeId && (
                    <p className="text-rose-400 mt-1">{addErrors.employeeId}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="add-emp-name" className="block font-semibold text-slate-300 mb-1">
                    Full Name *
                  </label>
                  <input
                    id="add-emp-name"
                    type="text"
                    value={addForm.fullName}
                    onChange={(e) => setAddForm((f) => ({ ...f, fullName: e.target.value }))}
                    placeholder="e.g. Priya Mohanty"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                  />
                  {addErrors.fullName && <p className="text-rose-400 mt-1">{addErrors.fullName}</p>}
                </div>

                <div>
                  <label
                    htmlFor="add-emp-email"
                    className="block font-semibold text-slate-300 mb-1"
                  >
                    Work Email *
                  </label>
                  <input
                    id="add-emp-email"
                    type="email"
                    value={addForm.email}
                    onChange={(e) => setAddForm((f) => ({ ...f, email: e.target.value }))}
                    placeholder="name@dhanexatechnologies.site"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                  />
                  {addErrors.email && <p className="text-rose-400 mt-1">{addErrors.email}</p>}
                </div>

                <div>
                  <label
                    htmlFor="add-emp-phone"
                    className="block font-semibold text-slate-300 mb-1"
                  >
                    Phone Number (10 digits) *
                  </label>
                  <input
                    id="add-emp-phone"
                    type="tel"
                    value={addForm.phone}
                    onChange={(e) => setAddForm((f) => ({ ...f, phone: e.target.value }))}
                    placeholder="9876543210"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                  />
                  {addErrors.phone && <p className="text-rose-400 mt-1">{addErrors.phone}</p>}
                </div>

                <div>
                  <label
                    htmlFor="add-emp-dept"
                    className="block font-semibold text-slate-300 mb-1"
                  >
                    Department *
                  </label>
                  <input
                    id="add-emp-dept"
                    type="text"
                    value={addForm.department}
                    onChange={(e) => setAddForm((f) => ({ ...f, department: e.target.value }))}
                    placeholder="e.g. Engineering"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                  />
                  {addErrors.department && (
                    <p className="text-rose-400 mt-1">{addErrors.department}</p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="add-emp-desig"
                    className="block font-semibold text-slate-300 mb-1"
                  >
                    Designation *
                  </label>
                  <input
                    id="add-emp-desig"
                    type="text"
                    value={addForm.designation}
                    onChange={(e) => setAddForm((f) => ({ ...f, designation: e.target.value }))}
                    placeholder="e.g. Software Developer"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                  />
                  {addErrors.designation && (
                    <p className="text-rose-400 mt-1">{addErrors.designation}</p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="add-emp-joining"
                    className="block font-semibold text-slate-300 mb-1"
                  >
                    Joining Date *
                  </label>
                  <input
                    id="add-emp-joining"
                    type="date"
                    value={addForm.joiningDate}
                    onChange={(e) => setAddForm((f) => ({ ...f, joiningDate: e.target.value }))}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                  />
                  {addErrors.joiningDate && (
                    <p className="text-rose-400 mt-1">{addErrors.joiningDate}</p>
                  )}
                </div>

                <div className="flex justify-end gap-2 pt-3">
                  <button
                    type="button"
                    onClick={() => setAddOpen(false)}
                    className="px-4 py-2.5 rounded-xl bg-slate-800 text-slate-200 font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={addSubmitting}
                    className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white font-bold cursor-pointer"
                  >
                    {addSubmitting ? 'Creating account...' : 'Create Employee Account'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Edit Employee Modal */}
      {editTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
          <form
            onSubmit={handleSaveEdit}
            noValidate
            className="w-full max-w-md max-h-[90dvh] overflow-y-auto overscroll-contain rounded-2xl bg-slate-900 border border-slate-700 p-5 sm:p-6 space-y-3.5 text-xs shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2 pb-1">
              <div>
                <h3 className="text-base font-extrabold text-white">Edit Employee Details</h3>
                <p className="text-[11px] text-slate-400">Employee ID: {editTarget.employeeId}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                aria-label="Close modal"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {editBannerError && (
              <div className="rounded-xl bg-rose-950/50 border border-rose-500/40 p-3 text-rose-200">
                {editBannerError}
              </div>
            )}

            <div>
              <label htmlFor="edit-emp-name" className="block font-semibold text-slate-300 mb-1">
                Full Name *
              </label>
              <input
                id="edit-emp-name"
                type="text"
                value={editForm.fullName}
                onChange={(e) => setEditForm((f) => ({ ...f, fullName: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white"
              />
              {editErrors.fullName && <p className="text-rose-400 mt-1">{editErrors.fullName}</p>}
            </div>

            <div>
              <label htmlFor="edit-emp-email" className="block font-semibold text-slate-300 mb-1">
                Work Email *
              </label>
              <input
                id="edit-emp-email"
                type="email"
                value={editForm.email}
                onChange={(e) => setEditForm((f) => ({ ...f, email: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white"
              />
              {editErrors.email && <p className="text-rose-400 mt-1">{editErrors.email}</p>}
            </div>

            <div>
              <label htmlFor="edit-emp-phone" className="block font-semibold text-slate-300 mb-1">
                Phone Number *
              </label>
              <input
                id="edit-emp-phone"
                type="tel"
                value={editForm.phone}
                onChange={(e) => setEditForm((f) => ({ ...f, phone: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white"
              />
              {editErrors.phone && <p className="text-rose-400 mt-1">{editErrors.phone}</p>}
            </div>

            <div>
              <label htmlFor="edit-emp-dept" className="block font-semibold text-slate-300 mb-1">
                Department *
              </label>
              <input
                id="edit-emp-dept"
                type="text"
                value={editForm.department}
                onChange={(e) => setEditForm((f) => ({ ...f, department: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white"
              />
              {editErrors.department && (
                <p className="text-rose-400 mt-1">{editErrors.department}</p>
              )}
            </div>

            <div>
              <label htmlFor="edit-emp-desig" className="block font-semibold text-slate-300 mb-1">
                Designation *
              </label>
              <input
                id="edit-emp-desig"
                type="text"
                value={editForm.designation}
                onChange={(e) => setEditForm((f) => ({ ...f, designation: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white"
              />
              {editErrors.designation && (
                <p className="text-rose-400 mt-1">{editErrors.designation}</p>
              )}
            </div>

            <div>
              <label htmlFor="edit-emp-join" className="block font-semibold text-slate-300 mb-1">
                Joining Date *
              </label>
              <input
                id="edit-emp-join"
                type="date"
                value={editForm.joiningDate}
                onChange={(e) => setEditForm((f) => ({ ...f, joiningDate: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white"
              />
              {editErrors.joiningDate && (
                <p className="text-rose-400 mt-1">{editErrors.joiningDate}</p>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-3">
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="px-4 py-2.5 rounded-xl bg-slate-800 text-slate-200 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={editSubmitting}
                className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white font-bold cursor-pointer"
              >
                {editSubmitting ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Permanent Delete Inactive Employee Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-emp-modal-title"
        >
          <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto overscroll-contain rounded-2xl bg-slate-900 border border-rose-500/40 p-5 sm:p-6 space-y-4 text-xs shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/35 flex items-center justify-center text-rose-400 shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 id="delete-emp-modal-title" className="text-base font-extrabold text-white">
                    Permanently Delete Employee?
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Removes from portals · Database history preserved
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={deleteSubmitting}
                onClick={() => setDeleteTarget(null)}
                aria-label="Close modal"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0 disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl bg-slate-950 border border-slate-800 p-3.5 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-white text-sm truncate">
                  {deleteTarget.fullName}
                </span>
                <span className="text-[11px] font-mono text-slate-400 shrink-0">
                  {deleteTarget.employeeId}
                </span>
              </div>
              <p className="text-slate-300 truncate">{deleteTarget.email}</p>
              <p className="text-[11px] text-slate-400">
                {deleteTarget.designation} · {deleteTarget.department}
              </p>
            </div>

            <p className="text-slate-300 leading-relaxed">
              This will permanently remove this inactive employee from the HR/Admin &amp; Employee portals (including active attendance, leaves, payslips, documents, and resignation lists) and free Employee ID{' '}
              <span className="font-mono font-bold text-white">{deleteTarget.employeeId}</span> for future reuse. A complete join/exit &amp; HR history archive will stay saved in the Firestore database (<span className="font-mono">employeeArchives</span>) for future reference.
            </p>

            {deleteError && (
              <div
                role="alert"
                className="rounded-xl bg-rose-950/50 border border-rose-500/40 p-3 text-rose-200 leading-relaxed"
              >
                {deleteError}
              </div>
            )}

            <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={deleteSubmitting}
                onClick={() => setDeleteTarget(null)}
                className="min-h-[42px] px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteSubmitting}
                onClick={handleConfirmPermanentDelete}
                className="min-h-[42px] px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{deleteSubmitting ? 'Deleting permanently...' : 'Permanently Delete'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/* ==================== 3. HR ATTENDANCE & MONTHLY REPORT VIEW ==================== */

interface AdminHrAttendanceViewProps {
  actor: AdminActor;
  employees: EmployeeRecord[];
  attendance: AttendanceRecord[];
  leaves: LeaveApplication[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onNotify: (msg: string) => void;
}

export const AdminHrAttendanceView: React.FC<AdminHrAttendanceViewProps> = ({
  actor,
  employees,
  attendance,
  leaves,
  loading,
  error,
  onRetry,
  onNotify,
}) => {
  const todayIst = getIstDateKey();
  const [subTab, setSubTab] = useState<'records' | 'monthly-report'>('records');
  const [filterMode, setFilterMode] = useState<'date' | 'month'>('date');
  const [selectedDate, setSelectedDate] = useState<string>(todayIst);
  const [selectedMonth, setSelectedMonth] = useState<string>(() => getIstMonthKey());
  const [missingOnly, setMissingOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [expandedReportUids, setExpandedReportUids] = useState<Set<string>>(() => new Set());

  // HR Correction Modal state
  const [correctOpen, setCorrectOpen] = useState(false);
  const [correctEmpUid, setCorrectEmpUid] = useState('');
  const [correctDate, setCorrectDate] = useState(todayIst);
  const [correctIn, setCorrectIn] = useState('09:30');
  const [correctOut, setCorrectOut] = useState('18:30');
  const [correctDayTypeMode, setCorrectDayTypeMode] = useState<'auto' | AttendanceDayType>('auto');
  const [correctNote, setCorrectNote] = useState('');
  const [correctExisting, setCorrectExisting] = useState<AttendanceRecord | null>(null);
  const [correctSaving, setCorrectSaving] = useState(false);
  const [correctErr, setCorrectErr] = useState<string | null>(null);

  const employeeMap = useMemo(() => {
    const map = new Map<string, EmployeeRecord>();
    for (const e of employees) map.set(e.uid, e);
    return map;
  }, [employees]);

  const missingPunchOutCount = useMemo(
    () => attendance.filter((rec) => isMissingPunchOut(rec, todayIst)).length,
    [attendance, todayIst]
  );

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase();
    return attendance.filter((rec) => {
      if (missingOnly) {
        if (!isMissingPunchOut(rec, todayIst)) return false;
      } else if (filterMode === 'date') {
        if (rec.workDate !== selectedDate) return false;
      } else {
        if (!rec.workDate.startsWith(`${selectedMonth}-`)) return false;
      }

      if (!q) return true;
      const emp = employeeMap.get(rec.employeeUid);
      return (
        rec.employeeId.toLowerCase().includes(q) ||
        (emp?.fullName || '').toLowerCase().includes(q) ||
        (emp?.department || '').toLowerCase().includes(q)
      );
    });
  }, [attendance, missingOnly, filterMode, selectedDate, selectedMonth, search, employeeMap, todayIst]);

  const reportRows = useMemo(
    () => buildMonthlyAttendanceReport(employees, attendance, leaves, selectedMonth, todayIst),
    [employees, attendance, leaves, selectedMonth, todayIst]
  );

  const toggleReportRow = (uid: string) => {
    setExpandedReportUids((prev) => {
      const next = new Set(prev);
      if (next.has(uid)) {
        next.delete(uid);
      } else {
        next.add(uid);
      }
      return next;
    });
  };

  const allReportExpanded =
    reportRows.length > 0 && reportRows.every((r) => expandedReportUids.has(r.employeeUid));

  const handleToggleAllReportRows = () => {
    if (allReportExpanded) {
      setExpandedReportUids(new Set());
    } else {
      setExpandedReportUids(new Set(reportRows.map((r) => r.employeeUid)));
    }
  };

  const openCorrectionForRecord = (rec: AttendanceRecord) => {
    setCorrectExisting(rec);
    setCorrectEmpUid(rec.employeeUid);
    setCorrectDate(rec.workDate);
    setCorrectIn(extractIstTimeInputValue(rec.punchInAt) || '09:30');
    setCorrectOut(extractIstTimeInputValue(rec.punchOutAt) || '');
    setCorrectDayTypeMode(rec.attendanceType || 'auto');
    setCorrectNote(rec.editNote || '');
    setCorrectErr(null);
    setCorrectOpen(true);
  };

  const openNewCorrection = () => {
    const firstActive = employees.find((e) => e.active) || employees[0];
    setCorrectExisting(null);
    setCorrectEmpUid(firstActive?.uid || '');
    setCorrectDate(filterMode === 'date' ? selectedDate : todayIst);
    setCorrectIn('09:30');
    setCorrectOut('18:30');
    setCorrectDayTypeMode('auto');
    setCorrectNote('');
    setCorrectErr(null);
    setCorrectOpen(true);
  };

  const previewAutoDayType: AttendanceDayType = useMemo(() => {
    const dt = buildIstDateFromDateAndTime(correctDate, correctIn);
    return dt && isHalfDayIstTime(dt) ? 'half_day' : 'full_day';
  }, [correctDate, correctIn]);

  const handleSaveCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    const emp = employeeMap.get(correctEmpUid);
    if (!emp) {
      setCorrectErr('Please choose an employee.');
      return;
    }
    setCorrectErr(null);
    setCorrectSaving(true);
    try {
      await hrCorrectAttendance(actor, {
        employee: emp,
        workDate: correctDate,
        punchInHHMM: correctIn,
        punchOutHHMM: correctOut,
        attendanceTypeOverride: correctDayTypeMode === 'auto' ? undefined : correctDayTypeMode,
        editNote: correctNote,
        existingRecord: correctExisting,
      });
      onNotify(`Attendance updated for ${emp.fullName} (${formatIstShortDate(correctDate)}).`);
      setCorrectOpen(false);
    } catch (err) {
      setCorrectErr(toFriendlyHrError(err, 'Could not save attendance correction.'));
    } finally {
      setCorrectSaving(false);
    }
  };

  const triggerCsvDownload = (csv: string, filename: string) => {
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleDownloadMonthlyCsv = () => {
    const csv = formatMonthlyAttendanceCsv(reportRows, selectedMonth);
    triggerCsvDownload(csv, `dhanexa-attendance-${selectedMonth}.csv`);
    onNotify(`Downloaded monthly attendance CSV (with Date & Time logs) for ${selectedMonth}.`);
  };

  const handleDownloadEmployeeCsv = (row: MonthlyAttendanceReportRow) => {
    const csv = formatEmployeeMonthlyAttendanceCsv(row, selectedMonth);
    const safeId = row.employeeId.replace(/[^A-Za-z0-9_-]/g, '');
    const safeName = row.fullName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 32);
    triggerCsvDownload(
      csv,
      `dhanexa-attendance-${selectedMonth}-${safeId || 'emp'}${safeName ? `-${safeName}` : ''}.csv`
    );
    onNotify(`Downloaded ${row.fullName}'s attendance CSV (Date & Time) for ${selectedMonth}.`);
  };

  return (
    <div className="space-y-5">
      {/* Sub-navigation + Primary Action */}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex rounded-xl bg-slate-950 border border-slate-800 p-1 self-start">
          <button
            type="button"
            onClick={() => setSubTab('records')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              subTab === 'records' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Attendance Log
          </button>
          <button
            type="button"
            onClick={() => setSubTab('monthly-report')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              subTab === 'monthly-report'
                ? 'bg-blue-600 text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Monthly Report &amp; CSV
          </button>
        </div>

        {subTab === 'records' ? (
          <button
            type="button"
            disabled={employees.length === 0}
            onClick={openNewCorrection}
            className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>Correct / Add Entry</span>
          </button>
        ) : (
          <button
            type="button"
            disabled={reportRows.length === 0}
            onClick={handleDownloadMonthlyCsv}
            className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download CSV</span>
          </button>
        )}
      </div>

      {loading && attendance.length === 0 ? (
        <HrSkeletonCards count={4} />
      ) : error ? (
        <HrErrorState message={error} onRetry={onRetry} />
      ) : subTab === 'records' ? (
        <>
          {/* Filters */}
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search employee or department..."
                aria-label="Search attendance"
                className="w-full pl-10 pr-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500"
              />
            </div>

            <div className="inline-flex rounded-xl bg-slate-950 border border-slate-800 p-1">
              <button
                type="button"
                onClick={() => {
                  setFilterMode('date');
                  setMissingOnly(false);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  filterMode === 'date' && !missingOnly
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                By Date
              </button>
              <button
                type="button"
                onClick={() => {
                  setFilterMode('month');
                  setMissingOnly(false);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  filterMode === 'month' && !missingOnly
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                By Month
              </button>
            </div>

            {!missingOnly && filterMode === 'date' && (
              <input
                type="date"
                aria-label="Filter by date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value || todayIst)}
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
              />
            )}

            {!missingOnly && filterMode === 'month' && (
              <input
                type="month"
                aria-label="Filter by month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value || getIstMonthKey())}
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
              />
            )}

            <button
              type="button"
              onClick={() => setMissingOnly((v) => !v)}
              className={`px-3 py-2 rounded-xl text-xs font-semibold border inline-flex items-center gap-1.5 cursor-pointer ${
                missingOnly
                  ? 'bg-amber-500/20 border-amber-500/45 text-amber-300'
                  : 'bg-slate-950 border-slate-700 text-slate-300 hover:text-white'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
              <span>Missing punch-out ({missingPunchOutCount})</span>
            </button>
          </div>

          {filteredRecords.length === 0 ? (
            <HrEmptyState
              icon={Clock}
              title="No attendance entries found"
              hint={
                missingOnly
                  ? 'Great news — there are no missing punch-out records.'
                  : 'Try another date or month, or add a manual correction above.'
              }
            />
          ) : (
            <>
              {/* Desktop Table */}
              <ResponsiveTableWrapper
                ariaLabel="Daily attendance records table"
                className="hidden md:block rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden"
                scrollClassName="max-h-[580px] overflow-y-auto"
              >
                <table className="w-full min-w-[760px] text-left text-xs">
                    <thead className="sticky top-0 z-10 bg-slate-950 border-b border-slate-800 text-slate-400">
                      <tr>
                        <th className="py-3.5 px-4 font-semibold">Employee</th>
                        <th className="py-3.5 px-4 font-semibold">Date</th>
                        <th className="py-3.5 px-4 font-semibold">Punch In</th>
                        <th className="py-3.5 px-4 font-semibold">Punch Out</th>
                        <th className="py-3.5 px-4 font-semibold">Hours</th>
                        <th className="py-3.5 px-4 font-semibold">Status</th>
                        <th className="py-3.5 px-4 font-semibold text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800">
                      {filteredRecords.map((rec) => {
                        const emp = employeeMap.get(rec.employeeUid);
                        const missingOut = isMissingPunchOut(rec, todayIst);
                        const isWorking = Boolean(
                          rec.punchInAt && !rec.punchOutAt && rec.workDate === todayIst
                        );
                        const dayType = resolveAttendanceDayType(rec);
                        const hoursLabel =
                          rec.punchInAt && rec.punchOutAt
                            ? formatDurationMinutes(
                                computeWorkedMinutes(rec.punchInAt, rec.punchOutAt)
                              )
                            : isWorking
                            ? 'Working'
                            : '—';

                        return (
                          <tr key={rec.id} className="hover:bg-slate-800/40 transition-colors">
                            <td className="py-3.5 px-4">
                              <div className="flex items-center gap-2.5">
                                <EmployeeAvatar
                                  fullName={emp?.fullName || rec.employeeId}
                                  seed={rec.employeeId}
                                  size="sm"
                                />
                                <div className="min-w-0">
                                  <div className="font-bold text-white truncate">
                                    {emp?.fullName || 'Employee'}
                                  </div>
                                  <div className="text-[11px] text-slate-400">
                                    {rec.employeeId}
                                    {emp?.department ? ` · ${emp.department}` : ''}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="py-3.5 px-4 text-slate-200 whitespace-nowrap">
                              {formatIstShortDate(rec.workDate)}
                            </td>
                            <td className="py-3.5 px-4 font-medium text-white whitespace-nowrap">
                              {formatIstTime(rec.punchInAt)}
                            </td>
                            <td className="py-3.5 px-4 font-medium text-white whitespace-nowrap">
                              {formatIstTime(rec.punchOutAt)}
                            </td>
                            <td className="py-3.5 px-4 font-semibold text-slate-200 tabular-nums whitespace-nowrap">
                              {hoursLabel}
                            </td>
                            <td className="py-3.5 px-4">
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
                                {rec.editedByUid ? (
                                  <span className="text-[10px] text-slate-400">(Edited)</span>
                                ) : null}
                              </div>
                            </td>
                            <td className="py-3.5 px-4 text-right">
                              <button
                                type="button"
                                onClick={() => openCorrectionForRecord(rec)}
                                className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold cursor-pointer"
                              >
                                Correct
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
              </ResponsiveTableWrapper>

              {/* Mobile Stacked Cards */}
              <div className="md:hidden space-y-3">
                {filteredRecords.map((rec) => {
                  const emp = employeeMap.get(rec.employeeUid);
                  const missingOut = isMissingPunchOut(rec, todayIst);
                  const isWorking = Boolean(
                    rec.punchInAt && !rec.punchOutAt && rec.workDate === todayIst
                  );
                  const dayType = resolveAttendanceDayType(rec);
                  return (
                    <div
                      key={rec.id}
                      className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-bold text-white">
                            {emp?.fullName || rec.employeeId}
                          </p>
                          <p className="text-xs text-slate-400">
                            {formatIstShortDate(rec.workDate)} · {rec.employeeId}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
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
                      </div>
                      <div className="flex items-center justify-between text-xs text-slate-300 bg-slate-950 rounded-xl p-3 border border-slate-800">
                        <span>In: {formatIstTime(rec.punchInAt)}</span>
                        <span>Out: {formatIstTime(rec.punchOutAt)}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => openCorrectionForRecord(rec)}
                        className="w-full py-2 rounded-xl bg-slate-800 text-xs font-semibold text-white cursor-pointer"
                      >
                        Correct Entry
                      </button>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </>
      ) : (
        /* Monthly Report & CSV Tab */
        <div className="space-y-4">
          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-white">Monthly Attendance Summary</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Click any employee to view daily Date &amp; Time (IST) logs. Download CSV includes both the summary and every employee’s full date &amp; punch times.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {reportRows.length > 0 && (
                <button
                  type="button"
                  onClick={handleToggleAllReportRows}
                  className="px-3 py-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-200 cursor-pointer"
                >
                  {allReportExpanded ? 'Collapse All Dates' : 'Expand All Dates'}
                </button>
              )}
              <input
                type="month"
                aria-label="Report month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value || getIstMonthKey())}
                className="px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs font-semibold text-white"
              />
            </div>
          </div>

          {reportRows.length === 0 ? (
            <HrEmptyState
              icon={FileText}
              title="No employees to report"
              hint="Add employees first to generate a monthly attendance report."
            />
          ) : (
            <>
              <ResponsiveTableWrapper
                ariaLabel="Monthly attendance summary table"
                className="hidden md:block rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden"
              >
                <table className="w-full min-w-[740px] text-left text-xs">
                  <thead className="sticky top-0 bg-slate-950 border-b border-slate-800 text-slate-400">
                    <tr>
                      <th className="py-3.5 px-4 font-semibold">Employee</th>
                      <th className="py-3.5 px-4 font-semibold">Department</th>
                      <th className="py-3.5 px-4 font-semibold text-right">Days Present</th>
                      <th className="py-3.5 px-4 font-semibold text-right">Total Hours</th>
                      <th className="py-3.5 px-4 font-semibold text-right">
                        Approved Leave Days
                      </th>
                      <th className="py-3.5 px-4 font-semibold text-right">Date &amp; Time / CSV</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {reportRows.map((row) => {
                      const isExpanded = expandedReportUids.has(row.employeeUid);
                      return (
                        <React.Fragment key={row.employeeUid}>
                          <tr className="hover:bg-slate-800/40 transition-colors">
                            <td className="py-3.5 px-4">
                              <button
                                type="button"
                                onClick={() => toggleReportRow(row.employeeUid)}
                                aria-expanded={isExpanded}
                                className="flex items-center gap-2.5 text-left group cursor-pointer"
                              >
                                <span className="w-6 h-6 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-center text-slate-400 group-hover:text-blue-400 group-hover:border-blue-500/40 shrink-0 transition-colors">
                                  {isExpanded ? (
                                    <ChevronDown className="w-3.5 h-3.5" />
                                  ) : (
                                    <ChevronRight className="w-3.5 h-3.5" />
                                  )}
                                </span>
                                <div>
                                  <div className="font-bold text-white group-hover:text-blue-400 transition-colors">
                                    {row.fullName}
                                  </div>
                                  <div className="text-[11px] font-mono text-slate-400">
                                    {row.employeeId}
                                  </div>
                                </div>
                              </button>
                            </td>
                            <td className="py-3.5 px-4 text-slate-300">{row.department}</td>
                            <td className="py-3.5 px-4 text-right font-bold text-white tabular-nums">
                              <span>{formatAttendanceDayCount(row.daysPresent)}</span>
                              {(row.halfDaysCount ?? 0) > 0 && (
                                <span className="block text-[10px] font-medium text-orange-300">
                                  {row.halfDaysCount} half
                                </span>
                              )}
                            </td>
                            <td className="py-3.5 px-4 text-right font-bold text-blue-400 tabular-nums">
                              {row.totalHoursFormatted}
                            </td>
                            <td className="py-3.5 px-4 text-right font-semibold text-emerald-400 tabular-nums">
                              {row.approvedLeaveDays}
                            </td>
                            <td className="py-3.5 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => toggleReportRow(row.employeeUid)}
                                  aria-expanded={isExpanded}
                                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold cursor-pointer"
                                >
                                  {isExpanded
                                    ? 'Hide Dates'
                                    : `Dates (${row.dailyLogs.length})`}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDownloadEmployeeCsv(row)}
                                  aria-label={`Download ${row.fullName} attendance CSV`}
                                  title={`Download ${row.fullName}'s Date & Time CSV`}
                                  className="px-2.5 py-1.5 rounded-lg bg-blue-600/15 hover:bg-blue-600/25 text-blue-400 border border-blue-500/35 font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  <span>CSV</span>
                                </button>
                              </div>
                            </td>
                          </tr>

                          {isExpanded && (
                            <tr className="bg-slate-950/75">
                              <td colSpan={6} className="px-4 py-3.5">
                                {row.dailyLogs.length === 0 ? (
                                  <p className="text-xs text-slate-400 py-2 px-2">
                                    No attendance or approved leave entries recorded for {row.fullName} in{' '}
                                    {selectedMonth}.
                                  </p>
                                ) : (
                                  <div className="rounded-xl border border-slate-800 bg-slate-900/70 overflow-x-auto portal-table-scroll">
                                    <table className="w-full min-w-[640px] text-left text-[11px]">
                                      <thead className="bg-slate-950 border-b border-slate-800 text-slate-400">
                                        <tr>
                                          <th className="py-2 px-3 font-semibold">Date</th>
                                          <th className="py-2 px-3 font-semibold">Day</th>
                                          <th className="py-2 px-3 font-semibold">Punch In (IST)</th>
                                          <th className="py-2 px-3 font-semibold">Punch Out (IST)</th>
                                          <th className="py-2 px-3 font-semibold">Worked Hours</th>
                                          <th className="py-2 px-3 font-semibold">Status</th>
                                          <th className="py-2 px-3 font-semibold">Note</th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-slate-800/80">
                                        {row.dailyLogs.map((entry) => (
                                          <tr key={`${row.employeeUid}_${entry.workDate}`}>
                                            <td className="py-2 px-3 font-semibold text-white whitespace-nowrap">
                                              {entry.dateFormatted}
                                            </td>
                                            <td className="py-2 px-3 text-slate-400 whitespace-nowrap">
                                              {entry.weekday}
                                            </td>
                                            <td className="py-2 px-3 font-medium text-white tabular-nums whitespace-nowrap">
                                              {entry.punchInTime}
                                            </td>
                                            <td className="py-2 px-3 font-medium text-white tabular-nums whitespace-nowrap">
                                              {entry.punchOutTime}
                                            </td>
                                            <td className="py-2 px-3 font-semibold text-blue-400 tabular-nums whitespace-nowrap">
                                              {entry.workedHoursFormatted}
                                            </td>
                                            <td className="py-2 px-3 whitespace-nowrap">
                                              <div className="flex items-center gap-1.5 flex-wrap">
                                                {entry.status === 'Present' ? (
                                                  <StatusChip status="present" />
                                                ) : entry.status === 'Half Day' ? (
                                                  <StatusChip status="half_day" labelOverride="Half Day (0.5)" />
                                                ) : entry.status === 'Working' ? (
                                                  <StatusChip status="working" />
                                                ) : entry.status === 'Missing Punch-Out' ? (
                                                  <StatusChip status="missing_punch_out" />
                                                ) : (
                                                  <StatusChip
                                                    status="approved"
                                                    labelOverride="Approved Leave"
                                                  />
                                                )}
                                                {(entry.status === 'Working' ||
                                                  entry.status === 'Missing Punch-Out') &&
                                                  entry.attendanceType === 'half_day' && (
                                                    <StatusChip status="half_day" labelOverride="Half Day (0.5)" />
                                                  )}
                                              </div>
                                            </td>
                                            <td className="py-2 px-3 text-slate-400 max-w-[220px] truncate">
                                              {entry.note || '—'}
                                            </td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                )}
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </ResponsiveTableWrapper>

              <div className="md:hidden space-y-3">
                {reportRows.map((row) => {
                  const isExpanded = expandedReportUids.has(row.employeeUid);
                  return (
                    <div
                      key={row.employeeUid}
                      className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-bold text-white">{row.fullName}</p>
                          <p className="text-xs text-slate-400">
                            {row.employeeId} · {row.department}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDownloadEmployeeCsv(row)}
                          aria-label={`Download ${row.fullName} attendance CSV`}
                          className="px-2.5 py-1.5 rounded-lg bg-blue-600/15 hover:bg-blue-600/25 text-blue-400 border border-blue-500/35 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>CSV</span>
                        </button>
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-center bg-slate-950 rounded-xl p-3 border border-slate-800 text-xs">
                        <div>
                          <span className="text-[10px] text-slate-400 block">Present</span>
                          <span className="font-bold text-white tabular-nums">
                            {formatAttendanceDayCount(row.daysPresent)}
                          </span>
                          {(row.halfDaysCount ?? 0) > 0 && (
                            <span className="text-[10px] text-orange-300 block">
                              ({row.halfDaysCount} half)
                            </span>
                          )}
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 block">Hours</span>
                          <span className="font-bold text-blue-400 tabular-nums">
                            {row.totalHoursFormatted}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 block">Leave</span>
                          <span className="font-bold text-emerald-400 tabular-nums">
                            {row.approvedLeaveDays}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => toggleReportRow(row.employeeUid)}
                        aria-expanded={isExpanded}
                        className="w-full py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        {isExpanded ? (
                          <ChevronDown className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {isExpanded
                            ? 'Hide Daily Date & Time'
                            : `View Daily Date & Time (${row.dailyLogs.length})`}
                        </span>
                      </button>

                      {isExpanded && (
                        <div className="space-y-2 pt-1">
                          {row.dailyLogs.length === 0 ? (
                            <p className="text-xs text-slate-400 text-center py-2">
                              No attendance recorded for {selectedMonth}.
                            </p>
                          ) : (
                            row.dailyLogs.map((entry) => (
                              <div
                                key={`${row.employeeUid}_${entry.workDate}`}
                                className="rounded-xl bg-slate-950 border border-slate-800 p-3 text-xs space-y-1.5"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-bold text-white">
                                    {entry.dateFormatted} ({entry.weekday})
                                  </span>
                                  <span className="font-semibold text-blue-400 tabular-nums">
                                    {entry.workedHoursFormatted}
                                  </span>
                                </div>
                                <div className="flex items-center justify-between text-[11px] text-slate-300 tabular-nums">
                                  <span>In: {entry.punchInTime}</span>
                                  <span>Out: {entry.punchOutTime}</span>
                                </div>
                                {entry.attendanceType === 'half_day' && (
                                  <div>
                                    <StatusChip status="half_day" labelOverride="Half Day (0.5)" />
                                  </div>
                                )}
                                {entry.note ? (
                                  <p className="text-[11px] text-slate-400">{entry.note}</p>
                                ) : null}
                              </div>
                            ))
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}

      {/* HR Attendance Correction Modal */}
      {correctOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
          <form
            onSubmit={handleSaveCorrection}
            className="w-full max-w-md max-h-[90dvh] overflow-y-auto overscroll-contain rounded-2xl bg-slate-900 border border-slate-700 p-5 sm:p-6 space-y-4 text-xs shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-extrabold text-white">Attendance Correction</h3>
              <button
                type="button"
                onClick={() => setCorrectOpen(false)}
                aria-label="Close modal"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {correctErr && (
              <div className="rounded-xl bg-rose-950/50 border border-rose-500/40 p-3 text-rose-200">
                {correctErr}
              </div>
            )}

            <div>
              <label htmlFor="corr-emp" className="block font-semibold text-slate-300 mb-1">
                Employee
              </label>
              <select
                id="corr-emp"
                disabled={Boolean(correctExisting)}
                value={correctEmpUid}
                onChange={(e) => setCorrectEmpUid(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white disabled:opacity-60"
              >
                {employees.map((e) => (
                  <option key={e.uid} value={e.uid}>
                    {e.fullName} ({e.employeeId})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="corr-date" className="block font-semibold text-slate-300 mb-1">
                Date (IST)
              </label>
              <input
                id="corr-date"
                type="date"
                disabled={Boolean(correctExisting)}
                value={correctDate}
                onChange={(e) => setCorrectDate(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white disabled:opacity-60"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="corr-in" className="block font-semibold text-slate-300 mb-1">
                  Punch In (IST) *
                </label>
                <input
                  id="corr-in"
                  type="time"
                  required
                  value={correctIn}
                  onChange={(e) => setCorrectIn(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white"
                />
              </div>
              <div>
                <label htmlFor="corr-out" className="block font-semibold text-slate-300 mb-1">
                  Punch Out (IST)
                </label>
                <input
                  id="corr-out"
                  type="time"
                  value={correctOut}
                  onChange={(e) => setCorrectOut(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white"
                />
              </div>
            </div>

            <div>
              <label htmlFor="corr-day-type" className="block font-semibold text-slate-300 mb-1">
                Day Credit (12:00 PM IST Half-Day Rule)
              </label>
              <select
                id="corr-day-type"
                value={correctDayTypeMode}
                onChange={(e) =>
                  setCorrectDayTypeMode(e.target.value as 'auto' | AttendanceDayType)
                }
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white"
              >
                <option value="auto">
                  Auto by Punch-In ({previewAutoDayType === 'half_day' ? 'Half Day · 0.5' : 'Full Day · 1.0'})
                </option>
                <option value="full_day">Force Full Day (1.0 day)</option>
                <option value="half_day">Force Half Day (0.5 day)</option>
              </select>
            </div>

            <div>
              <label htmlFor="corr-note" className="block font-semibold text-slate-300 mb-1">
                Note (Optional)
              </label>
              <input
                id="corr-note"
                type="text"
                maxLength={300}
                value={correctNote}
                onChange={(e) => setCorrectNote(e.target.value)}
                placeholder="e.g. Employee forgot to punch out"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCorrectOpen(false)}
                className="px-4 py-2.5 rounded-xl bg-slate-800 text-slate-200 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={correctSaving}
                className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white font-bold cursor-pointer"
              >
                {correctSaving ? 'Saving...' : 'Save Correction'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

/* ==================== 4. HR LEAVE REQUESTS VIEW ==================== */

interface AdminHrLeavesViewProps {
  actor: AdminActor;
  actorDisplayName?: string;
  employees: EmployeeRecord[];
  leaves: LeaveApplication[];
  leaveGrants?: LeaveQuotaGrant[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onNotify: (msg: string) => void;
}

export const AdminHrLeavesView: React.FC<AdminHrLeavesViewProps> = ({
  actor,
  actorDisplayName,
  employees,
  leaves,
  leaveGrants = [],
  loading,
  error,
  onRetry,
  onNotify,
}) => {
  const currentYear = Number(getIstDateKey().slice(0, 4));
  const [sectionTab, setSectionTab] = useState<'requests' | 'quotas'>('requests');
  const [filter, setFilter] = useState<'pending' | 'all'>('pending');
  const [search, setSearch] = useState('');

  const [reviewTarget, setReviewTarget] = useState<{
    leave: LeaveApplication;
    decision: 'approved' | 'rejected';
  } | null>(null);
  const [reviewNote, setReviewNote] = useState('');
  const [reviewBusy, setReviewBusy] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<LeaveApplication | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  // HR Earned Leave Allocation Modal state
  const [grantModalOpen, setGrantModalOpen] = useState(false);
  const [grantEmployeeUid, setGrantEmployeeUid] = useState('');
  const [grantMode, setGrantMode] = useState<'add' | 'set'>('add');
  const [grantDaysInput, setGrantDaysInput] = useState('2');
  const [grantCategory, setGrantCategory] = useState<EarnedLeaveGrantCategory>('Performance');
  const [grantReason, setGrantReason] = useState('');
  const [grantFieldErrors, setGrantFieldErrors] = useState<Record<string, string>>({});
  const [grantBusy, setGrantBusy] = useState(false);

  const visibleEmployees = useMemo(
    () => sortEmployeesSerially(filterEmployeesVisibleToRole(employees, actor.role)),
    [employees, actor.role]
  );

  const activeEmployees = useMemo(
    () => visibleEmployees.filter((e) => e.active),
    [visibleEmployees]
  );

  const leavesByEmployeeUid = useMemo(() => {
    const map = new Map<string, LeaveApplication[]>();
    for (const lv of leaves) {
      const list = map.get(lv.employeeUid) || [];
      list.push(lv);
      map.set(lv.employeeUid, list);
    }
    return map;
  }, [leaves]);

  const employeeQuotaRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return visibleEmployees
      .filter((emp) => {
        if (!q) return true;
        return (
          emp.fullName.toLowerCase().includes(q) ||
          emp.employeeId.toLowerCase().includes(q) ||
          emp.department.toLowerCase().includes(q) ||
          emp.designation.toLowerCase().includes(q)
        );
      })
      .map((emp) => {
        const empLeaves = leavesByEmployeeUid.get(emp.uid) || [];
        const balance = computeLeaveBalances(
          empLeaves,
          currentYear,
          resolveEmployeeLeaveQuotas(emp)
        );
        return { employee: emp, balance };
      });
  }, [visibleEmployees, leavesByEmployeeUid, currentYear, search]);

  const selectedGrantEmployee = useMemo(
    () => visibleEmployees.find((e) => e.uid === grantEmployeeUid) || null,
    [visibleEmployees, grantEmployeeUid]
  );

  const grantValidationPreview = useMemo(() => {
    if (!selectedGrantEmployee) return null;
    return validateEarnedLeaveGrantForm({
      employeeUid: selectedGrantEmployee.uid,
      mode: grantMode,
      currentEarnedLeave: sanitizeEarnedLeaveBonus(selectedGrantEmployee.earnedLeaveBonus),
      daysInput: grantDaysInput,
      category: grantCategory,
      reason: grantReason || 'preview',
    });
  }, [selectedGrantEmployee, grantMode, grantDaysInput, grantCategory, grantReason]);

  const openGrantModal = (employee?: EmployeeRecord) => {
    const defaultEmp = employee || activeEmployees[0] || visibleEmployees[0] || null;
    setGrantEmployeeUid(defaultEmp?.uid || '');
    setGrantMode('add');
    setGrantDaysInput('2');
    setGrantCategory('Performance');
    setGrantReason('');
    setGrantFieldErrors({});
    setGrantModalOpen(true);
  };

  const handleConfirmGrantEarnedLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetEmp = visibleEmployees.find((emp) => emp.uid === grantEmployeeUid);
    const check = validateEarnedLeaveGrantForm({
      employeeUid: grantEmployeeUid,
      mode: grantMode,
      currentEarnedLeave: sanitizeEarnedLeaveBonus(targetEmp?.earnedLeaveBonus),
      daysInput: grantDaysInput,
      category: grantCategory,
      reason: grantReason,
    });
    if (!check.isValid || !targetEmp) {
      setGrantFieldErrors(
        targetEmp ? check.errors : { employeeUid: 'Please select an employee.' }
      );
      return;
    }

    setGrantFieldErrors({});
    setGrantBusy(true);
    try {
      const grant = await hrAdjustEmployeeEarnedLeave(actor, {
        employee: targetEmp,
        mode: grantMode,
        daysInput: grantDaysInput,
        category: grantCategory,
        reason: grantReason,
        actorDisplayName,
      });
      const deltaLabel =
        grant.daysDelta > 0 ? `+${grant.daysDelta} days added` : `${grant.daysDelta} days adjusted`;
      onNotify(
        `Earned Leave updated for ${targetEmp.fullName} (${deltaLabel} · Total EL: ${grant.resultingEarnedLeave}).`
      );
      setGrantModalOpen(false);
    } catch (err) {
      onNotify(toFriendlyHrError(err, 'Could not update employee earned leave.'));
    } finally {
      setGrantBusy(false);
    }
  };

  const pendingCount = useMemo(
    () => leaves.filter((l) => l.status === 'pending').length,
    [leaves]
  );

  const filteredLeaves = useMemo(() => {
    const q = search.trim().toLowerCase();
    return leaves.filter((l) => {
      if (filter === 'pending' && l.status !== 'pending') return false;
      if (!q) return true;
      return (
        l.employeeName.toLowerCase().includes(q) ||
        l.employeeId.toLowerCase().includes(q) ||
        l.leaveType.toLowerCase().includes(q) ||
        l.reason.toLowerCase().includes(q)
      );
    });
  }, [leaves, filter, search]);

  const handleConfirmReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget) return;
    setReviewBusy(true);
    try {
      await hrReviewLeaveApplication(
        actor,
        reviewTarget.leave.id,
        reviewTarget.decision,
        reviewNote
      );
      onNotify(
        `Leave request for ${reviewTarget.leave.employeeName} ${
          reviewTarget.decision === 'approved' ? 'approved' : 'rejected'
        }.`
      );
      setReviewTarget(null);
      setReviewNote('');
    } catch (err) {
      onNotify(toFriendlyHrError(err, 'Could not update leave request.'));
    } finally {
      setReviewBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleteBusy(true);
    try {
      await hrDeleteLeaveApplication(actor, deleteTarget.id);
      onNotify(`Deleted leave record for ${deleteTarget.employeeName}.`);
      setDeleteTarget(null);
    } catch (err) {
      onNotify(toFriendlyHrError(err, 'Could not delete leave record.'));
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Annual Leave Policy Summary & Quick HR Earned Leave Grant CTA */}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-extrabold text-white">
              Annual Leave Policy ({currentYear})
            </span>
            <span className="text-[11px] font-semibold text-blue-300 bg-blue-500/10 border border-blue-500/25 px-2.5 py-0.5 rounded-lg">
              Base Total: {DEFAULT_ANNUAL_LEAVE_QUOTAS.Casual + DEFAULT_ANNUAL_LEAVE_QUOTAS.Sick} days/yr
            </span>
          </div>
          <p className="text-xs text-slate-400">
            <strong className="text-slate-200">CL:</strong> 4/month (48/yr) ·{' '}
            <strong className="text-slate-200">SL:</strong> 2/month (24/yr) ·{' '}
            <strong className="text-slate-200">EL:</strong> 0 default (HR can credit extra Earned Leave for performance or special terms)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex rounded-xl bg-slate-950 border border-slate-800 p-1">
            <button
              type="button"
              onClick={() => setSectionTab('requests')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                sectionTab === 'requests'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Leave Requests ({pendingCount})
            </button>
            <button
              type="button"
              onClick={() => setSectionTab('quotas')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                sectionTab === 'quotas'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Earned Leave &amp; Quotas ({visibleEmployees.length})
            </button>
          </div>

          <button
            type="button"
            disabled={visibleEmployees.length === 0}
            onClick={() => openGrantModal()}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Award className="w-4 h-4" />
            <span>Add Earned Leave</span>
          </button>
        </div>
      </div>

      {/* Toolbar */}
      <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              sectionTab === 'requests'
                ? 'Search by employee, ID, or reason...'
                : 'Search employee by name, ID, or department...'
            }
            aria-label={
              sectionTab === 'requests' ? 'Search leave requests' : 'Search employee leave quotas'
            }
            className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500"
          />
        </div>

        {sectionTab === 'requests' ? (
          <div className="inline-flex rounded-xl bg-slate-950 border border-slate-800 p-1 self-start">
            <button
              type="button"
              onClick={() => setFilter('pending')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                filter === 'pending' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Pending ({pendingCount})
            </button>
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                filter === 'all' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              All Requests ({leaves.length})
            </button>
          </div>
        ) : (
          <div className="text-xs text-slate-400 tabular-nums">
            Showing <strong className="text-white">{employeeQuotaRows.length}</strong> employees ·{' '}
            <strong className="text-emerald-400">{leaveGrants.length}</strong> HR grants logged
          </div>
        )}
      </div>

      {sectionTab === 'quotas' ? (
        <div className="space-y-5">
          {loading && visibleEmployees.length === 0 ? (
            <HrSkeletonCards count={4} />
          ) : error ? (
            <HrErrorState message={error} onRetry={onRetry} />
          ) : employeeQuotaRows.length === 0 ? (
            <HrEmptyState
              icon={Users}
              title="No employees found"
              hint="Active employees will appear here so HR can manage their Earned Leave balances."
            />
          ) : (
            <>
              {/* Desktop Employee Leave Quotas Table */}
              <ResponsiveTableWrapper
                ariaLabel="Employee annual leave quotas and earned leave table"
                className="hidden md:block rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden"
                scrollClassName="max-h-[540px] overflow-y-auto"
              >
                <table className="w-full min-w-[780px] text-left text-xs">
                  <thead className="sticky top-0 z-10 bg-slate-950 border-b border-slate-800 text-slate-400">
                    <tr>
                      <th className="py-3.5 px-4 font-semibold">Employee</th>
                      <th className="py-3.5 px-4 font-semibold">CL (4/mo)</th>
                      <th className="py-3.5 px-4 font-semibold">SL (2/mo)</th>
                      <th className="py-3.5 px-4 font-semibold">Earned Leave (EL)</th>
                      <th className="py-3.5 px-4 font-semibold">Total ({currentYear})</th>
                      <th className="py-3.5 px-4 font-semibold text-right">HR Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {employeeQuotaRows.map(({ employee: emp, balance }) => (
                      <tr key={emp.uid} className="hover:bg-slate-800/40 transition-colors">
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2.5">
                            <EmployeeAvatar
                              fullName={emp.fullName}
                              seed={emp.employeeId}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div className="font-bold text-white truncate">{emp.fullName}</div>
                              <div className="text-[11px] text-slate-400 truncate">
                                <span className="font-mono">{emp.employeeId}</span> · {emp.department}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 tabular-nums whitespace-nowrap">
                          <span className="font-bold text-white">{balance.byType.Casual.remaining}</span>
                          <span className="text-slate-400"> / {balance.byType.Casual.allocated}</span>
                        </td>
                        <td className="py-3.5 px-4 tabular-nums whitespace-nowrap">
                          <span className="font-bold text-white">{balance.byType.Sick.remaining}</span>
                          <span className="text-slate-400"> / {balance.byType.Sick.allocated}</span>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="tabular-nums whitespace-nowrap">
                            <span
                              className={`font-extrabold ${
                                balance.byType.Other.allocated > 0
                                  ? 'text-emerald-400'
                                  : 'text-slate-300'
                              }`}
                            >
                              {balance.byType.Other.remaining}
                            </span>
                            <span className="text-slate-400">
                              {' '}
                              / {balance.byType.Other.allocated}
                            </span>
                          </div>
                          {emp.earnedLeaveBonusNote ? (
                            <p className="text-[11px] text-slate-400 truncate max-w-[200px] mt-0.5">
                              {emp.earnedLeaveBonusNote}
                            </p>
                          ) : null}
                        </td>
                        <td className="py-3.5 px-4 tabular-nums whitespace-nowrap">
                          <span className="font-extrabold text-blue-300">
                            {balance.totalRemaining}
                          </span>
                          <span className="text-slate-400"> / {balance.totalAllocated}</span>
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openGrantModal(emp)}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600 text-emerald-300 hover:text-white border border-emerald-500/35 font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Add / Adjust EL</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </ResponsiveTableWrapper>

              {/* Mobile Stacked Quota Cards */}
              <div className="md:hidden space-y-3">
                {employeeQuotaRows.map(({ employee: emp, balance }) => (
                  <div
                    key={emp.uid}
                    className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-white">{emp.fullName}</p>
                        <p className="text-xs text-slate-400">
                          {emp.employeeId} · {emp.department}
                        </p>
                      </div>
                      <span className="text-xs font-extrabold text-blue-300 tabular-nums">
                        {balance.totalRemaining}/{balance.totalAllocated} left
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-center text-xs tabular-nums">
                      <div className="rounded-xl bg-slate-950 border border-slate-800 p-2">
                        <div className="text-[10px] text-slate-400">CL</div>
                        <div className="font-bold text-white">
                          {balance.byType.Casual.remaining}/{balance.byType.Casual.allocated}
                        </div>
                      </div>
                      <div className="rounded-xl bg-slate-950 border border-slate-800 p-2">
                        <div className="text-[10px] text-slate-400">SL</div>
                        <div className="font-bold text-white">
                          {balance.byType.Sick.remaining}/{balance.byType.Sick.allocated}
                        </div>
                      </div>
                      <div className="rounded-xl bg-slate-950 border border-slate-800 p-2">
                        <div className="text-[10px] text-slate-400">EL</div>
                        <div className="font-bold text-emerald-400">
                          {balance.byType.Other.remaining}/{balance.byType.Other.allocated}
                        </div>
                      </div>
                    </div>

                    {emp.earnedLeaveBonusNote ? (
                      <p className="text-[11px] text-slate-400">
                        Latest EL note: {emp.earnedLeaveBonusNote}
                      </p>
                    ) : null}

                    <button
                      type="button"
                      onClick={() => openGrantModal(emp)}
                      className="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Award className="w-3.5 h-3.5" />
                      <span>Add / Adjust Earned Leave</span>
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}

          {/* Recent HR Earned Leave Grants Audit History */}
          {leaveGrants.length > 0 && (
            <section className="rounded-2xl bg-slate-900 border border-slate-800 p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Award className="w-4 h-4 text-emerald-400" />
                  <span>Recent HR Earned Leave Grants ({leaveGrants.length})</span>
                </h3>
              </div>
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {leaveGrants.slice(0, 20).map((grant) => (
                  <div
                    key={grant.id}
                    className="rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-white">{grant.employeeName}</span>
                        <span className="text-[11px] font-mono text-slate-400">
                          {grant.employeeId}
                        </span>
                        <span
                          className={`font-extrabold tabular-nums ${
                            grant.daysDelta > 0 ? 'text-emerald-400' : 'text-amber-300'
                          }`}
                        >
                          {grant.daysDelta > 0 ? `+${grant.daysDelta}` : grant.daysDelta}d
                        </span>
                        <span className="text-[11px] font-semibold text-blue-300">
                          {grant.category}
                        </span>
                        <span className="text-[11px] text-slate-400 tabular-nums">
                          (EL Total: {grant.resultingEarnedLeave})
                        </span>
                      </div>
                      <p className="text-slate-300">{grant.reason}</p>
                    </div>
                    <div className="text-[11px] text-slate-500 shrink-0 text-left sm:text-right">
                      <div>{formatIstShortDate(grant.grantedAt.slice(0, 10))}</div>
                      {grant.grantedByName ? <div>by {grant.grantedByName}</div> : null}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      ) : loading && leaves.length === 0 ? (
        <HrSkeletonCards count={4} />
      ) : error ? (
        <HrErrorState message={error} onRetry={onRetry} />
      ) : filteredLeaves.length === 0 ? (
        <HrEmptyState
          icon={CalendarClock}
          title={filter === 'pending' ? 'No pending leave requests' : 'No leave requests found'}
          hint={
            filter === 'pending'
              ? 'All employee leave applications have been reviewed.'
              : 'Leave applications submitted by employees will appear here.'
          }
        />
      ) : (
        <>
          {/* Desktop Table */}
          <ResponsiveTableWrapper
            ariaLabel="Employee leave requests table"
            className="hidden md:block rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden"
            scrollClassName="max-h-[600px] overflow-y-auto"
          >
            <table className="w-full min-w-[720px] text-left text-xs">
                <thead className="sticky top-0 z-10 bg-slate-950 border-b border-slate-800 text-slate-400">
                  <tr>
                    <th className="py-3.5 px-4 font-semibold">Employee</th>
                    <th className="py-3.5 px-4 font-semibold">Type &amp; Dates</th>
                    <th className="py-3.5 px-4 font-semibold">Reason</th>
                    <th className="py-3.5 px-4 font-semibold">Status</th>
                    <th className="py-3.5 px-4 font-semibold text-right">Review</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {filteredLeaves.map((leave) => (
                    <tr key={leave.id} className="hover:bg-slate-800/40 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2.5">
                          <EmployeeAvatar
                            fullName={leave.employeeName}
                            seed={leave.employeeId}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <div className="font-bold text-white truncate">
                              {leave.employeeName}
                            </div>
                            <div className="text-[11px] font-mono text-slate-400">
                              {leave.employeeId}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="font-semibold text-white">{leave.leaveType} Leave</div>
                        <div className="text-[11px] text-slate-400">
                          {formatIstShortDate(leave.startDate)}
                          {leave.endDate !== leave.startDate
                            ? ` – ${formatIstShortDate(leave.endDate)}`
                            : ''}
                          {' · '}
                          {leave.days} {leave.days === 1 ? 'day' : 'days'}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 max-w-xs">
                        <p className="text-slate-200 leading-relaxed">{leave.reason}</p>
                        {leave.reviewNote ? (
                          <p className="text-[11px] text-slate-400 mt-1">
                            Note: {leave.reviewNote}
                          </p>
                        ) : null}
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusChip status={leave.status} />
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {leave.status === 'pending' ? (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setReviewTarget({ leave, decision: 'approved' });
                                  setReviewNote('');
                                }}
                                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Approve</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setReviewTarget({ leave, decision: 'rejected' });
                                  setReviewNote('');
                                }}
                                className="px-3 py-1.5 rounded-lg bg-rose-950/60 hover:bg-rose-900/70 text-rose-300 border border-rose-500/35 font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                <span>Reject</span>
                              </button>
                            </>
                          ) : (
                            <span className="text-slate-500 mr-1">Reviewed</span>
                          )}
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(leave)}
                            title={`Delete leave record for ${leave.employeeName}`}
                            aria-label={`Delete leave record for ${leave.employeeName}`}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-950/50 border border-transparent hover:border-rose-500/30 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
          </ResponsiveTableWrapper>

          {/* Mobile Stacked Cards */}
          <div className="md:hidden space-y-3">
            {filteredLeaves.map((leave) => (
              <div
                key={leave.id}
                className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-white">{leave.employeeName}</p>
                    <p className="text-xs text-slate-400">
                      {leave.leaveType} · {formatIstShortDate(leave.startDate)}
                      {leave.endDate !== leave.startDate
                        ? ` – ${formatIstShortDate(leave.endDate)}`
                        : ''}{' '}
                      ({leave.days}d)
                    </p>
                  </div>
                  <StatusChip status={leave.status} />
                </div>

                <p className="text-xs text-slate-300 leading-relaxed">{leave.reason}</p>

                {leave.reviewNote ? (
                  <p className="text-xs text-slate-400 bg-slate-950 rounded-xl px-3 py-2 border border-slate-800">
                    HR note: {leave.reviewNote}
                  </p>
                ) : null}

                <div className="flex gap-2">
                  {leave.status === 'pending' && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setReviewTarget({ leave, decision: 'approved' });
                          setReviewNote('');
                        }}
                        className="flex-1 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setReviewTarget({ leave, decision: 'rejected' });
                          setReviewNote('');
                        }}
                        className="flex-1 py-2 rounded-xl bg-rose-950/60 text-rose-300 border border-rose-500/35 text-xs font-semibold cursor-pointer"
                      >
                        Reject
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(leave)}
                    aria-label={`Delete leave record for ${leave.employeeName}`}
                    className="px-3 py-2 rounded-xl bg-slate-950 hover:bg-rose-950/50 text-slate-400 hover:text-rose-300 border border-slate-800 hover:border-rose-500/35 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Review Confirmation Modal */}
      {reviewTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
          <form
            onSubmit={handleConfirmReview}
            className="w-full max-w-md max-h-[90dvh] overflow-y-auto overscroll-contain rounded-2xl bg-slate-900 border border-slate-700 p-5 sm:p-6 space-y-4 text-xs shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-extrabold text-white">
                {reviewTarget.decision === 'approved'
                  ? 'Approve Leave Request'
                  : 'Reject Leave Request'}
              </h3>
              <button
                type="button"
                onClick={() => setReviewTarget(null)}
                aria-label="Close modal"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl bg-slate-950 border border-slate-800 p-3.5 space-y-1">
              <p className="font-bold text-white">{reviewTarget.leave.employeeName}</p>
              <p className="text-slate-400">
                {reviewTarget.leave.leaveType} Leave ·{' '}
                {formatIstShortDate(reviewTarget.leave.startDate)}
                {reviewTarget.leave.endDate !== reviewTarget.leave.startDate
                  ? ` – ${formatIstShortDate(reviewTarget.leave.endDate)}`
                  : ''}{' '}
                ({reviewTarget.leave.days}{' '}
                {reviewTarget.leave.days === 1 ? 'day' : 'days'})
              </p>
              <p className="text-slate-300 pt-1">{reviewTarget.leave.reason}</p>
            </div>

            <div>
              <label htmlFor="hr-review-note" className="block font-semibold text-slate-300 mb-1">
                Optional Note to Employee
              </label>
              <textarea
                id="hr-review-note"
                rows={3}
                maxLength={500}
                value={reviewNote}
                onChange={(e) => setReviewNote(e.target.value)}
                placeholder="Add a brief note (optional)..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white resize-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setReviewTarget(null)}
                className="px-4 py-2.5 rounded-xl bg-slate-800 text-slate-200 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={reviewBusy}
                className={`px-5 py-2.5 rounded-xl font-bold text-white cursor-pointer disabled:opacity-60 ${
                  reviewTarget.decision === 'approved'
                    ? 'bg-emerald-600 hover:bg-emerald-500'
                    : 'bg-rose-600 hover:bg-rose-500'
                }`}
              >
                {reviewBusy
                  ? 'Saving...'
                  : reviewTarget.decision === 'approved'
                  ? 'Confirm Approval'
                  : 'Confirm Rejection'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* HR Add / Adjust Earned Leave Modal */}
      {grantModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
          <form
            onSubmit={handleConfirmGrantEarnedLeave}
            noValidate
            className="w-full max-w-lg rounded-2xl bg-slate-900 border border-slate-700 p-5 sm:p-6 space-y-4 text-xs shadow-2xl max-h-[90dvh] overflow-y-auto overscroll-contain"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Award className="w-5 h-5 text-emerald-400" />
                <h3 className="text-base font-extrabold text-white">
                  Add / Adjust Earned Leave (EL)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setGrantModalOpen(false)}
                aria-label="Close earned leave modal"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-slate-400 leading-relaxed">
              Reward performance or special-term Earned Leave for an employee. Updates sync
              immediately to both the Admin Portal and the Employee Portal.
            </p>

            {/* Select Employee */}
            <div>
              <label htmlFor="hr-el-employee" className="block font-semibold text-slate-300 mb-1">
                Employee *
              </label>
              <select
                id="hr-el-employee"
                value={grantEmployeeUid}
                onChange={(e) => {
                  setGrantEmployeeUid(e.target.value);
                  if (grantFieldErrors.employeeUid) {
                    setGrantFieldErrors((prev) => ({ ...prev, employeeUid: '' }));
                  }
                }}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white"
              >
                <option value="">Select an employee...</option>
                {visibleEmployees.map((emp) => (
                  <option key={emp.uid} value={emp.uid}>
                    {emp.employeeId} · {emp.fullName} ({emp.department}) — EL:{' '}
                    {sanitizeEarnedLeaveBonus(emp.earnedLeaveBonus)}
                  </option>
                ))}
              </select>
              {grantFieldErrors.employeeUid ? (
                <p className="text-rose-400 mt-1">{grantFieldErrors.employeeUid}</p>
              ) : null}
            </div>

            {selectedGrantEmployee && (
              <div className="rounded-xl bg-slate-950 border border-slate-800 p-3.5 grid grid-cols-3 gap-2 text-center tabular-nums">
                <div>
                  <div className="text-[10px] text-slate-400">Current EL</div>
                  <div className="text-sm font-extrabold text-white">
                    {sanitizeEarnedLeaveBonus(selectedGrantEmployee.earnedLeaveBonus)} days
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">New EL Quota</div>
                  <div className="text-sm font-extrabold text-emerald-400">
                    {grantValidationPreview && !grantValidationPreview.errors.days
                      ? `${grantValidationPreview.resultingEarnedLeave} days`
                      : '—'}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">New Annual Total</div>
                  <div className="text-sm font-extrabold text-blue-300">
                    {grantValidationPreview && !grantValidationPreview.errors.days
                      ? `${72 + grantValidationPreview.resultingEarnedLeave} days`
                      : '—'}
                  </div>
                </div>
              </div>
            )}

            {/* Mode + Days */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <span className="block font-semibold text-slate-300 mb-1">Action Mode</span>
                <div className="grid grid-cols-2 rounded-xl bg-slate-950 border border-slate-700 p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setGrantMode('add');
                      setGrantFieldErrors((prev) => ({ ...prev, days: '' }));
                    }}
                    className={`py-1.5 rounded-lg font-bold cursor-pointer ${
                      grantMode === 'add'
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Add Days (+)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setGrantMode('set');
                      setGrantFieldErrors((prev) => ({ ...prev, days: '' }));
                    }}
                    className={`py-1.5 rounded-lg font-bold cursor-pointer ${
                      grantMode === 'set'
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Set Exact EL
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="hr-el-days" className="block font-semibold text-slate-300 mb-1">
                  {grantMode === 'add' ? 'Days to Add *' : 'New Total EL Days *'}
                </label>
                <input
                  id="hr-el-days"
                  type="number"
                  min={grantMode === 'add' ? 1 : 0}
                  max={365}
                  step={1}
                  value={grantDaysInput}
                  onChange={(e) => {
                    setGrantDaysInput(e.target.value);
                    if (grantFieldErrors.days) {
                      setGrantFieldErrors((prev) => ({ ...prev, days: '' }));
                    }
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white tabular-nums"
                />
                {grantFieldErrors.days ? (
                  <p className="text-rose-400 mt-1">{grantFieldErrors.days}</p>
                ) : null}
              </div>
            </div>

            {/* Category */}
            <div>
              <span className="block font-semibold text-slate-300 mb-1.5">Grant Reason Category</span>
              <div className="flex flex-wrap gap-2">
                {EARNED_LEAVE_GRANT_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setGrantCategory(cat)}
                    className={`px-3 py-1.5 rounded-xl font-semibold border cursor-pointer ${
                      grantCategory === cat
                        ? 'bg-blue-600 border-blue-500 text-white'
                        : 'bg-slate-950 border-slate-700 text-slate-300 hover:text-white'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {/* Reason */}
            <div>
              <label htmlFor="hr-el-reason" className="block font-semibold text-slate-300 mb-1">
                Performance / Term Note *
              </label>
              <textarea
                id="hr-el-reason"
                rows={3}
                maxLength={300}
                value={grantReason}
                onChange={(e) => {
                  setGrantReason(e.target.value);
                  if (grantFieldErrors.reason) {
                    setGrantFieldErrors((prev) => ({ ...prev, reason: '' }));
                  }
                }}
                placeholder="e.g., Outstanding Q4 delivery performance reward, or weekend deployment compensatory leave..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white resize-none"
              />
              <div className="flex items-center justify-between mt-1">
                {grantFieldErrors.reason ? (
                  <p className="text-rose-400">{grantFieldErrors.reason}</p>
                ) : (
                  <span className="text-[11px] text-slate-500">
                    Visible to the employee in their Leave portal
                  </span>
                )}
                <span className="text-[11px] text-slate-500 tabular-nums">
                  {grantReason.length}/300
                </span>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setGrantModalOpen(false)}
                className="px-4 py-2.5 rounded-xl bg-slate-800 text-slate-200 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={grantBusy}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-bold cursor-pointer"
              >
                {grantBusy ? 'Saving...' : 'Save Earned Leave'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Leave Record Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
          <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto overscroll-contain rounded-2xl bg-slate-900 border border-slate-700 p-5 sm:p-6 space-y-4 text-xs shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-extrabold text-white">Delete Leave Record?</h3>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                aria-label="Close modal"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-slate-300 leading-relaxed">
              This will permanently remove the leave record for{' '}
              <strong className="text-white">
                {deleteTarget.employeeName} ({deleteTarget.employeeId})
              </strong>{' '}
              from both the Admin Portal and the Employee Portal.
            </p>
            <div className="rounded-xl bg-slate-950 border border-slate-800 p-3 space-y-1">
              <p className="font-semibold text-white">
                {deleteTarget.leaveType} Leave · {formatIstShortDate(deleteTarget.startDate)}
                {deleteTarget.endDate !== deleteTarget.startDate
                  ? ` – ${formatIstShortDate(deleteTarget.endDate)}`
                  : ''}
              </p>
              <p className="text-slate-400">{deleteTarget.reason}</p>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2.5 rounded-xl bg-slate-800 text-slate-200 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteBusy}
                onClick={handleConfirmDelete}
                className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold cursor-pointer disabled:opacity-60"
              >
                {deleteBusy ? 'Deleting...' : 'Delete Permanently'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
