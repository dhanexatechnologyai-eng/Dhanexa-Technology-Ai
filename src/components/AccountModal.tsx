import React, { useEffect, useState } from 'react';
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
  Download,
  BellOff,
  Trash2,
  Scale,
  Database,
  FileText,
  Send,
  AlertTriangle,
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
import {
  DataPrivacyRequest,
  DataPrivacyRequestType,
  EnquirySubmission,
  PartnerSubmission,
} from '../types/index.ts';
import {
  buildDataPrincipalExportPayload,
  DEFAULT_SITE_CONSENT_PREFERENCES,
  DPDP_GRIEVANCE_OFFICER,
  SiteConsentPreferences,
} from '../utils/dpdpCompliance.ts';
import { toSafeMediaUrl } from '../utils/securityUtils.ts';
import {
  executeCustomerDataErasure,
  submitDataPrivacyRequest,
  subscribeUserPrivacyRequests,
  withdrawCommunicationConsent,
} from '../lib/privacyService.ts';
import { filterUserLeads, filterUserPartners } from '../utils/userHistory.ts';

export type AccountModalTab = 'overview' | 'manage-data';

interface AccountModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: AccountModalTab;
  userActivityCount: number;
  onOpenUserHistory: () => void;
  onOpenAdminConsole: () => void;
  onOpenEmployeePortal?: () => void;
  leads?: EnquirySubmission[];
  partners?: PartnerSubmission[];
  onOpenPrivacyLegal?: (tab: 'privacy' | 'rights' | 'terms') => void;
  siteConsent?: SiteConsentPreferences;
  onUpdateSiteConsent?: (
    prefs: Pick<SiteConsentPreferences, 'analytics' | 'communications'>
  ) => void;
}

const REQUEST_TYPE_LABELS: Record<DataPrivacyRequestType, string> = {
  erasure: 'Data Deletion / Erasure (Sec. 12)',
  data_access: 'Data Access Summary (Sec. 11)',
  correction: 'Data Correction / Update (Sec. 12)',
  consent_withdrawal: 'Consent Withdrawal (Sec. 6(4))',
  grievance: 'Privacy Grievance (Sec. 13)',
};

const REQUEST_STATUS_STYLES: Record<DataPrivacyRequest['status'], string> = {
  open: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  in_progress: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  completed: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  rejected: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
};

