import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  HeartHandshake,
  Inbox,
  Mail,
  Phone,
  Plus,
  Scale,
  Search,
  Shield,
  Trash2,
  UserCheck,
  UserX,
  Users,
  X,
} from 'lucide-react';
import {
  ActivityLogEntry,
  AdminMember,
  AdminRole,
  DataPrivacyRequest,
  DataPrivacyRequestType,
  EnquirySubmission,
  PartnerSubmission,
  ServiceDetail,
  UserProfile,
} from '../../types/index.ts';
import { ResponsiveTableWrapper } from '../ResponsiveTableWrapper.tsx';
import {
  canEditUsers,
  computeDashboardMetrics,
  computeLeadsByService,
  computeLeadsByStatus,
  computeMonthlyTrends,
  formatAdminRoleLabel,
  formatLeadsCsv,
} from '../../utils/adminLogic.ts';
import {
  formatUsersExportCsv,
  shouldHideRawTargetId,
} from '../../utils/accountProfileLogic.ts';
import { sanitizeCsvCell } from '../../utils/securityUtils.ts';
import {
  countOpenPrivacyRequests,
  findUserLinkedLeads,
  findUserLinkedPartners,
  findUserPrivacyRequests,
  isSelfDeletedAccountRequest,
  matchesPrivacyFilterTab,
  PrivacyRequestFilterTab,
} from '../../utils/adminUserPrivacyLogic.ts';
import {
  ActivityLogCategory,
  classifyActivityLogCategory,
  getActivityLogActionStyle,
} from '../../utils/emailTemplates.ts';
import {
  SortOrder,
  formatRealTimeDateTime,
  formatRelativeTime,
  getLocalDateInputValue,
  sortByDateOrder,
} from '../../utils/dateTimeSort.ts';
import { SortOrderToggle, useRealTimeTick } from '../SortOrderToggle.tsx';

/* ==================== 1. USERS VIEW ==================== */

const PRIVACY_TYPE_LABELS: Record<DataPrivacyRequestType, string> = {
  erasure: 'Data Deletion / Erasure',
  data_access: 'Data Access Summary',
  correction: 'Data Correction',
  consent_withdrawal: 'Consent Withdrawal',
  grievance: 'Privacy Grievance',
};

const PRIVACY_STATUS_STYLES: Record<DataPrivacyRequest['status'], string> = {
  open: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
  in_progress: 'bg-sky-500/15 text-sky-300 border-sky-500/35',
  completed: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
  rejected: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
};

interface UsersViewProps {
  users: UserProfile[];
  leads?: EnquirySubmission[];
  partners?: PartnerSubmission[];
  privacyRequests?: DataPrivacyRequest[];
  initialSection?: 'users' | 'privacy';
  currentRole: AdminRole;
  hasMore: boolean;
  onLoadMore: () => void;
  onToggleActive: (u: UserProfile, active: boolean) => Promise<void>;
  onDeleteUser: (u: UserProfile) => Promise<void>;
  onUpdatePrivacyRequest?: (
    req: DataPrivacyRequest,
    patch: { status: DataPrivacyRequest['status']; resolutionNote?: string }
  ) => Promise<void>;
  onDeletePrivacyRequest?: (req: DataPrivacyRequest) => Promise<void>;
  onDeleteLinkedLead?: (lead: EnquirySubmission) => Promise<void>;
  onDeleteLinkedPartner?: (partner: PartnerSubmission) => Promise<void>;
}

