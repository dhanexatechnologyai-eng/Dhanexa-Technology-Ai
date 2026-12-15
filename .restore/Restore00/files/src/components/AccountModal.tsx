import React from 'react';
import {
  X,
  UserCheck,
  Mail,
  ShieldCheck,
  Clock,
  Building2,
  Phone,
  Briefcase,
  LogOut,
  CheckCircle2,
  KeyRound,
  History,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import {
  formatAdminAccessScope,
  formatAdminRoleLabel,
} from '../utils/adminLogic.ts';
import {
  formatEmployeeIdBadge,
  resolveMemberSinceInfo,
} from '../utils/accountProfileLogic.ts';
import {
  formatRealTimeDateTime,
  formatRelativeTime,
  sortByDateOrder,
} from '../utils/dateTimeSort.ts';
import { useRealTimeTick } from './SortOrderToggle.tsx';

interface AccountModalProps {
  isOpen: boolean;
  onClose: () => void;
  userActivityCount: number;
  onOpenUserHistory: () => void;
  onOpenAdminConsole: () => void;
  onOpenEmployeePortal?: () => void;
}

export const AccountModal: React.FC<AccountModalProps> = ({
  isOpen,
  onClose,
  userActivityCount,
  onOpenUserHistory,
  onOpenAdminConsole,
  onOpenEmployeePortal,
}) => {
  const {
    user,
    userProfile,
    adminMember,
    adminRole,
    isAdmin,
    employeeProfile,
    isEmployee,
    bootstrapNeeded,
    logout,
  } = useAuth();
  const nowMs = useRealTimeTick(30000);

  if (!isOpen || !user) return null;

  const isEmployeeStaffOnly = isAdmin && adminRole === 'employee_staff';
  const displayName =
    (isAdmin && !isEmployeeStaffOnly ? adminMember?.displayName : undefined) ||
    (isEmployee ? employeeProfile?.fullName : undefined) ||
    userProfile?.displayName ||
    user.displayName ||
    user.email?.split('@')[0] ||
    'Dhanexa User';
  const initial = displayName[0]?.toUpperCase() || 'U';
  const roleLabel = isEmployeeStaffOnly
    ? formatEmployeeIdBadge(employeeProfile?.employeeId)
    : isAdmin
    ? formatAdminRoleLabel(adminRole)
    : isEmployee
    ? formatEmployeeIdBadge(employeeProfile?.employeeId)
    : 'Verified Portal Member';
  const accessScope = formatAdminAccessScope(adminRole);

  const providerIds = user.providerData?.map((p) => p.providerId) || [];
  const authProviderLabel = providerIds.includes('google.com')
    ? 'Google Workspace / Gmail'
    : 'Email & Password';

  const recentLogins = sortByDateOrder(
    isAdmin && adminMember?.loginHistory?.length
      ? adminMember.loginHistory
      : userProfile?.loginHistory || [],
    (ts) => ts,
    'newest'
  ).slice(0, 5);

  const memberSinceInfo = resolveMemberSinceInfo({
    isAdmin,
    isEmployee,
    isEmployeeStaffOnly,
    employeeProfile,
    adminMember,
    userProfile,
  });
  const memberSince = memberSinceInfo.displayDate;

  const lastSignInRaw = isAdmin
    ? adminMember?.lastLoginAt || userProfile?.lastLoginAt
    : userProfile?.lastLoginAt;
  const lastSignIn = lastSignInRaw
    ? `${formatRealTimeDateTime(lastSignInRaw)} (${formatRelativeTime(lastSignInRaw, nowMs)})`
    : 'Just now';

  const lastSignOutRaw = isAdmin
    ? adminMember?.lastLogoutAt || userProfile?.lastLogoutAt
    : userProfile?.lastLogoutAt;
  const lastSignOut = lastSignOutRaw
    ? `${formatRealTimeDateTime(lastSignOutRaw)} (${formatRelativeTime(lastSignOutRaw, nowMs)})`
    : null;

  const handleSignOut = async () => {
    await logout();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200">
      <div
        className="relative w-full max-w-lg max-h-[90vh] flex flex-col rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl overflow-hidden text-slate-100"
        role="dialog"
        aria-modal="true"
        aria-labelledby="account-modal-title"
        data-testid="account-modal"
      >
        {/* Header */}
        <div className="p-5 sm:p-6 border-b border-slate-800 flex items-center justify-between bg-slate-950/60">
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center border ${
              isEmployeeStaffOnly
                ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
                : isAdmin
                ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
                : isEmployee
                ? 'bg-blue-500/15 border-blue-500/30 text-blue-400'
                : 'bg-indigo-500/15 border-indigo-500/30 text-indigo-400'
            }`}>
              {isEmployeeStaffOnly ? (
                <Briefcase className="w-5 h-5" />
              ) : isAdmin ? (
                <ShieldCheck className="w-5 h-5" />
              ) : isEmployee ? (
                <Briefcase className="w-5 h-5" />
              ) : (
                <UserCheck className="w-5 h-5" />
              )}
            </div>
            <div>
              <h2 id="account-modal-title" className="text-lg font-bold text-white">
                {isEmployeeStaffOnly
                  ? 'Employee Account'
                  : isAdmin
                  ? 'Admin Account'
                  : isEmployee
                  ? 'Employee Account'
                  : 'Signed-In Account'}
              </h2>
              <p className="text-xs text-slate-400">
                {isEmployeeStaffOnly
                  ? 'Verified Dhanexa employee session · Operations & Employee Portal access'
                  : isAdmin
                  ? 'Active administrator session & role permissions'
                  : isEmployee
                  ? 'Verified Dhanexa employee session & HR portal access'
                  : 'Active authentication session & account identity'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label={isAdmin ? 'Close Admin Account' : 'Close Signed-In Account'}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {/* Identity Card */}
          <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 flex items-center gap-4">
            <div className="w-14 h-14 rounded-full overflow-hidden border-2 border-emerald-500/50 bg-slate-800 flex items-center justify-center shrink-0">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={displayName}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-emerald-400 font-extrabold text-xl">{initial}</span>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-base font-bold text-white truncate">{displayName}</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>{roleLabel}</span>
                </span>
              </div>
              <div className="mt-1 text-xs text-slate-400 flex items-center gap-1.5 truncate">
                <Mail className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <span className="truncate">{user.email}</span>
              </div>
            </div>
          </div>

          {/* Account Details Grid */}
          {isAdmin && !isEmployeeStaffOnly ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800">
                <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-indigo-400" />
                  <span>Sign-In Method</span>
                </div>
                <div className="mt-1 font-semibold text-white">{authProviderLabel}</div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800">
                <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{memberSinceInfo.label}</span>
                </div>
                <div className="mt-1 font-semibold text-white">{memberSince}</div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800">
                <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Assigned Role</span>
                </div>
                <div className="mt-1 font-semibold text-white">{roleLabel}</div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800">
                <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                  <Briefcase className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Access Scope</span>
                </div>
                <div className="mt-1 font-semibold text-white">{accessScope}</div>
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800">
                  <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-indigo-400" />
                    <span>Sign-In Method</span>
                  </div>
                  <div className="mt-1 font-semibold text-white">{authProviderLabel}</div>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800">
                  <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Member Since</span>
                  </div>
                  <div className="mt-1 font-semibold text-white">{memberSince}</div>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800">
                  <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-cyan-400" />
                    <span>{isEmployee ? 'Department' : 'Organization'}</span>
                  </div>
                  <div className="mt-1 font-semibold text-white truncate">
                    {isEmployee
                      ? employeeProfile?.department || 'Dhanexa Technologies'
                      : userProfile?.organization || 'Not specified'}
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800">
                  <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-amber-400" />
                    <span>Phone / WhatsApp</span>
                  </div>
                  <div className="mt-1 font-semibold text-white truncate">
                    {(isEmployee ? employeeProfile?.phone : undefined) ||
                      userProfile?.phone ||
                      'Not specified'}
                  </div>
                </div>
              </div>

              {(employeeProfile?.designation || userProfile?.designation) && (
                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 text-xs flex items-center justify-between">
                  <span className="text-slate-400 flex items-center gap-1.5">
                    <Briefcase className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Designation / Role</span>
                  </span>
                  <span className="font-semibold text-white">
                    {employeeProfile?.designation || userProfile?.designation}
                  </span>
                </div>
              )}
            </>
          )}

          {/* Recent Login Activity */}
          <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-white flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <span>Session &amp; Security Log</span>
              </span>
              <span className="text-[11px] text-emerald-400 font-semibold">Active Session</span>
            </div>
            <div className="text-[11px] text-slate-400">
              Last Sign-In: <span className="text-slate-200 font-medium">{lastSignIn}</span>
            </div>
            {lastSignOut && (
              <div className="text-[11px] text-slate-400">
                Last Sign-Out: <span className="text-slate-200 font-medium">{lastSignOut}</span>
              </div>
            )}
            {recentLogins.length > 0 && (
              <div className="pt-2 border-t border-slate-800 space-y-1">
                <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                  Recent Sign-Ins
                </div>
                {recentLogins.map((ts, idx) => (
                  <div key={`${ts}-${idx}`} className="text-[11px] font-mono text-slate-400 tabular-nums">
                    • {formatRealTimeDateTime(ts)}{' '}
                    <span className="text-emerald-400 font-sans font-semibold">
                      ({formatRelativeTime(ts, nowMs)})
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Account Quick Actions */}
          <div className="space-y-2">
            {isEmployee && onOpenEmployeePortal && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenEmployeePortal();
                }}
                data-testid="account-modal-employee-portal-btn"
                className="w-full py-2.5 px-4 rounded-xl bg-blue-950/40 hover:bg-blue-900/50 border border-blue-500/35 text-xs font-bold text-blue-300 flex items-center justify-between transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Briefcase className="w-4 h-4 text-blue-400" />
                  <span>Open Employee Portal (Attendance &amp; Leave)</span>
                </span>
                <span className="text-[11px]">/employee &rarr;</span>
              </button>
            )}

            {!isAdmin && !isEmployee && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenUserHistory();
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-xs font-semibold text-white flex items-center justify-between transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <History className="w-4 h-4 text-indigo-400" />
                  <span>My Submissions &amp; Consultation History</span>
                </span>
                <span className="px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 font-bold text-[10px]">
                  {userActivityCount}
                </span>
              </button>
            )}

            {(isAdmin || bootstrapNeeded) && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAdminConsole();
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-emerald-950/40 hover:bg-emerald-900/50 border border-emerald-500/30 text-xs font-bold text-emerald-300 flex items-center justify-between transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  <span>
                    {isEmployeeStaffOnly
                      ? 'Open Admin Panel (Leads, Demos & Services)'
                      : isAdmin
                      ? 'Open Admin Management Portal'
                      : 'Initialize Super Admin Access'}
                  </span>
                </span>
                <span className="text-[11px]">/admin &rarr;</span>
              </button>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-950 border-t border-slate-800 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleSignOut}
            data-testid="account-modal-signout-btn"
            className="px-4 py-2 rounded-xl border border-rose-500/30 bg-rose-950/30 hover:bg-rose-900/50 text-rose-300 font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold text-xs transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