export const AccountModal: React.FC<AccountModalProps> = ({
  isOpen,
  onClose,
  initialTab = 'overview',
  userActivityCount,
  onOpenUserHistory,
  onOpenAdminConsole,
  onOpenEmployeePortal,
  leads = [],
  partners = [],
  onOpenPrivacyLegal,
  siteConsent = DEFAULT_SITE_CONSENT_PREFERENCES,
  onUpdateSiteConsent,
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
  const [activeTab, setActiveTab] = useState<AccountModalTab>(initialTab);
  const [privacyNoticeMsg, setPrivacyNoticeMsg] = useState<string | null>(null);
  const [privacyErrorMsg, setPrivacyErrorMsg] = useState<string | null>(null);
  const [privacyBusy, setPrivacyBusy] = useState(false);
  const [confirmEraseStep, setConfirmEraseStep] = useState(false);

  // Tracked Data Principal deletion / access / correction request form
  const [requestType, setRequestType] = useState<DataPrivacyRequestType>('erasure');
  const [requestDetails, setRequestDetails] = useState('');
  const [privacyRequests, setPrivacyRequests] = useState<DataPrivacyRequest[]>([]);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setPrivacyNoticeMsg(null);
      setPrivacyErrorMsg(null);
      setConfirmEraseStep(false);
    }
  }, [isOpen, initialTab]);

  useEffect(() => {
    if (!isOpen || !user?.uid || activeTab !== 'manage-data') return;
    const unsub = subscribeUserPrivacyRequests(
      user.uid,
      (items) => setPrivacyRequests(items),
      () => {
        // Keep current list on transient offline error
      }
    );
    return () => unsub();
  }, [isOpen, user?.uid, activeTab]);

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

  const identity = { uid: user.uid, email: user.email };
  const myLeads = filterUserLeads(leads, identity);
  const myPartners = filterUserPartners(partners, identity);

  const handleSignOut = async () => {
    await logout();
    onClose();
  };

  const handleExportMyData = () => {
    const bundle = buildDataPrincipalExportPayload({
      userProfile,
      leads: myLeads,
      partners: myPartners,
    });
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `dhanexa-my-data-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setPrivacyErrorMsg(null);
    setPrivacyNoticeMsg('Personal data summary downloaded as JSON (DPDP Act 2023 Sec. 11).');
  };

  const handleWithdrawConsent = async () => {
    setPrivacyBusy(true);
    setPrivacyNoticeMsg(null);
    setPrivacyErrorMsg(null);
    try {
      await withdrawCommunicationConsent(user, userProfile?.settings);
      onUpdateSiteConsent?.({ analytics: false, communications: false });
      setPrivacyNoticeMsg(
        'Consent withdrawn. Optional analytics, email, WhatsApp, and product update alerts are now turned off (DPDP Sec. 6(4)).'
      );
    } catch {
      setPrivacyErrorMsg('Could not update consent preferences right now. Please try again.');
    } finally {
      setPrivacyBusy(false);
    }
  };

  const handleSubmitTrackedRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setPrivacyBusy(true);
    setPrivacyNoticeMsg(null);
    setPrivacyErrorMsg(null);
    try {
      const trimmedDetails = requestDetails.trim();
      const ticket = await submitDataPrivacyRequest({
        user,
        requestType,
        details:
          trimmedDetails ||
          `Data Principal submitted ${REQUEST_TYPE_LABELS[requestType]} via Manage Data & Erasure tab.`,
      });
      setRequestDetails('');
      setPrivacyNoticeMsg(
        `Request logged (Ref: ${ticket.id}). Our Data Protection & Grievance Officer will acknowledge within 48 business hours.`
      );
    } catch {
      setPrivacyErrorMsg(
        'Could not log your request right now. Please try again or email info@dhanexatechnologies.site.'
      );
    } finally {
      setPrivacyBusy(false);
    }
  };

  const handleExecuteErasure = async () => {
    if (isAdmin || isEmployee) return;
    setPrivacyBusy(true);
    setPrivacyNoticeMsg(null);
    setPrivacyErrorMsg(null);
    try {
      const profileSummaryParts = [
        userProfile?.organization ? `Org: ${userProfile.organization}` : null,
        userProfile?.phone ? `Phone: ${userProfile.phone}` : null,
        `Linked leads: ${myLeads.length}, Linked partners: ${myPartners.length}`,
      ].filter(Boolean);
      await executeCustomerDataErasure(
        user,
        `Self-service account erasure completed by user (${profileSummaryParts.join(' · ')}). User profile deleted immediately; linked records cleared.`
      );
      await logout().catch(() => {});
      setConfirmEraseStep(false);
      onClose();
    } catch {
      setPrivacyErrorMsg(
        'Immediate erasure could not be completed. Use the Deletion Request form above to log a tracked ticket.'
      );
    } finally {
      setPrivacyBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200">
      <div
        className="relative w-full max-w-xl max-h-[90dvh] flex flex-col rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl overflow-hidden text-slate-100"
        role="dialog"
        aria-modal="true"
        aria-labelledby="account-modal-title"
        data-testid="account-modal"
      >
        {/* Header */}
        <div className="p-4 sm:p-6 pb-4 border-b border-slate-800 bg-slate-950/60 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center border shrink-0 ${
                  isEmployeeStaffOnly || isAdmin
                    ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
                    : isEmployee
                    ? 'bg-blue-500/15 border-blue-500/30 text-blue-400'
                    : 'bg-indigo-500/15 border-indigo-500/30 text-indigo-400'
                }`}
              >
                {isEmployeeStaffOnly || isEmployee ? (
                  <Briefcase className="w-5 h-5" />
                ) : isAdmin ? (
                  <ShieldCheck className="w-5 h-5" />
                ) : (
                  <UserCheck className="w-5 h-5" />
                )}
              </div>
              <div className="min-w-0">
                <h2 id="account-modal-title" className="text-base sm:text-lg font-bold text-white truncate">
                  {isEmployeeStaffOnly || isEmployee
                    ? 'Employee Account'
                    : isAdmin
                    ? 'Admin Account'
                    : 'Signed-In Account'}
                </h2>
                <p className="text-xs text-slate-400 truncate">
                  {activeTab === 'manage-data'
                    ? 'View stored personal data, manage consent & request erasure (DPDP Act 2023)'
                    : isEmployeeStaffOnly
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
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
              aria-label={isAdmin ? 'Close Admin Account' : 'Close Signed-In Account'}
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Tabs: Account Overview | Manage Data & Erasure */}
          <div
            role="tablist"
            aria-label="Account sections"
            className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-900 border border-slate-800"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'overview'}
              onClick={() => setActiveTab('overview')}
              data-testid="account-tab-overview"
              className={`px-2 sm:px-3 py-2 rounded-lg text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === 'overview'
                  ? 'bg-slate-800 text-white shadow-sm border border-slate-700'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="truncate">Account Overview</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'manage-data'}
              onClick={() => setActiveTab('manage-data')}
              data-testid="account-tab-manage-data"
              className={`px-2 sm:px-3 py-2 rounded-lg text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === 'manage-data'
                  ? 'bg-emerald-600/20 text-emerald-200 border border-emerald-500/40 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Scale className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="truncate">Manage Data &amp; Erasure</span>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-5">
          {activeTab === 'overview' ? (
            <>
              {/* Identity Card */}
              <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 flex items-center gap-4">
                <div className="w-14 h-14 rounded-full overflow-hidden border-2 border-emerald-500/50 bg-slate-800 flex items-center justify-center shrink-0">
                  {toSafeMediaUrl(user.photoURL) ? (
                    <img
                      src={toSafeMediaUrl(user.photoURL)!}
                      alt={displayName}
                      referrerPolicy="no-referrer"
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

                <button
                  type="button"
                  onClick={() => setActiveTab('manage-data')}
                  className="w-full py-2.5 px-4 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-xs font-semibold text-emerald-300 flex items-center justify-between transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Scale className="w-4 h-4 text-emerald-400" />
                    <span>Manage My Personal Data, Consent &amp; Erasure (DPDP Act 2023)</span>
                  </span>
                  <span className="text-[11px]">Open Tab &rarr;</span>
                </button>
              </div>
            </>
          ) : (
            /* Manage Data & Erasure Tab (India DPDP Act, 2023) */
            <div className="space-y-4" data-testid="account-manage-data-panel">
              {privacyNoticeMsg && (
                <div className="p-3 rounded-xl bg-emerald-950/40 border border-emerald-500/35 text-xs text-emerald-200 leading-relaxed">
                  {privacyNoticeMsg}
                </div>
              )}
              {privacyErrorMsg && (
                <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-500/35 text-xs text-rose-200 leading-relaxed">
                  {privacyErrorMsg}
                </div>
              )}

              {/* 1. View Your Stored Personal Data (DPDP Sec. 11) */}
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-white flex items-center gap-1.5">
                    <Database className="w-4 h-4 text-emerald-400" />
                    <span>Your Stored Personal Data (DPDP Sec. 11)</span>
                  </span>
                  {onOpenPrivacyLegal && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenPrivacyLegal('privacy');
                      }}
                      className="text-[11px] font-semibold text-emerald-400 hover:underline cursor-pointer"
                    >
                      Full Privacy Notice &rarr;
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px]">
                  <div className="p-2.5 rounded-lg bg-slate-900 border border-slate-800">
                    <div className="text-slate-400">Account Name &amp; Email</div>
                    <div className="mt-0.5 font-semibold text-white truncate">{displayName}</div>
                    <div className="text-slate-300 truncate">{user.email}</div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-900 border border-slate-800">
                    <div className="text-slate-400">Contact &amp; Organization</div>
                    <div className="mt-0.5 font-semibold text-white truncate">
                      {userProfile?.phone || employeeProfile?.phone || 'Not stored'}
                    </div>
                    <div className="text-slate-300 truncate">
                      {userProfile?.organization || employeeProfile?.department || 'Not stored'}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-900 border border-slate-800">
                    <div className="text-slate-400">Enquiries &amp; Demo Bookings</div>
                    <div className="mt-0.5 font-bold text-emerald-400">
                      {myLeads.length} record{myLeads.length === 1 ? '' : 's'} linked
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-900 border border-slate-800">
                    <div className="text-slate-400">Partner Applications</div>
                    <div className="mt-0.5 font-bold text-cyan-400">
                      {myPartners.length} record{myPartners.length === 1 ? '' : 's'} linked
                    </div>
                  </div>
                </div>

                {myLeads.length > 0 && (
                  <div className="pt-2 border-t border-slate-800/80 space-y-1.5">
                    <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                      Recent Linked Submissions
                    </div>
                    {myLeads.slice(0, 3).map((lead) => (
                      <div
                        key={lead.id}
                        className="flex items-center justify-between gap-2 text-[11px] px-2.5 py-1.5 rounded-lg bg-slate-900/80 border border-slate-800"
                      >
                        <span className="truncate text-slate-200 font-medium">
                          {lead.serviceName} · {lead.organization}
                        </span>
                        <span className="text-[10px] font-mono text-slate-400 shrink-0">
                          {lead.id}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="pt-1 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleExportMyData}
                    disabled={privacyBusy}
                    data-testid="account-export-data-btn"
                    className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Export My Data (.json)</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleWithdrawConsent}
                    disabled={privacyBusy}
                    data-testid="account-withdraw-consent-btn"
                    className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <BellOff className="w-3.5 h-3.5 text-amber-400" />
                    <span>Withdraw All Optional Consent</span>
                  </button>
                </div>
              </div>

              {/* 2. Site Consent Controls (Off by Default) */}
              {onUpdateSiteConsent && (
                <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5">
                  <div className="text-xs font-bold text-white flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-400" />
                    <span>Active Consent Preferences (Off by Default)</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <label className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-slate-900 border border-slate-800 text-xs cursor-pointer">
                      <span className="text-slate-200 font-medium">Anonymous Analytics</span>
                      <input
                        type="checkbox"
                        checked={siteConsent.analytics}
                        onChange={(e) =>
                          onUpdateSiteConsent({
                            analytics: e.target.checked,
                            communications: siteConsent.communications,
                          })
                        }
                        data-testid="account-consent-analytics"
                        className="w-4 h-4 rounded border-slate-600 bg-slate-950 text-emerald-500 cursor-pointer"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-slate-900 border border-slate-800 text-xs cursor-pointer">
                      <span className="text-slate-200 font-medium">Product Updates</span>
                      <input
                        type="checkbox"
                        checked={siteConsent.communications}
                        onChange={(e) =>
                          onUpdateSiteConsent({
                            analytics: siteConsent.analytics,
                            communications: e.target.checked,
                          })
                        }
                        data-testid="account-consent-communications"
                        className="w-4 h-4 rounded border-slate-600 bg-slate-950 text-emerald-500 cursor-pointer"
                      />
                    </label>
                  </div>
                </div>
              )}

              {/* 3. Request Data Deletion / Erasure or Correction (DPDP Sec. 12) */}
              <form
                onSubmit={handleSubmitTrackedRequest}
                data-testid="account-erasure-request-form"
                className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3"
              >
                <div className="text-xs font-bold text-white flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-indigo-400" />
                  <span>Request Data Deletion, Access, or Correction</span>
                </div>

                <div className="space-y-2">
                  <label className="block text-[11px] font-semibold text-slate-300">
                    Request Type
                    <select
                      value={requestType}
                      onChange={(e) => setRequestType(e.target.value as DataPrivacyRequestType)}
                      data-testid="account-erasure-type-select"
                      className="mt-1 w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                    >
                      <option value="erasure">Data Deletion / Erasure (Sec. 12)</option>
                      <option value="data_access">Data Access Summary (Sec. 11)</option>
                      <option value="correction">Data Correction / Update (Sec. 12)</option>
                      <option value="grievance">Privacy Grievance (Sec. 13)</option>
                    </select>
                  </label>

                  <label className="block text-[11px] font-semibold text-slate-300">
                    Specific Records or Details (optional, max 1500 chars)
                    <textarea
                      rows={3}
                      maxLength={1500}
                      value={requestDetails}
                      onChange={(e) => setRequestDetails(e.target.value)}
                      placeholder="Example: Please erase my previous demo booking records and remove my contact email from enquiry logs."
                      data-testid="account-erasure-details-input"
                      className="mt-1 w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 resize-none"
                    />
                  </label>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <span className="text-[11px] text-slate-400">
                    Grievance Officer: {DPDP_GRIEVANCE_OFFICER.email}
                  </span>
                  <button
                    type="submit"
                    disabled={privacyBusy}
                    data-testid="account-submit-erasure-btn"
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{privacyBusy ? 'Submitting...' : 'Submit Privacy Request'}</span>
                  </button>
                </div>
              </form>

              {/* 4. Immediate Customer Account Profile Erasure */}
              {!isAdmin && !isEmployee ? (
                <div className="p-4 rounded-xl bg-rose-950/20 border border-rose-500/30 space-y-2.5">
                  <div className="text-xs font-bold text-rose-200 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-rose-400" />
                    <span>Immediate Account Profile Erasure</span>
                  </div>
                  {!confirmEraseStep ? (
                    <button
                      type="button"
                      onClick={() => setConfirmEraseStep(true)}
                      disabled={privacyBusy}
                      data-testid="account-erase-data-btn"
                      className="w-full px-3 py-2 rounded-xl bg-rose-950/40 hover:bg-rose-950/70 border border-rose-500/40 text-rose-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Erase My Account Profile &amp; Queue Linked Record Deletion</span>
                    </button>
                  ) : (
                    <div className="p-3 rounded-xl bg-rose-950/50 border border-rose-500/50 space-y-2">
                      <p className="text-[11px] text-rose-100 leading-relaxed">
                        Confirm permanent erasure of your portal profile and queue deletion of linked enquiry/partner records (DPDP Act 2023 Sec. 12). You will be signed out immediately.
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handleExecuteErasure}
                          disabled={privacyBusy}
                          data-testid="account-confirm-erase-btn"
                          className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                        >
                          {privacyBusy ? 'Erasing...' : 'Confirm Permanent Erasure'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmEraseStep(false)}
                          className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-semibold cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 text-[11px] text-slate-400 leading-relaxed">
                  Statutory employment &amp; payroll records are retained as required under Indian labour laws (DPDP Act 2023 Sec. 7(i)). For non-statutory data erasure or correction, submit a tracked request above.
                </div>
              )}

              {/* 5. Live Privacy & Erasure Requests Tracker */}
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white">
                    Your Privacy &amp; Erasure Requests ({privacyRequests.length})
                  </span>
                </div>
                {privacyRequests.length === 0 ? (
                  <p className="text-[11px] text-slate-400">
                    No privacy or deletion requests submitted yet. Any request submitted above will appear here with live status tracking.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
                    {privacyRequests.map((req) => (
                      <div
                        key={req.id}
                        className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-semibold text-white">
                            {REQUEST_TYPE_LABELS[req.requestType] || req.requestType}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                              REQUEST_STATUS_STYLES[req.status]
                            }`}
                          >
                            {req.status.replace('_', ' ')}
                          </span>
                        </div>
                        <div className="text-[10px] font-mono text-slate-400">
                          {req.id} · {formatRealTimeDateTime(req.createdAt)}
                        </div>
                        {req.details && (
                          <p className="text-[11px] text-slate-300 leading-snug line-clamp-2">
                            {req.details}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-950 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleSignOut}
            data-testid="account-modal-signout-btn"
            className="min-h-[40px] px-4 py-2 rounded-xl border border-rose-500/30 bg-rose-950/30 hover:bg-rose-900/50 text-rose-300 font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold text-xs transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