export const AdminUsersView: React.FC<UsersViewProps> = ({
  users,
  leads = [],
  partners = [],
  privacyRequests = [],
  initialSection = 'users',
  currentRole,
  hasMore,
  onLoadMore,
  onToggleActive,
  onDeleteUser,
  onUpdatePrivacyRequest,
  onDeletePrivacyRequest,
  onDeleteLinkedLead,
  onDeleteLinkedPartner,
}) => {
  const isSuperAdmin = currentRole === 'super_admin';
  const [sectionTab, setSectionTab] = useState<'users' | 'privacy'>(
    isSuperAdmin ? initialSection : 'users'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [sortOrder, setSortOrder] = useState<SortOrder>('newest');
  const [selectedUser, setSelectedUser] = useState<UserProfile | null>(null);
  const [privacyFilter, setPrivacyFilter] = useState<PrivacyRequestFilterTab>('all');
  const [draftStatusById, setDraftStatusById] = useState<Record<string, DataPrivacyRequest['status']>>({});
  const [draftNoteById, setDraftNoteById] = useState<Record<string, string>>({});
  const [savingReqId, setSavingReqId] = useState<string | null>(null);
  const [confirmDeleteReqId, setConfirmDeleteReqId] = useState<string | null>(null);
  const [expandedReqId, setExpandedReqId] = useState<string | null>(null);
  const canEdit = canEditUsers(currentRole);
  const nowMs = useRealTimeTick(30000);

  useEffect(() => {
    if (isSuperAdmin) {
      setSectionTab(initialSection);
    } else {
      setSectionTab('users');
    }
  }, [initialSection, isSuperAdmin]);

  const activeUserUidSet = useMemo(
    () => new Set(users.filter((u) => !u.deletedAt).map((u) => u.uid)),
    [users]
  );

  const visibleUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = users.filter((u) => {
      if (u.deletedAt) return false;
      if (!q) return true;
      return `${u.displayName} ${u.email} ${u.organization || ''} ${u.phone || ''}`
        .toLowerCase()
        .includes(q);
    });
    return sortByDateOrder(filtered, (u) => u.lastLoginAt || u.createdAt, sortOrder);
  }, [users, searchQuery, sortOrder]);

  const openPrivacyCount = useMemo(
    () => countOpenPrivacyRequests(privacyRequests),
    [privacyRequests]
  );

  const newRequestsCount = useMemo(
    () =>
      privacyRequests.filter((r) => matchesPrivacyFilterTab(r, 'all', activeUserUidSet)).length,
    [privacyRequests, activeUserUidSet]
  );

  const openPendingCount = useMemo(
    () =>
      privacyRequests.filter((r) => matchesPrivacyFilterTab(r, 'open', activeUserUidSet)).length,
    [privacyRequests, activeUserUidSet]
  );

  const selfDeletedCount = useMemo(
    () =>
      privacyRequests.filter((r) => matchesPrivacyFilterTab(r, 'self_deleted', activeUserUidSet))
        .length,
    [privacyRequests, activeUserUidSet]
  );

  const resolvedPrivacyCount = useMemo(
    () =>
      privacyRequests.filter((r) => matchesPrivacyFilterTab(r, 'completed', activeUserUidSet))
        .length,
    [privacyRequests, activeUserUidSet]
  );

  const filteredPrivacyRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const base = privacyRequests.filter((req) => {
      if (!matchesPrivacyFilterTab(req, privacyFilter, activeUserUidSet)) {
        return false;
      }
      if (!q) return true;
      return `${req.id} ${req.userEmail} ${req.userName || ''} ${req.requestType} ${req.details || ''}`
        .toLowerCase()
        .includes(q);
    });
    return sortByDateOrder(base, (r) => r.createdAt, sortOrder);
  }, [privacyRequests, privacyFilter, activeUserUidSet, searchQuery, sortOrder]);

  const handleExportCsv = () => {
    const csv = formatUsersExportCsv(visibleUsers);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `dhanexa_users_${getLocalDateInputValue()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const buildSessionTimeline = (
    loginHistory?: string[],
    logoutHistory?: string[],
    lastLoginAt?: string,
    lastLogoutAt?: string
  ) => {
    const events: Array<{ type: 'login' | 'logout'; ts: string }> = [];
    const logins =
      loginHistory && loginHistory.length > 0
        ? loginHistory
        : lastLoginAt
        ? [lastLoginAt]
        : [];
    const logouts =
      logoutHistory && logoutHistory.length > 0
        ? logoutHistory
        : lastLogoutAt
        ? [lastLogoutAt]
        : [];
    for (const ts of logins) {
      events.push({ type: 'login', ts });
    }
    for (const ts of logouts) {
      events.push({ type: 'logout', ts });
    }
    return sortByDateOrder(events, (ev) => ev.ts, sortOrder);
  };

  const selectedUserLeads = useMemo(
    () => (selectedUser ? findUserLinkedLeads(selectedUser, leads) : []),
    [selectedUser, leads]
  );
  const selectedUserPartners = useMemo(
    () => (selectedUser ? findUserLinkedPartners(selectedUser, partners) : []),
    [selectedUser, partners]
  );
  const selectedUserPrivacyReqs = useMemo(
    () => (selectedUser ? findUserPrivacyRequests(selectedUser, privacyRequests) : []),
    [selectedUser, privacyRequests]
  );

  const handleSavePrivacyUpdate = async (req: DataPrivacyRequest) => {
    if (!onUpdatePrivacyRequest) return;
    const nextStatus = draftStatusById[req.id] ?? req.status;
    const nextNote = draftNoteById[req.id] ?? req.resolutionNote ?? '';
    setSavingReqId(req.id);
    try {
      await onUpdatePrivacyRequest(req, {
        status: nextStatus,
        resolutionNote: nextNote,
      });
    } finally {
      setSavingReqId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Sub-navigation between Registered Users and Privacy / Erasure & Deleted Accounts */}
      {isSuperAdmin && (
        <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-slate-900 border border-slate-800">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSectionTab('users')}
              data-testid="admin-users-tab-directory"
              className={`px-3.5 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer ${
                sectionTab === 'users'
                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/40'
                  : 'bg-slate-950 text-slate-300 border border-slate-800 hover:text-white'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Registered Users</span>
              <span className="px-1.5 py-0.5 rounded bg-slate-800 text-[10px] font-mono text-slate-200">
                {users.filter((u) => !u.deletedAt).length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSectionTab('privacy')}
              data-testid="admin-users-tab-privacy"
              className={`px-3.5 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer ${
                sectionTab === 'privacy'
                  ? 'bg-rose-500/15 text-rose-300 border border-rose-500/40'
                  : 'bg-slate-950 text-slate-300 border border-slate-800 hover:text-white'
              }`}
            >
              <Scale className="w-3.5 h-3.5" />
              <span>Privacy, Erasure &amp; Deleted Accounts</span>
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                  openPrivacyCount > 0
                    ? 'bg-rose-500 text-white font-extrabold'
                    : 'bg-slate-800 text-slate-200'
                }`}
              >
                {privacyRequests.length}
              </span>
            </button>
          </div>

          {openPrivacyCount > 0 && sectionTab === 'users' && (
            <button
              type="button"
              onClick={() => setSectionTab('privacy')}
              className="px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>
                {openPrivacyCount} open DPDP / erasure alert{openPrivacyCount === 1 ? '' : 's'}
              </span>
            </button>
          )}
        </div>
      )}

      {/* Search & Toolbar */}
      <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              sectionTab === 'privacy'
                ? 'Search DPDP tickets by ref ID, user email, name, or details...'
                : 'Search registered users by name, email, company, phone...'
            }
            className="w-full pl-9 pr-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:border-emerald-500"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!canEdit && (
            <span className="text-xs text-slate-400">Read-only (Sales Admin)</span>
          )}
          <SortOrderToggle
            value={sortOrder}
            onChange={setSortOrder}
            testIdPrefix="users-sort"
          />
          {sectionTab === 'users' && (
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={visibleUsers.length === 0}
              className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-emerald-400" />
              <span>Export CSV</span>
            </button>
          )}
        </div>
      </div>

      {sectionTab === 'users' ? (
        <>
          {visibleUsers.length === 0 ? (
            <div className="p-10 rounded-xl bg-slate-900 border border-slate-800 text-center text-xs text-slate-400">
              No registered portal users found.
            </div>
          ) : (
            <ResponsiveTableWrapper
              ariaLabel="Portal users table"
              className="rounded-xl bg-slate-900 border border-slate-800 overflow-hidden"
            >
              <table className="w-full min-w-[720px] text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-800 bg-slate-950/60 text-slate-400">
                    <th className="py-3 px-4 font-semibold">User (Tap for Details)</th>
                    <th className="py-3 px-4 font-semibold">Company / Phone</th>
                    <th className="py-3 px-4 font-semibold">Queries &amp; Activity</th>
                    <th className="py-3 px-4 font-semibold">Last Login</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                    <th className="py-3 px-4 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {visibleUsers.map((u) => {
                    const isActive = u.active !== false;
                    const linkedLeads = findUserLinkedLeads(u, leads);
                    const linkedPartners = findUserLinkedPartners(u, partners);
                    const linkedPrivacy = findUserPrivacyRequests(u, privacyRequests);
                    const totalQueries = linkedLeads.length + linkedPartners.length;
                    return (
                      <tr
                        key={u.uid}
                        onClick={() => setSelectedUser(u)}
                        className="enquiry-row-zoom cursor-pointer hover:bg-slate-800/40 transition-colors"
                        data-testid={`admin-user-row-${u.uid}`}
                      >
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2">
                            <span
                              className={`w-2 h-2 rounded-full shrink-0 ${
                                u.isOnline ? 'bg-emerald-400 animate-pulse' : 'bg-slate-600'
                              }`}
                              title={u.isOnline ? 'Online' : 'Offline'}
                            />
                            <span className="font-bold text-white hover:text-emerald-300">
                              {u.displayName || 'User'}
                            </span>
                          </div>
                          <div className="text-slate-400 pl-4">{u.email}</div>
                        </td>
                        <td className="py-3 px-4 text-slate-300">
                          <div>{u.organization || linkedLeads[0]?.organization || '—'}</div>
                          <div className="text-slate-400 font-mono">
                            {u.phone || linkedLeads[0]?.phone || '—'}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 font-semibold text-[11px]">
                              {totalQueries} {totalQueries === 1 ? 'query' : 'queries'}
                            </span>
                            {linkedPrivacy.length > 0 && (
                              <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 font-semibold text-[11px]">
                                {linkedPrivacy.length} DPDP
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono text-[11px] text-slate-400 tabular-nums space-y-0.5">
                          <div>
                            <span className="text-emerald-400">In:</span>{' '}
                            {u.lastLoginAt ? formatRealTimeDateTime(u.lastLoginAt) : '—'}
                            {u.lastLoginAt && formatRelativeTime(u.lastLoginAt, nowMs) ? (
                              <span className="text-emerald-400/80 font-sans ml-1">
                                ({formatRelativeTime(u.lastLoginAt, nowMs)})
                              </span>
                            ) : null}
                          </div>
                          <div>
                            <span className="text-amber-400">Out:</span>{' '}
                            {u.lastLogoutAt ? formatRealTimeDateTime(u.lastLogoutAt) : 'Active / Never'}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex flex-col gap-0.5">
                            <span
                              className={`font-semibold ${
                                isActive ? 'text-emerald-400' : 'text-rose-400'
                              }`}
                            >
                              {isActive ? 'Active' : 'Deactivated'}
                            </span>
                            <span className="text-[11px] text-slate-400">
                              {u.isOnline ? 'Online now' : 'Offline'}
                            </span>
                          </div>
                        </td>
                        <td
                          className="py-3 px-4 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setSelectedUser(u)}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5 text-emerald-400" />
                              <span>Details</span>
                            </button>
                            {canEdit && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => onToggleActive(u, !isActive)}
                                  aria-label={`${isActive ? 'Deactivate' : 'Activate'} ${u.email}`}
                                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                                >
                                  {isActive ? (
                                    <UserX className="w-3.5 h-3.5 text-amber-400" />
                                  ) : (
                                    <UserCheck className="w-3.5 h-3.5 text-emerald-400" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteUser(u)}
                                  aria-label={`Delete user ${u.email}`}
                                  className="p-1.5 rounded-lg bg-rose-950/40 hover:bg-rose-900/60 text-rose-300 border border-rose-500/30 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </ResponsiveTableWrapper>
          )}

          {hasMore && (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={onLoadMore}
                className="px-4 py-2 rounded-lg bg-slate-900 border border-slate-700 hover:bg-slate-800 text-xs font-semibold text-slate-200 cursor-pointer"
              >
                Load Next Page
              </button>
            </div>
          )}
        </>
      ) : (
        /* Dedicated Super Admin Privacy, Erasure & Self-Deleted Accounts Section */
        <div className="space-y-4" data-testid="admin-privacy-requests-section">
          {/* Quick Filter Chips */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {(
              [
                {
                  key: 'all',
                  label: `All Requests (${newRequestsCount})`,
                  title: 'New and unreviewed incoming requests',
                },
                {
                  key: 'open',
                  label: `Open / Pending (${openPendingCount})`,
                  title: 'Requests updated to Open / Pending or In Progress',
                },
                {
                  key: 'self_deleted',
                  label: `Self-Deleted Accounts (${selfDeletedCount})`,
                  title: 'Accounts self-deleted by the user',
                },
                {
                  key: 'completed',
                  label: `Resolved (${resolvedPrivacyCount})`,
                  title: 'Completed or rejected requests',
                },
              ] as const
            ).map((chip) => (
              <button
                key={chip.key}
                type="button"
                title={chip.title}
                onClick={() => setPrivacyFilter(chip.key)}
                data-testid={`admin-privacy-filter-${chip.key}`}
                className={`px-3 py-1.5 rounded-lg font-semibold border transition-colors cursor-pointer ${
                  privacyFilter === chip.key
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                    : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-white'
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>

          {filteredPrivacyRequests.length === 0 ? (
            <div className="p-10 rounded-xl bg-slate-900 border border-slate-800 text-center text-xs text-slate-400">
              {privacyFilter === 'all'
                ? 'No new or unreviewed requests. Tickets updated to Open / Pending or Completed automatically move to their respective sections.'
                : privacyFilter === 'open'
                  ? 'No tickets currently in Open / Pending review.'
                  : privacyFilter === 'self_deleted'
                    ? 'No self-deleted account records found.'
                    : 'No resolved DPDP tickets yet.'}
            </div>
          ) : (
            <div className="space-y-3">
              {filteredPrivacyRequests.map((req) => {
                const selfDeleted = isSelfDeletedAccountRequest(req, activeUserUidSet);
                const linkedLeads = findUserLinkedLeads(
                  { uid: req.userId, email: req.userEmail },
                  leads
                );
                const linkedPartners = findUserLinkedPartners(
                  { uid: req.userId, email: req.userEmail },
                  partners
                );
                const totalRemaining = linkedLeads.length + linkedPartners.length;
                const statusValue = draftStatusById[req.id] ?? req.status;
                const noteValue = draftNoteById[req.id] ?? req.resolutionNote ?? '';
                const isExpanded = expandedReqId === req.id;

                return (
                  <div
                    key={req.id}
                    data-testid={`admin-privacy-card-${req.id}`}
                    className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-3 text-xs"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-white text-sm">
                            {req.userName || req.userEmail}
                          </span>
                          {selfDeleted ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-rose-500/15 text-rose-300 border border-rose-500/35">
                              Account Self-Deleted
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-indigo-500/15 text-indigo-300 border border-indigo-500/35">
                              {PRIVACY_TYPE_LABELS[req.requestType] || req.requestType}
                            </span>
                          )}
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                              PRIVACY_STATUS_STYLES[req.status]
                            }`}
                          >
                            {req.status.replace('_', ' ')}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400">
                          <span className="inline-flex items-center gap-1 text-slate-200">
                            <Mail className="w-3 h-3 text-emerald-400" />
                            <span>{req.userEmail}</span>
                          </span>
                          <span className="font-mono text-slate-400">Ref: {req.id}</span>
                          <span className="font-mono tabular-nums">
                            {formatRealTimeDateTime(req.createdAt)}{' '}
                            <span className="text-emerald-400 font-sans">
                              ({formatRelativeTime(req.createdAt, nowMs)})
                            </span>
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <a
                          href={`mailto:${encodeURIComponent(req.userEmail)}?subject=${encodeURIComponent(
                            `Dhanexa Technologies — DPDP Request Update (${req.id})`
                          )}&body=${encodeURIComponent(
                            `Hello ${req.userName || 'User'},\n\nRegarding your DPDP request (${req.id}):\n\nRegards,\nData Protection & Grievance Officer\nDhanexa Technologies Pvt. Ltd.\ninfo@dhanexatechnologies.site`
                          )}`}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold inline-flex items-center gap-1"
                        >
                          <Mail className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Email User</span>
                        </a>
                        {onDeletePrivacyRequest && (
                          confirmDeleteReqId === req.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={async () => {
                                  await onDeletePrivacyRequest(req);
                                  setConfirmDeleteReqId(null);
                                }}
                                className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold cursor-pointer"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteReqId(null)}
                                className="px-2 py-1.5 rounded-lg bg-slate-800 text-slate-300 cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteReqId(req.id)}
                              aria-label={`Delete privacy ticket ${req.id}`}
                              className="p-1.5 rounded-lg bg-rose-950/40 hover:bg-rose-900/60 text-rose-300 border border-rose-500/30 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )
                        )}
                      </div>
                    </div>

                    {req.details && (
                      <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 leading-relaxed">
                        {req.details}
                      </div>
                    )}

                    {/* Remaining linked leads/partners for erasure verification */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="text-[11px] text-slate-400">
                        Remaining linked records in CRM:{' '}
                        <span
                          className={`font-bold ${
                            totalRemaining > 0 ? 'text-amber-300' : 'text-emerald-400'
                          }`}
                        >
                          {linkedLeads.length} lead(s) · {linkedPartners.length} partner app(s)
                        </span>
                      </div>
                      {totalRemaining > 0 && (
                        <button
                          type="button"
                          onClick={() => setExpandedReqId(isExpanded ? null : req.id)}
                          className="text-[11px] font-semibold text-emerald-400 hover:underline cursor-pointer"
                        >
                          {isExpanded ? 'Hide Linked Records' : 'Inspect / Purge Linked Records'}
                        </button>
                      )}
                    </div>

                    {isExpanded && totalRemaining > 0 && (
                      <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 space-y-2">
                        {linkedLeads.map((lead) => (
                          <div
                            key={lead.id}
                            className="flex flex-wrap items-center justify-between gap-2 p-2 rounded bg-slate-900 border border-slate-800"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-white truncate">
                                {lead.serviceName} · {lead.organization} ({lead.status})
                              </div>
                              <div className="text-[11px] text-slate-400 truncate">
                                {lead.id} · {lead.phone} · {lead.message || 'No message'}
                              </div>
                            </div>
                            {onDeleteLinkedLead && (
                              <button
                                type="button"
                                onClick={() => onDeleteLinkedLead(lead)}
                                className="px-2.5 py-1 rounded bg-rose-950/60 hover:bg-rose-900 text-rose-200 border border-rose-500/35 text-[11px] font-semibold cursor-pointer"
                              >
                                Purge Lead
                              </button>
                            )}
                          </div>
                        ))}
                        {linkedPartners.map((partner) => (
                          <div
                            key={partner.id}
                            className="flex flex-wrap items-center justify-between gap-2 p-2 rounded bg-slate-900 border border-slate-800"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-white truncate">
                                Partner: {partner.organization} ({partner.category})
                              </div>
                              <div className="text-[11px] text-slate-400 truncate">
                                {partner.id} · {partner.phone}
                              </div>
                            </div>
                            {onDeleteLinkedPartner && (
                              <button
                                type="button"
                                onClick={() => onDeleteLinkedPartner(partner)}
                                className="px-2.5 py-1 rounded bg-rose-950/60 hover:bg-rose-900 text-rose-200 border border-rose-500/35 text-[11px] font-semibold cursor-pointer"
                              >
                                Purge Partner
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Super Admin Resolution Controls */}
                    {onUpdatePrivacyRequest && (
                      <div className="pt-2 border-t border-slate-800 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                        <div className="sm:col-span-3">
                          <select
                            value={statusValue}
                            onChange={(e) =>
                              setDraftStatusById((prev) => ({
                                ...prev,
                                [req.id]: e.target.value as DataPrivacyRequest['status'],
                              }))
                            }
                            aria-label={`Status for ${req.id}`}
                            className="w-full px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:border-emerald-500"
                          >
                            <option value="open">Open / Pending</option>
                            <option value="in_progress">In Progress (Pending)</option>
                            <option value="completed">Completed (Resolved)</option>
                            <option value="rejected">Rejected (Resolved)</option>
                          </select>
                        </div>
                        <div className="sm:col-span-6">
                          <input
                            type="text"
                            maxLength={1000}
                            value={noteValue}
                            onChange={(e) =>
                              setDraftNoteById((prev) => ({
                                ...prev,
                                [req.id]: e.target.value,
                              }))
                            }
                            placeholder="Resolution note (e.g. Data erased & confirmed via info@dhanexatechnologies.site)"
                            className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                          />
                        </div>
                        <div className="sm:col-span-3 flex justify-end">
                          <button
                            type="button"
                            disabled={savingReqId === req.id}
                            onClick={() => handleSavePrivacyUpdate(req)}
                            className="w-full sm:w-auto px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{savingReqId === req.id ? 'Saving...' : 'Save Update'}</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Interactive User Profile, Queries & Session Detail Modal */}
      {selectedUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          data-testid="admin-user-detail-modal"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedUser(null);
          }}
        >
          <div className="w-full max-w-2xl max-h-[90dvh] flex flex-col rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden text-xs">
            {/* Header */}
            <div className="px-4 sm:px-6 py-4 bg-slate-950 border-b border-slate-800 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-white truncate">
                    {selectedUser.displayName || 'Registered Portal User'}
                  </h3>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                      selectedUser.active !== false
                        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                        : 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                    }`}
                  >
                    {selectedUser.active !== false ? 'Active' : 'Deactivated'}
                  </span>
                </div>
                <p className="text-slate-400 truncate mt-0.5">{selectedUser.email}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedUser(null)}
                aria-label="Close user details"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-5">
              {/* Contact & Company Details */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800">
                  <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Email Address</span>
                  </div>
                  <div className="mt-1 font-semibold text-white break-all">{selectedUser.email}</div>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800">
                  <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-amber-400" />
                    <span>Phone / WhatsApp</span>
                  </div>
                  <div className="mt-1 font-semibold text-white font-mono">
                    {selectedUser.phone || selectedUserLeads[0]?.phone || 'Not provided'}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800">
                  <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Company / Institution</span>
                  </div>
                  <div className="mt-1 font-semibold text-white">
                    {selectedUser.organization || selectedUserLeads[0]?.organization || 'Not provided'}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800">
                  <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-indigo-400" />
                    <span>Registered On</span>
                  </div>
                  <div className="mt-1 font-semibold text-white font-mono">
                    {selectedUser.createdAt ? formatRealTimeDateTime(selectedUser.createdAt) : '—'}
                  </div>
                </div>
              </div>

              {selectedUser.consentWithdrawnAt && (
                <div className="p-3 rounded-xl bg-amber-950/30 border border-amber-500/35 text-amber-200 text-[11px]">
                  Communication consent withdrawn on{' '}
                  <span className="font-mono font-semibold">
                    {formatRealTimeDateTime(selectedUser.consentWithdrawnAt)}
                  </span>
                </div>
              )}

              {/* Enquiries & Demo Queries */}
              <div className="space-y-2.5">
                <div className="flex items-center gap-2 font-bold text-white">
                  <Inbox className="w-4 h-4 text-emerald-400" />
                  <span>Submitted Queries &amp; Demo Requests ({selectedUserLeads.length})</span>
                </div>
                {selectedUserLeads.length === 0 ? (
                  <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-400">
                    No enquiries or demo bookings submitted by this user yet.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {selectedUserLeads.map((lead) => (
                      <div
                        key={lead.id}
                        className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-white">
                            {lead.serviceName}{' '}
                            <span className="text-slate-400 font-normal">
                              ({lead.type === 'demo_request' ? 'Demo Booking' : 'Enquiry'})
                            </span>
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                            {lead.status.replace('_', ' ')}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 font-mono">
                          {lead.id} · {lead.organization} · {lead.phone} ·{' '}
                          {formatRealTimeDateTime(lead.createdAt)}
                        </div>
                        {lead.preferredDate && (
                          <div className="text-[11px] text-cyan-300">
                            Preferred Demo: {lead.preferredDate}
                            {lead.preferredTime ? ` (${lead.preferredTime})` : ''}
                          </div>
                        )}
                        {lead.message && (
                          <p className="text-slate-300 bg-slate-900/80 border border-slate-800 rounded-lg p-2.5 leading-relaxed">
                            {lead.message}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Partner Applications */}
              {selectedUserPartners.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2 font-bold text-white">
                    <HeartHandshake className="w-4 h-4 text-cyan-400" />
                    <span>Partner Applications ({selectedUserPartners.length})</span>
                  </div>
                  <div className="space-y-2">
                    {selectedUserPartners.map((p) => (
                      <div
                        key={p.id}
                        className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-white">
                            {p.organization} · {p.category.replace(/_/g, ' ')}
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                            {p.status}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 font-mono">
                          {p.id} · {p.phone} · {formatRealTimeDateTime(p.createdAt)}
                        </div>
                        {p.collaborationProposal && (
                          <p className="text-slate-300 mt-1">{p.collaborationProposal}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* DPDP Requests by this User */}
              {isSuperAdmin && selectedUserPrivacyReqs.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center gap-2 font-bold text-white">
                    <Scale className="w-4 h-4 text-amber-400" />
                    <span>DPDP Privacy &amp; Erasure Tickets ({selectedUserPrivacyReqs.length})</span>
                  </div>
                  <div className="space-y-1.5">
                    {selectedUserPrivacyReqs.map((req) => (
                      <div
                        key={req.id}
                        className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-white">
                            {PRIVACY_TYPE_LABELS[req.requestType]} · {req.id}
                          </div>
                          {req.details && (
                            <p className="text-[11px] text-slate-400 truncate">{req.details}</p>
                          )}
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border shrink-0 ${
                            PRIVACY_STATUS_STYLES[req.status]
                          }`}
                        >
                          {req.status.replace('_', ' ')}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Login / Logout History */}
              <div className="space-y-2">
                <div className="flex items-center gap-2 font-bold text-white">
                  <Clock className="w-4 h-4 text-emerald-400" />
                  <span>Session Login &amp; Logout History</span>
                </div>
                <div className="max-h-48 overflow-y-auto space-y-1.5">
                  {buildSessionTimeline(
                    selectedUser.loginHistory,
                    selectedUser.logoutHistory,
                    selectedUser.lastLoginAt,
                    selectedUser.lastLogoutAt
                  ).length === 0 ? (
                    <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-slate-400">
                      No session timestamps recorded yet.
                    </div>
                  ) : (
                    buildSessionTimeline(
                      selectedUser.loginHistory,
                      selectedUser.logoutHistory,
                      selectedUser.lastLoginAt,
                      selectedUser.lastLogoutAt
                    ).map((ev, idx) => (
                      <div
                        key={`${ev.type}-${ev.ts}-${idx}`}
                        className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 font-mono text-slate-300 flex items-center justify-between gap-2 tabular-nums"
                      >
                        <span className="inline-flex items-center gap-2">
                          <Clock
                            className={`w-3.5 h-3.5 ${
                              ev.type === 'login' ? 'text-emerald-400' : 'text-amber-400'
                            }`}
                          />
                          <span>{formatRealTimeDateTime(ev.ts)}</span>
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            ev.type === 'login'
                              ? 'bg-emerald-500/15 text-emerald-400'
                              : 'bg-amber-500/15 text-amber-400'
                          }`}
                        >
                          {ev.type === 'login' ? 'Log In' : 'Log Out'}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="px-6 py-3.5 bg-slate-950 border-t border-slate-800 flex items-center justify-between">
              <a
                href={`mailto:${encodeURIComponent(selectedUser.email)}`}
                className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold inline-flex items-center gap-1.5"
              >
                <Mail className="w-3.5 h-3.5 text-emerald-400" />
                <span>Email User</span>
              </a>
              <button
                type="button"
                onClick={() => setSelectedUser(null)}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/* ==================== 2. ADMIN USERS MANAGEMENT (SUPER ADMIN ONLY) ==================== */

interface AdminsViewProps {
  admins: AdminMember[];
  users: UserProfile[];
  currentUid: string;
  onSaveAdmin: (member: AdminMember, isNew: boolean) => Promise<void>;
  onRemoveAdmin: (member: AdminMember) => Promise<void>;
}

export const AdminMembersView: React.FC<AdminsViewProps> = ({
  admins,
  users,
  currentUid,
  onSaveAdmin,
  onRemoveAdmin,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [sessionTarget, setSessionTarget] = useState<AdminMember | null>(null);
  const [selectedUserUid, setSelectedUserUid] = useState('');
  const [uidInput, setUidInput] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [roleInput, setRoleInput] = useState<AdminRole>('sales_admin');
  const [saving, setSaving] = useState(false);
  const [sortOrder, setSortOrder] = useState<SortOrder>('newest');
  const nowMs = useRealTimeTick(30000);

  const sortedAdmins = useMemo(
    () => sortByDateOrder(admins, (a) => a.lastLoginAt || a.createdAt, sortOrder),
    [admins, sortOrder]
  );

  const onlineAdminsCount = useMemo(
    () => admins.filter((a) => a.active && a.isOnline).length,
    [admins]
  );

  const buildOfficerTimeline = (member: AdminMember) => {
    const events: Array<{ type: 'login' | 'logout'; ts: string }> = [];
    const logins =
      member.loginHistory && member.loginHistory.length > 0
        ? member.loginHistory
        : member.lastLoginAt
        ? [member.lastLoginAt]
        : [];
    const logouts =
      member.logoutHistory && member.logoutHistory.length > 0
        ? member.logoutHistory
        : member.lastLogoutAt
        ? [member.lastLogoutAt]
        : [];
    for (const ts of logins) events.push({ type: 'login', ts });
    for (const ts of logouts) events.push({ type: 'logout', ts });
    return sortByDateOrder(events, (ev) => ev.ts, sortOrder);
  };

  const handleSelectExistingUser = (uid: string) => {
    setSelectedUserUid(uid);
    const u = users.find((x) => x.uid === uid);
    if (u) {
      setUidInput(u.uid);
      setEmailInput(u.email);
      setNameInput(u.displayName);
    }
  };

  const handleCreateAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uidInput.trim() || !emailInput.trim()) return;
    setSaving(true);
    try {
      await onSaveAdmin(
        {
          uid: uidInput.trim(),
          email: emailInput.trim(),
          displayName: nameInput.trim() || emailInput.split('@')[0],
          role: roleInput,
          active: true,
          createdAt: new Date().toISOString(),
        },
        true
      );
      setModalOpen(false);
      setSelectedUserUid('');
      setUidInput('');
      setEmailInput('');
      setNameInput('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Shield className="w-4 h-4 text-emerald-400" />
            <span>Admin Officers &amp; Live Sessions (Super Admin Only)</span>
          </h3>
          <p className="text-slate-400">
            Real-time officer presence, login/logout timestamps, and role permissions backed by Firestore rules.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <SortOrderToggle
            value={sortOrder}
            onChange={setSortOrder}
            testIdPrefix="admins-sort"
          />
          <div className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 font-semibold flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>
              Online Officers: <strong className="text-emerald-400 font-mono">{onlineAdminsCount}</strong> / {admins.length}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="px-3.5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Admin Member</span>
          </button>
        </div>
      </div>

      <ResponsiveTableWrapper
        ariaLabel="Admin users table"
        className="rounded-xl bg-slate-900 border border-slate-800 overflow-hidden"
      >
        <table className="w-full min-w-[700px] text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-800 bg-slate-950/60 text-slate-400">
              <th className="py-3 px-4 font-semibold">Admin Officer</th>
              <th className="py-3 px-4 font-semibold">Assigned Role</th>
              <th className="py-3 px-4 font-semibold">Live Presence &amp; Status</th>
              <th className="py-3 px-4 font-semibold">Last Login / Last Logout</th>
              <th className="py-3 px-4 font-semibold text-right">Controls</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800">
            {sortedAdmins.map((m) => {
              const isSelf = m.uid === currentUid;
              const sessionEventsCount =
                (m.loginHistory?.length || (m.lastLoginAt ? 1 : 0)) +
                (m.logoutHistory?.length || (m.lastLogoutAt ? 1 : 0));
              return (
                <tr key={m.uid}>
                  <td className="py-3 px-4">
                    <div className="font-bold text-white">
                      {m.displayName} {isSelf ? '(You)' : ''}
                    </div>
                    <div className="text-slate-400">{m.email}</div>
                  </td>
                  <td className="py-3 px-4">
                    <select
                      disabled={isSelf}
                      value={m.role}
                      onChange={(e) =>
                        onSaveAdmin({ ...m, role: e.target.value as AdminRole }, false)
                      }
                      aria-label={`Role for ${m.email}`}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-emerald-400 font-semibold disabled:opacity-60"
                    >
                      <option value="super_admin">Super Admin</option>
                      <option value="sales_admin">Sales Admin</option>
                      <option value="content_admin">Content Admin</option>
                      <option value="hr_admin">HR Admin</option>
                    </select>
                  </td>
                  <td className="py-3 px-4 space-y-1">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`w-2 h-2 rounded-full ${
                          m.isOnline ? 'bg-emerald-400 animate-pulse' : 'bg-slate-600'
                        }`}
                      />
                      <span className={m.isOnline ? 'text-emerald-400 font-semibold' : 'text-slate-400 font-medium'}>
                        {m.isOnline ? 'Online' : 'Offline'}
                      </span>
                    </div>
                    <div className={m.active ? 'text-slate-300 text-[11px]' : 'text-rose-400 text-[11px] font-semibold'}>
                      Account: {m.active ? 'Active' : 'Disabled'}
                    </div>
                  </td>
                  <td className="py-3 px-4 font-mono text-[11px] text-slate-400 tabular-nums space-y-0.5">
                    <div>
                      <span className="text-emerald-400">In:</span>{' '}
                      {m.lastLoginAt ? formatRealTimeDateTime(m.lastLoginAt) : '—'}
                      {m.lastLoginAt && formatRelativeTime(m.lastLoginAt, nowMs) ? (
                        <span className="text-emerald-400/80 font-sans ml-1">
                          ({formatRelativeTime(m.lastLoginAt, nowMs)})
                        </span>
                      ) : null}
                    </div>
                    <div>
                      <span className="text-amber-400">Out:</span>{' '}
                      {m.lastLogoutAt ? formatRealTimeDateTime(m.lastLogoutAt) : 'Active / Never'}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSessionTarget(m)}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium cursor-pointer"
                      >
                        Sessions ({sessionEventsCount})
                      </button>
                      {!isSelf ? (
                        <>
                          <button
                            type="button"
                            onClick={() => onSaveAdmin({ ...m, active: !m.active }, false)}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold cursor-pointer"
                          >
                            {m.active ? 'Disable' : 'Enable'}
                          </button>
                          <button
                            type="button"
                            onClick={() => onRemoveAdmin(m)}
                            aria-label={`Remove admin ${m.email}`}
                            className="p-1.5 rounded-lg bg-rose-950/40 hover:bg-rose-900/60 text-rose-300 border border-rose-500/30 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      ) : (
                        <span className="text-slate-500">Protected</span>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </ResponsiveTableWrapper>

      {sessionTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
          <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto overscroll-contain rounded-2xl bg-slate-900 border border-slate-700 p-5 sm:p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-white">Officer Login &amp; Logout Sessions</h3>
                <p className="text-slate-400 truncate">
                  {sessionTarget.displayName} ({sessionTarget.email})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSessionTarget(null)}
                className="min-h-[36px] px-2.5 py-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0"
              >
                Close
              </button>
            </div>

            <div className="max-h-72 overflow-y-auto space-y-1.5">
              {buildOfficerTimeline(sessionTarget).length === 0 ? (
                <div className="p-4 text-center text-slate-400">
                  No login or logout activity recorded yet for this officer.
                </div>
              ) : (
                buildOfficerTimeline(sessionTarget).map((ev, idx) => (
                  <div
                    key={`${ev.type}-${ev.ts}-${idx}`}
                    className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 font-mono text-slate-300 flex items-center justify-between gap-2 tabular-nums"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Clock
                        className={`w-3.5 h-3.5 ${
                          ev.type === 'login' ? 'text-emerald-400' : 'text-amber-400'
                        }`}
                      />
                      <span>{formatRealTimeDateTime(ev.ts)}</span>
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                        ev.type === 'login'
                          ? 'bg-emerald-500/15 text-emerald-400'
                          : 'bg-amber-500/15 text-amber-400'
                      }`}
                    >
                      {ev.type === 'login' ? 'Log In' : 'Log Out'}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
          <form
            onSubmit={handleCreateAdmin}
            className="w-full max-w-md max-h-[90dvh] overflow-y-auto overscroll-contain rounded-2xl bg-slate-900 border border-slate-700 p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-white">Assign Admin Role</h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="min-h-[36px] px-2.5 py-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0"
              >
                Close
              </button>
            </div>

            {users.length > 0 ? (
              <div>
                <label className="block font-semibold text-slate-300 mb-1">
                  Select Signed-In User *
                </label>
                <select
                  required
                  value={selectedUserUid}
                  onChange={(e) => handleSelectExistingUser(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
                >
                  <option value="">— Choose a registered portal user —</option>
                  {users.map((u) => (
                    <option key={u.uid} value={u.uid}>
                      {u.displayName} ({u.email})
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 text-slate-400">
                Ask the officer to sign in once at the portal so they appear in the registered users list.
              </div>
            )}

            <div>
              <label className="block font-semibold text-slate-300 mb-1">Email *</label>
              <input
                type="email"
                required
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-300 mb-1">Display Name</label>
              <input
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-300 mb-1">Role *</label>
              <select
                value={roleInput}
                onChange={(e) => setRoleInput(e.target.value as AdminRole)}
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
              >
                <option value="sales_admin">Sales Admin (Leads, Demos, Partners, Read-only Users)</option>
                <option value="content_admin">Content Admin (Services, Portfolio, Visitors, Settings)</option>
                <option value="hr_admin">HR Admin (Employees, Attendance &amp; Leave Management)</option>
                <option value="super_admin">Super Admin (Full System Access)</option>
              </select>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-3 py-2 text-slate-400 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-lg bg-emerald-500 text-slate-950 font-bold cursor-pointer"
              >
                {saving ? 'Saving...' : 'Grant Admin Access'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

/* ==================== 5. REPORTS VIEW ==================== */

interface ReportsViewProps {
  leads: EnquirySubmission[];
  partners: PartnerSubmission[];
  users: UserProfile[];
  services: ServiceDetail[];
}

export const AdminReportsView: React.FC<ReportsViewProps> = ({
  leads,
  partners,
  users,
  services,
}) => {
  const metrics = computeDashboardMetrics(leads, partners, users);
  const byStatus = computeLeadsByStatus(leads);
  const byService = computeLeadsByService(leads, services);
  const trends = computeMonthlyTrends(leads, partners, 6);

  const exportFullLeadsCsv = () => {
    const csv = formatLeadsCsv(leads.filter((l) => !l.deletedAt));
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dhanexa_leads_report_${getLocalDateInputValue()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportSummaryCsv = () => {
    const lines = [
      'Section,Metric,Count,SharePercent',
      ...byStatus.map((s) =>
        [sanitizeCsvCell('Funnel Status'), sanitizeCsvCell(s.label), sanitizeCsvCell(s.count), sanitizeCsvCell(`${s.percentage}%`)].join(',')
      ),
      ...byService.map((s) =>
        [sanitizeCsvCell('Service Demand'), sanitizeCsvCell(s.label), sanitizeCsvCell(s.count), sanitizeCsvCell(`${s.percentage}%`)].join(',')
      ),
      ...trends.map((t) =>
        [
          sanitizeCsvCell(`Monthly Trend (${t.label})`),
          sanitizeCsvCell('Leads / Demos / Partners'),
          sanitizeCsvCell(`${t.leads} / ${t.demos} / ${t.partners}`),
          '',
        ].join(',')
      ),
    ].join('\n');
    const blob = new Blob(['\uFEFF' + lines], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dhanexa_analytics_summary_${getLocalDateInputValue()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 text-xs">
      <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-white">Pipeline Funnel &amp; Exportable Reports</h3>
          <p className="text-slate-400">
            Live conversion rate: <strong className="text-emerald-400 font-mono">{metrics.conversionRate}%</strong> ({metrics.totalLeads} total active leads)
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={exportFullLeadsCsv}
            className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-emerald-400" />
            <span>Export Leads CSV</span>
          </button>
          <button
            type="button"
            onClick={exportSummaryCsv}
            className="px-3.5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Summary Report CSV</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-5 rounded-xl bg-slate-900 border border-slate-800 space-y-3">
          <h4 className="font-bold text-white">Leads Funnel Conversion</h4>
          {byStatus.map((row) => (
            <div key={row.key} className="space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-slate-300">{row.label}</span>
                <span className="font-mono tabular-nums text-white">
                  {row.count} ({row.percentage}%)
                </span>
              </div>
              <div className="h-2 rounded-full bg-slate-950 overflow-hidden">
                <div className="h-full bg-emerald-500" style={{ width: `${row.percentage}%` }} />
              </div>
            </div>
          ))}
        </div>

        <div className="p-5 rounded-xl bg-slate-900 border border-slate-800 space-y-3">
          <h4 className="font-bold text-white">Leads by Service Vertical</h4>
          {byService.length === 0 ? (
            <p className="text-slate-400">No service data recorded.</p>
          ) : (
            byService.map((row) => (
              <div
                key={row.key}
                className="flex items-center justify-between py-1.5 border-b border-slate-800/60 last:border-0"
              >
                <span className="text-slate-200">{row.label}</span>
                <span className="font-mono tabular-nums text-emerald-400 font-bold">
                  {row.count} ({row.percentage}%)
                </span>
              </div>
            ))
          )}
        </div>
      </div>

      <ResponsiveTableWrapper
        ariaLabel="6-month breakdown table"
        className="rounded-xl bg-slate-900 border border-slate-800 overflow-hidden"
        header={
          <div className="px-4 py-3 border-b border-slate-800 font-bold text-white">
            6-Month Breakdown Table
          </div>
        }
      >
        <table className="w-full min-w-[480px] text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-800 bg-slate-950/60 text-slate-400">
              <th className="py-2.5 px-4 font-semibold">Month</th>
              <th className="py-2.5 px-4 font-semibold">Total Leads</th>
              <th className="py-2.5 px-4 font-semibold">Demo Requests</th>
              <th className="py-2.5 px-4 font-semibold">Partner Apps</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800 font-mono tabular-nums">
            {trends.map((t) => (
              <tr key={t.monthKey}>
                <td className="py-2.5 px-4 font-sans text-white font-semibold whitespace-nowrap">{t.label}</td>
                <td className="py-2.5 px-4 text-emerald-400">{t.leads}</td>
                <td className="py-2.5 px-4 text-indigo-400">{t.demos}</td>
                <td className="py-2.5 px-4 text-cyan-400">{t.partners}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </ResponsiveTableWrapper>
    </div>
  );
};

/* ==================== 4. ADMIN ACTIVITY LOG VIEW (SCROLLABLE AUDIT FEED) ==================== */

interface LogsViewProps {
  logs: ActivityLogEntry[];
  hasMore: boolean;
  onLoadMore: () => void;
}

const LOG_CATEGORY_OPTIONS: Array<{ id: 'all' | ActivityLogCategory; label: string }> = [
  { id: 'all', label: 'All Actions' },
  { id: 'leads', label: 'Lead & Partner Updates' },
  { id: 'email', label: 'Emails & Templates' },
  { id: 'config', label: 'Configuration' },
  { id: 'sessions', label: 'Sessions & Roles' },
  { id: 'content', label: 'Catalog & Media' },
];

export const AdminActivityLogsView: React.FC<LogsViewProps> = ({
  logs,
  hasMore,
  onLoadMore,
}) => {
  const [roleFilter, setRoleFilter] = useState<'all' | AdminRole>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | ActivityLogCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortOrder, setSortOrder] = useState<SortOrder>('newest');
  const nowMs = useRealTimeTick(30000);

  const categoryCounts = useMemo(() => {
    const counts: Record<'all' | ActivityLogCategory, number> = {
      all: logs.length,
      leads: 0,
      email: 0,
      config: 0,
      sessions: 0,
      content: 0,
    };
    for (const entry of logs) {
      const cat = classifyActivityLogCategory(entry);
      counts[cat] += 1;
    }
    return counts;
  }, [logs]);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = logs.filter((l) => {
      if (roleFilter !== 'all' && l.actorRole !== roleFilter) return false;
      if (categoryFilter !== 'all' && classifyActivityLogCategory(l) !== categoryFilter) {
        return false;
      }
      if (q) {
        const hay = `${l.action} ${l.actorEmail} ${l.targetCollection} ${l.targetLabel || ''} ${l.targetId || ''} ${l.details || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return sortByDateOrder(filtered, (l) => l.createdAt, sortOrder);
  }, [logs, roleFilter, categoryFilter, searchQuery, sortOrder]);

  return (
    <div className="space-y-4 text-xs" data-testid="admin-activity-log-module">
      {/* Header & Filter Controls */}
      <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
              <Activity className="w-4 h-4 text-emerald-400" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">Admin Activity Log</h3>
              <p className="text-slate-400">
                Real-time append-only audit feed recording lead status updates, email dispatches, template edits, and configuration changes.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search action, admin, target..."
                className="pl-8 pr-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as 'all' | AdminRole)}
              aria-label="Filter logs by admin role"
              className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-200"
            >
              <option value="all">All Roles</option>
              <option value="super_admin">Super Admin</option>
              <option value="sales_admin">Sales Admin</option>
              <option value="content_admin">Content Admin</option>
            </select>
            <SortOrderToggle
              value={sortOrder}
              onChange={setSortOrder}
              testIdPrefix="activity-log-sort"
            />
          </div>
        </div>

        {/* Category Filter Strip */}
        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-800/80">
          {LOG_CATEGORY_OPTIONS.map((opt) => {
            const active = categoryFilter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setCategoryFilter(opt.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                  active
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                    : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-white hover:border-slate-700'
                }`}
              >
                <span>{opt.label}</span>
                <span className="ml-1.5 font-mono text-[10px] opacity-80">
                  {categoryCounts[opt.id]}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable Activity List */}
      <div className="rounded-xl bg-slate-900 border border-slate-800 overflow-hidden">
        <div className="px-4 py-2.5 bg-slate-950/70 border-b border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
          <span>
            Showing <strong className="text-white font-mono">{filteredLogs.length}</strong> recorded admin{' '}
            {filteredLogs.length === 1 ? 'action' : 'actions'}
          </span>
          <span className="font-mono text-[10px] text-emerald-400">
            Immutable Firestore Audit Stream
          </span>
        </div>

        {filteredLogs.length === 0 ? (
          <div className="p-10 text-center text-slate-400">
            No matching admin activity log entries found.
          </div>
        ) : (
          <div
            data-testid="admin-activity-log-list"
            className="max-h-[560px] overflow-y-auto overflow-x-hidden divide-y divide-slate-800/80 p-2"
          >
            {filteredLogs.map((log) => {
              const style = getActivityLogActionStyle(log.action);
              return (
                <div
                  key={log.id}
                  className="enquiry-hover-zoom rounded-lg p-3.5 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                >
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-md border font-mono text-[10px] font-bold tracking-wide ${style.badgeClass}`}
                      >
                        {style.label}
                      </span>
                      <span className="text-white font-semibold truncate">
                        {log.targetLabel || log.targetCollection}
                      </span>
                      {log.targetId && !shouldHideRawTargetId(log.targetCollection, log.targetId) && (
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-950 border border-slate-800 text-slate-400">
                          {log.targetId}
                        </span>
                      )}
                    </div>

                    {log.details && (
                      <p className="text-slate-300 leading-relaxed text-xs">{log.details}</p>
                    )}

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400">
                      <span>
                        Actor: <strong className="text-slate-200">{log.actorEmail}</strong>
                      </span>
                      <span className="text-emerald-400 font-medium">
                        {formatAdminRoleLabel(log.actorRole)}
                      </span>
                      <span className="font-mono text-slate-500">
                        collection: {log.targetCollection}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono text-slate-400 whitespace-nowrap shrink-0 tabular-nums">
                    <Clock className="w-3.5 h-3.5 text-slate-500" />
                    <span>{formatRealTimeDateTime(log.createdAt)}</span>
                    {formatRelativeTime(log.createdAt, nowMs) && (
                      <span className="text-emerald-400/90 font-sans">
                        ({formatRelativeTime(log.createdAt, nowMs)})
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {hasMore && (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={onLoadMore}
            className="px-4 py-2 rounded-lg bg-slate-900 border border-slate-700 hover:bg-slate-800 text-xs font-semibold text-slate-200 cursor-pointer"
          >
            Load Older Activity Logs
          </button>
        </div>
      )}
    </div>
  );
};
