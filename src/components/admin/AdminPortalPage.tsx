import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  BarChart3,
  Bell,
  Briefcase,
  Calendar,
  CalendarCheck2,
  CalendarClock,
  CheckSquare,
  ClipboardList,
  Eye,
  FileSpreadsheet,
  HeartHandshake,
  Inbox,
  LayoutDashboard,
  Lock,
  LogIn,
  LogOut,
  Megaphone,
  Menu,
  Moon,
  RefreshCw,
  Shield,
  ShieldCheck,
  Sun,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import {
  collection,
  getDocs,
  orderBy,
  query,
} from 'firebase/firestore';
import { QueryDocumentSnapshot, DocumentData } from 'firebase/firestore';
import { useAuth } from '../../context/AuthContext.tsx';
import { db } from '../../lib/firebase.ts';
import {
  AdminActor,
  bootstrapFirstSuperAdmin,
  deletePortfolioRecord,
  deleteServiceRecord,
  deleteUserProfileRecord,
  fetchPaginatedDocs,
  hardDeleteLeadRecord,
  hardDeletePartnerRecord,
  purgeAllLeadsFromFirestore,
  purgeAllPartnersFromFirestore,
  removeAdminMember,
  seedInitialCatalog,
  setUserActiveStatus,
  subscribeAdminLeads,
  subscribeAdminLogs,
  subscribeAdminPartners,
  subscribeAdminPortfolio,
  subscribeAdminServices,
  subscribeAdminUsers,
  subscribeAdminsDirectory,
  swapServiceOrder,
  updateLeadRecord,
  updatePartnerRecord,
  uploadPortfolioImage,
  upsertAdminMember,
  upsertPortfolioRecord,
  upsertServiceRecord,
} from '../../lib/adminService.ts';
import {
  fetchVisitorStatsOnce,
  subscribeVisitorStats,
} from '../../lib/visitorService.ts';
import { getVisitorDateKey } from '../../utils/visitorLogic.ts';
import {
  ActivityLogEntry,
  AdminMember,
  AdminModuleId,
  AttendanceCorrectionRequest,
  AttendanceRecord,
  CaseStudy,
  CompanyHoliday,
  CompanyNotice,
  DailyWorkReport,
  DataPrivacyRequest,
  EmployeeDocumentRecord,
  EmployeeInviteRecord,
  EmployeeRecord,
  EnquirySubmission,
  HrNotificationRecord,
  LeaveApplication,
  LeaveQuotaGrant,
  PartnerSubmission,
  PayslipRecord,
  ProfileUpdateRequest,
  ResignationRequest,
  ServiceDetail,
  UserProfile,
  VisitorStatsSnapshot,
} from '../../types/index.ts';
import {
  deleteDataPrivacyRequest,
  subscribeAdminPrivacyRequests,
  updateDataPrivacyRequestStatus,
} from '../../lib/privacyService.ts';
import {
  countOpenPrivacyRequests,
  isSelfDeletedAccountRequest,
} from '../../utils/adminUserPrivacyLogic.ts';
import {
  canAccessAdminModule,
  canAccessHr,
  canEditCatalog,
  canManageCatalogDestructive,
  canPurgeCollections,
  formatAdminRoleLabel,
  getDefaultAdminModule,
} from '../../utils/adminLogic.ts';
import { toSafeMediaUrl } from '../../utils/securityUtils.ts';
import {
  ensureFounderProvisionedBySuperAdmin,
  subscribeAllAttendance,
  subscribeAllEmployees,
  subscribeAllLeaveQuotaGrants,
  subscribeAllLeaves,
  subscribeEmployeeInvites,
  toFriendlyHrError,
} from '../../lib/hrService.ts';
import { SERVICES_DATA } from '../../data/servicesData.ts';
import { CASE_STUDIES } from '../../data/portfolioData.ts';
import { AdminDashboardView } from './AdminDashboardView.tsx';
import { AdminDemosView, AdminLeadsView, AdminPartnersView } from './AdminCrmViews.tsx';
import { AdminPortfolioView, AdminServicesView } from './AdminCmsViews.tsx';
import { AdminVisitorsView } from './AdminVisitorsView.tsx';
import {
  AdminActivityLogsView,
  AdminMembersView,
  AdminReportsView,
  AdminUsersView,
} from './AdminSystemViews.tsx';
import {
  markHrNotificationRead,
  subscribeAdminHrNotifications,
  subscribeAllAttendanceCorrections,
  subscribeAllDailyReports,
  subscribeAllEmployeeDocuments,
  subscribeAllPayslips,
  subscribeAllProfileUpdateRequests,
  subscribeAllResignations,
  subscribeCompanyHolidays,
  subscribeCompanyNotices,
} from '../../lib/employeeExtrasService.ts';
import {
  AdminHrAttendanceView,
  AdminHrEmployeesView,
  AdminHrLeavesView,
  AdminHrOverviewView,
} from './AdminHrViews.tsx';
import {
  AdminHrApprovalsView,
  AdminHrNoticesHolidaysView,
  AdminHrPayrollDocsView,
} from './AdminHrExtensionsViews.tsx';
import { LiveRealTimeClock } from '../SortOrderToggle.tsx';

interface AdminPortalPageProps {
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onExitAdmin: () => void;
  onOpenEmployeePortal?: () => void;
  initialModule?: AdminModuleId;
}

interface NavItem {
  id: AdminModuleId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'leads', label: 'Leads & Enquiries', icon: Inbox },
  { id: 'demos', label: 'Demo Bookings', icon: Calendar },
  { id: 'partners', label: 'Partner Apps', icon: HeartHandshake },
  { id: 'services', label: 'Services Catalog', icon: Briefcase },
  { id: 'portfolio', label: 'Portfolio / Cases', icon: BarChart3 },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'visitors', label: 'Visitors', icon: Eye },
  { id: 'admins', label: 'Admin Users', icon: Shield },
  { id: 'reports', label: 'Reports', icon: FileSpreadsheet },
  { id: 'activity-logs', label: 'Admin Activity Log', icon: Activity },
];

const HR_NAV_ITEMS: NavItem[] = [
  { id: 'hr-overview', label: 'HR Overview', icon: ClipboardList },
  { id: 'hr-approvals', label: 'HR Approvals', icon: CheckSquare },
  { id: 'hr-employees', label: 'Employees', icon: UserCog },
  { id: 'hr-attendance', label: 'Attendance', icon: CalendarCheck2 },
  { id: 'hr-leaves', label: 'Leave Requests', icon: CalendarClock },
  { id: 'hr-payroll', label: 'Payslips & Docs', icon: FileSpreadsheet },
  { id: 'hr-notices', label: 'Notices & Holidays', icon: Megaphone },
];

export const AdminPortalPage: React.FC<AdminPortalPageProps> = ({
  theme,
  onToggleTheme,
  onExitAdmin,
  onOpenEmployeePortal,
  initialModule = 'dashboard',
}) => {
  const {
    user,
    adminMember,
    adminRole,
    employeeProfile,
    isAdmin,
    isEmployee,
    loading,
    bootstrapNeeded,
    accountDisabled,
    signInWithGoogle,
    signInWithEmail,
    logout,
    refreshAdminState,
  } = useAuth();

  const [activeModule, setActiveModule] = useState<AdminModuleId>(initialModule);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    setActiveModule(initialModule);
  }, [initialModule]);

  // Email login state for Auth gate
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [bootstrapping, setBootstrapping] = useState(false);

  // Admin datasets & cursor pagination state
  const [dataLoading, setDataLoading] = useState(false);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [listenerError, setListenerError] = useState<string | null>(null);

  const [leads, setLeads] = useState<EnquirySubmission[]>([]);
  const [leadsCursor, setLeadsCursor] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [leadsHasMore, setLeadsHasMore] = useState(false);

  const [partners, setPartners] = useState<PartnerSubmission[]>([]);
  const [partnersCursor, setPartnersCursor] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [partnersHasMore, setPartnersHasMore] = useState(false);

  const [users, setUsers] = useState<UserProfile[]>([]);
  const [usersCursor, setUsersCursor] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [usersHasMore, setUsersHasMore] = useState(false);

  const [logs, setLogs] = useState<ActivityLogEntry[]>([]);
  const [logsCursor, setLogsCursor] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [logsHasMore, setLogsHasMore] = useState(false);

  const [services, setServices] = useState<ServiceDetail[]>(SERVICES_DATA);
  const [portfolio, setPortfolio] = useState<CaseStudy[]>(CASE_STUDIES);
  const [visitorStats, setVisitorStats] = useState<VisitorStatsSnapshot>(() => ({
    todayDateKey: getVisitorDateKey(),
    todayVisitors: 0,
    totalVisitors: 0,
    daily: [],
  }));
  const [admins, setAdmins] = useState<AdminMember[]>([]);
  const [privacyRequests, setPrivacyRequests] = useState<DataPrivacyRequest[]>([]);
  const [usersInitialSection, setUsersInitialSection] = useState<'users' | 'privacy'>('users');

  // HR datasets (loaded strictly for super_admin and hr_admin)
  const [hrEmployees, setHrEmployees] = useState<EmployeeRecord[]>([]);
  const [hrInvites, setHrInvites] = useState<EmployeeInviteRecord[]>([]);
  const [hrAttendance, setHrAttendance] = useState<AttendanceRecord[]>([]);
  const [hrLeaves, setHrLeaves] = useState<LeaveApplication[]>([]);
  const [hrLeaveGrants, setHrLeaveGrants] = useState<LeaveQuotaGrant[]>([]);
  const [hrPayslips, setHrPayslips] = useState<PayslipRecord[]>([]);
  const [hrDocuments, setHrDocuments] = useState<EmployeeDocumentRecord[]>([]);
  const [hrCorrections, setHrCorrections] = useState<AttendanceCorrectionRequest[]>([]);
  const [hrHolidays, setHrHolidays] = useState<CompanyHoliday[]>([]);
  const [hrNotices, setHrNotices] = useState<CompanyNotice[]>([]);
  const [hrResignations, setHrResignations] = useState<ResignationRequest[]>([]);
  const [hrProfileRequests, setHrProfileRequests] = useState<ProfileUpdateRequest[]>([]);
  const [hrDailyReports, setHrDailyReports] = useState<DailyWorkReport[]>([]);
  const [hrNotifications, setHrNotifications] = useState<HrNotificationRecord[]>([]);
  const [hrNotifOpen, setHrNotifOpen] = useState(false);
  const [hrLoading, setHrLoading] = useState(false);
  const [hrError, setHrError] = useState<string | null>(null);
  const [hrReloadNonce, setHrReloadNonce] = useState(0);

  const actor: AdminActor | null =
    user && adminRole
      ? {
          uid: user.uid,
          email: user.email || adminMember?.email || '',
          role: adminRole,
        }
      : null;

  // Bootstrap authorization is enforced strictly server-side in Firestore Security Rules.
  const expectedBootstrapEmail = '';

  const notify = (msg: string) => {
    setStatusBanner(msg);
    setTimeout(() => setStatusBanner(null), 4500);
  };

  const loadInitialAdminData = useCallback(async () => {
    if (!adminRole) return;
    setDataLoading(true);
    try {
      const jobs: Promise<void>[] = [];

      if (canAccessAdminModule(adminRole, 'leads')) {
        jobs.push(
          fetchPaginatedDocs<EnquirySubmission>('leads', [orderBy('createdAt', 'desc')], 25).then(
            (res) => {
              setLeads(res.items);
              setLeadsCursor(res.lastDoc);
              setLeadsHasMore(res.hasMore);
            }
          )
        );
      }

      if (canAccessAdminModule(adminRole, 'partners')) {
        jobs.push(
          fetchPaginatedDocs<PartnerSubmission>('partners', [orderBy('createdAt', 'desc')], 25).then(
            (res) => {
              setPartners(res.items);
              setPartnersCursor(res.lastDoc);
              setPartnersHasMore(res.hasMore);
            }
          )
        );
      }

      if (canAccessAdminModule(adminRole, 'users')) {
        jobs.push(
          fetchPaginatedDocs<UserProfile>('users', [orderBy('createdAt', 'desc')], 25).then(
            (res) => {
              setUsers(res.items);
              setUsersCursor(res.lastDoc);
              setUsersHasMore(res.hasMore);
            }
          )
        );
      }

      if (canAccessAdminModule(adminRole, 'activity-logs')) {
        jobs.push(
          fetchPaginatedDocs<ActivityLogEntry>(
            'activity_logs',
            [orderBy('createdAt', 'desc')],
            25
          ).then((res) => {
            setLogs(res.items);
            setLogsCursor(res.lastDoc);
            setLogsHasMore(res.hasMore);
          })
        );
      }

      if (canAccessAdminModule(adminRole, 'visitors')) {
        jobs.push(fetchVisitorStatsOnce().then((stats) => setVisitorStats(stats)));
      }

      if (adminRole !== 'hr_admin') {
        jobs.push(
          getDocs(query(collection(db, 'services'), orderBy('order', 'asc'))).then((snap) => {
            if (!snap.empty) {
              setServices(snap.docs.map((d) => ({ ...(d.data() as ServiceDetail), id: d.id })));
            }
          })
        );

        jobs.push(
          getDocs(query(collection(db, 'portfolio'), orderBy('order', 'asc'))).then((snap) => {
            if (!snap.empty) {
              setPortfolio(snap.docs.map((d) => ({ ...(d.data() as CaseStudy), id: d.id })));
            }
          })
        );
      }

      if (adminRole === 'super_admin') {
        jobs.push(
          getDocs(collection(db, 'admins')).then((snap) => {
            setAdmins(snap.docs.map((d) => ({ ...(d.data() as AdminMember), uid: d.id })));
          })
        );
        jobs.push(
          fetchPaginatedDocs<DataPrivacyRequest>(
            'dataPrivacyRequests',
            [orderBy('createdAt', 'desc')],
            100
          ).then((res) => {
            setPrivacyRequests(res.items);
          })
        );
      }

      await Promise.allSettled(jobs);
    } finally {
      setDataLoading(false);
    }
  }, [adminRole]);

  useEffect(() => {
    if (!isAdmin || !adminRole) return;
    setListenerError(null);

    const onSubErr = (label: string) => (err: Error) => {
      setListenerError(`Real-time ${label} sync error: ${err.message}`);
    };

    const unsubs: Array<() => void> = [];

    if (canAccessAdminModule(adminRole, 'leads')) {
      unsubs.push(
        subscribeAdminLeads(
          (items, lastDoc, hasMore) => {
            setLeads(items);
            setLeadsCursor(lastDoc);
            setLeadsHasMore(hasMore);
          },
          100,
          onSubErr('leads')
        )
      );
    }

    if (canAccessAdminModule(adminRole, 'partners')) {
      unsubs.push(
        subscribeAdminPartners(
          (items, lastDoc, hasMore) => {
            setPartners(items);
            setPartnersCursor(lastDoc);
            setPartnersHasMore(hasMore);
          },
          100,
          onSubErr('partners')
        )
      );
    }

    if (canAccessAdminModule(adminRole, 'users')) {
      unsubs.push(
        subscribeAdminUsers(
          (items, lastDoc, hasMore) => {
            setUsers(items);
            setUsersCursor(lastDoc);
            setUsersHasMore(hasMore);
          },
          100,
          onSubErr('users')
        )
      );
    }

    if (canAccessAdminModule(adminRole, 'activity-logs')) {
      unsubs.push(
        subscribeAdminLogs(
          (items, lastDoc, hasMore) => {
            setLogs(items);
            setLogsCursor(lastDoc);
            setLogsHasMore(hasMore);
          },
          50,
          onSubErr('activity logs')
        )
      );
    }

    if (canAccessAdminModule(adminRole, 'visitors')) {
      unsubs.push(
        subscribeVisitorStats((stats) => setVisitorStats(stats), onSubErr('visitors'))
      );
    }

    if (adminRole !== 'hr_admin') {
      unsubs.push(subscribeAdminServices((items) => setServices(items)));
      unsubs.push(subscribeAdminPortfolio((items) => setPortfolio(items)));
    }

    if (adminRole === 'super_admin') {
      unsubs.push(
        subscribeAdminsDirectory((items) => setAdmins(items), onSubErr('admin directory'))
      );
      unsubs.push(
        subscribeAdminPrivacyRequests(
          (items) => setPrivacyRequests(items),
          100,
          onSubErr('privacy requests')
        )
      );
    } else {
      setPrivacyRequests([]);
    }

    if (canAccessHr(adminRole) && user) {
      const hrActor: AdminActor = {
        uid: user.uid,
        email: user.email || adminMember?.email || '',
        role: adminRole,
      };
      setHrLoading(true);
      setHrError(null);
      const onHrSubErr = (err: Error) => {
        setHrError(toFriendlyHrError(err, 'Could not load HR records. Please retry.'));
        setHrLoading(false);
      };
      unsubs.push(
        subscribeAllEmployees(
          hrActor,
          (items) => {
            setHrEmployees(items);
            setHrLoading(false);
          },
          onHrSubErr
        )
      );
      unsubs.push(subscribeEmployeeInvites(hrActor, (items) => setHrInvites(items), onHrSubErr));
      unsubs.push(subscribeAllAttendance(hrActor, (items) => setHrAttendance(items), onHrSubErr));
      unsubs.push(subscribeAllLeaves(hrActor, (items) => setHrLeaves(items), onHrSubErr));
      unsubs.push(
        subscribeAllLeaveQuotaGrants(hrActor, (items) => setHrLeaveGrants(items), onHrSubErr)
      );
      unsubs.push(subscribeAllPayslips(hrActor, (items) => setHrPayslips(items), onHrSubErr));
      unsubs.push(
        subscribeAllEmployeeDocuments(hrActor, (items) => setHrDocuments(items), onHrSubErr)
      );
      unsubs.push(
        subscribeAllAttendanceCorrections(hrActor, (items) => setHrCorrections(items), onHrSubErr)
      );
      unsubs.push(subscribeCompanyHolidays((items) => setHrHolidays(items), onHrSubErr));
      unsubs.push(subscribeCompanyNotices((items) => setHrNotices(items), onHrSubErr));
      unsubs.push(subscribeAllResignations(hrActor, (items) => setHrResignations(items), onHrSubErr));
      unsubs.push(
        subscribeAllProfileUpdateRequests(
          hrActor,
          (items) => setHrProfileRequests(items),
          onHrSubErr
        )
      );
      unsubs.push(
        subscribeAllDailyReports(hrActor, (items) => setHrDailyReports(items), onHrSubErr)
      );
      unsubs.push(
        subscribeAdminHrNotifications(hrActor, (items) => setHrNotifications(items), onHrSubErr)
      );
    } else {
      setHrEmployees([]);
      setHrInvites([]);
      setHrAttendance([]);
      setHrLeaves([]);
      setHrLeaveGrants([]);
      setHrPayslips([]);
      setHrDocuments([]);
      setHrCorrections([]);
      setHrHolidays([]);
      setHrNotices([]);
      setHrResignations([]);
      setHrProfileRequests([]);
      setHrDailyReports([]);
      setHrNotifications([]);
    }

    return () => {
      unsubs.forEach((unsub) => unsub());
    };
  }, [isAdmin, adminRole, user?.uid, hrReloadNonce]);

  // Idempotent Super Admin sync: ensure Founder & CEO Subhashish Dash (0008) is stored in Firestore HR & Admins
  const founderSyncRef = React.useRef(false);
  useEffect(() => {
    if (
      founderSyncRef.current ||
      adminRole !== 'super_admin' ||
      !user ||
      hrLoading
    ) {
      return;
    }
    founderSyncRef.current = true;
    const superActor: AdminActor = {
      uid: user.uid,
      email: user.email || adminMember?.email || '',
      role: 'super_admin',
    };
    ensureFounderProvisionedBySuperAdmin(superActor, hrEmployees, hrInvites)
      .then((res) => {
        if (res.status === 'created_employee') {
          notify('Subhashish Dash (0008 · CEO & Founder) synced to HR Employees & Super Admin.');
        } else if (res.status === 'created_invite') {
          notify(
            'Subhashish Dash (0008 · CEO & Founder) added to HR — activates automatically as Employee & Super Admin on first sign-in.'
          );
        }
      })
      .catch((err) => {
        console.warn('[AdminPortal] Founder HR auto-sync warning:', err);
      });
  }, [adminRole, adminMember?.email, hrEmployees, hrInvites, hrLoading, user]);

  // Ensure activeModule stays allowed for the current role (lands hr_admin on hr-overview)
  useEffect(() => {
    if (adminRole && !canAccessAdminModule(adminRole, activeModule)) {
      setActiveModule(getDefaultAdminModule(adminRole));
    }
  }, [adminRole, activeModule]);

  const openPrivacyRequests = useMemo(
    () => privacyRequests.filter((r) => r.status === 'open' || r.status === 'in_progress'),
    [privacyRequests]
  );
  const openPrivacyCount = useMemo(
    () => countOpenPrivacyRequests(privacyRequests),
    [privacyRequests]
  );
  const activeUserUidSet = useMemo(
    () => new Set(users.filter((u) => !u.deletedAt).map((u) => u.uid)),
    [users]
  );
  const unreadHrCount = useMemo(
    () => hrNotifications.filter((n) => !n.read).length,
    [hrNotifications]
  );
  const totalAlertCount =
    unreadHrCount + (adminRole === 'super_admin' ? openPrivacyCount : 0);

  const handleBootstrap = async () => {
    if (!user) return;
    if (
      expectedBootstrapEmail &&
      (user.email || '').toLowerCase() !== expectedBootstrapEmail
    ) {
      setAuthError(
        `Bootstrap restricted to ${expectedBootstrapEmail}. Signed in as ${user.email}.`
      );
      return;
    }

    setBootstrapping(true);
    setAuthError(null);
    try {
      await bootstrapFirstSuperAdmin(user);
      const token = await user.getIdToken();
      await fetch('/api/admin/session', {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }).catch(() => {});
      await refreshAdminState();
      notify('Super Admin initialized successfully. You can now seed services and manage roles.');
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : 'Failed to initialize Super Admin.');
    } finally {
      setBootstrapping(false);
    }
  };

  const handleEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signInWithEmail(emailInput, passwordInput);
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  /* ---------- Cursor Load-More Handlers ---------- */
  const loadMoreLeads = async () => {
    if (!leadsCursor) return;
    const res = await fetchPaginatedDocs<EnquirySubmission>(
      'leads',
      [orderBy('createdAt', 'desc')],
      25,
      leadsCursor
    );
    setLeads((prev) => [...prev, ...res.items]);
    setLeadsCursor(res.lastDoc);
    setLeadsHasMore(res.hasMore);
  };

  const loadMorePartners = async () => {
    if (!partnersCursor) return;
    const res = await fetchPaginatedDocs<PartnerSubmission>(
      'partners',
      [orderBy('createdAt', 'desc')],
      25,
      partnersCursor
    );
    setPartners((prev) => [...prev, ...res.items]);
    setPartnersCursor(res.lastDoc);
    setPartnersHasMore(res.hasMore);
  };

  const loadMoreUsers = async () => {
    if (!usersCursor) return;
    const res = await fetchPaginatedDocs<UserProfile>(
      'users',
      [orderBy('createdAt', 'desc')],
      25,
      usersCursor
    );
    setUsers((prev) => [...prev, ...res.items]);
    setUsersCursor(res.lastDoc);
    setUsersHasMore(res.hasMore);
  };

  const loadMoreLogs = async () => {
    if (!logsCursor) return;
    const res = await fetchPaginatedDocs<ActivityLogEntry>(
      'activity_logs',
      [orderBy('createdAt', 'desc')],
      25,
      logsCursor
    );
    setLogs((prev) => [...prev, ...res.items]);
    setLogsCursor(res.lastDoc);
    setLogsHasMore(res.hasMore);
  };

  /* ---------- Unauthenticated / Unauthorized Views ---------- */
  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-200 flex items-center justify-center p-6">
        <div className="flex items-center gap-2 text-sm">
          <RefreshCw className="w-4 h-4 animate-spin text-emerald-400" />
          <span>Verifying Firebase session &amp; admin permissions...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div
        className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4"
        data-testid="admin-auth-gate"
      >
        <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-800 p-5 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5 text-emerald-400" />
              </div>
              <div className="min-w-0">
                <h1 className="text-sm sm:text-base font-bold text-white truncate">Dhanexa Admin Portal</h1>
                <p className="text-xs text-slate-400 truncate">Role-Based Access Control</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onExitAdmin}
              className="min-h-[36px] px-2 -mr-1 rounded-lg text-xs text-slate-400 hover:text-white flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
              <span>Public Site</span>
            </button>
          </div>

          {accountDisabled && (
            <div className="p-3 rounded-lg bg-rose-950/50 border border-rose-500/40 text-xs text-rose-200">
              Your account has been deactivated by an administrator.
            </div>
          )}

          {authError && (
            <div className="p-3 rounded-lg bg-rose-950/50 border border-rose-500/40 text-xs text-rose-200">
              {authError}
            </div>
          )}

          <button
            type="button"
            onClick={() => signInWithGoogle().catch((e) => setAuthError(e.message))}
            className="w-full min-h-[42px] py-2.5 px-4 rounded-xl bg-white hover:bg-slate-100 text-slate-950 font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
          >
            <LogIn className="w-4 h-4" />
            <span>Sign in with Google</span>
          </button>

          <form onSubmit={handleEmailSignIn} className="space-y-3 pt-3 border-t border-slate-800 text-xs">
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Admin Email</label>
              <input
                type="email"
                required
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder="admin@dhanexatechnologies.site"
                className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
              />
            </div>
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Password</label>
              <input
                type="password"
                required
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white"
              />
            </div>
            <button
              type="submit"
              disabled={authBusy}
              className="w-full min-h-[42px] py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold cursor-pointer"
            >
              {authBusy ? 'Signing in...' : 'Sign in with Email'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div
        className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4"
        data-testid="admin-access-gate"
      >
        <div className="w-full max-w-lg rounded-2xl bg-slate-900 border border-slate-800 p-6 sm:p-8 space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center">
              <Lock className="w-5 h-5 text-amber-400" />
            </div>
            <div>
              <h1 className="text-base font-bold text-white">
                {bootstrapNeeded ? 'First-Time Super Admin Bootstrap' : 'Admin Access Required'}
              </h1>
              <p className="text-xs text-slate-400">Signed in as {user.email}</p>
            </div>
          </div>

          {bootstrapNeeded ? (
            <div className="space-y-4 text-xs text-slate-300">
              <p className="leading-relaxed">
                No Super Admin has been initialized for this Firebase project yet. Initializing this one-time bootstrap promotes your signed-in account (<strong className="text-white">{user.email}</strong>) to <strong className="text-emerald-400">super_admin</strong> and permanently locks bootstrap setup in Firestore.
              </p>
              {expectedBootstrapEmail && (
                <p className="text-slate-400">
                  Configured bootstrap email: <span className="font-mono text-white">{expectedBootstrapEmail}</span>
                </p>
              )}
              {authError && (
                <div className="p-3 rounded-lg bg-rose-950/50 border border-rose-500/40 text-rose-200">
                  {authError}
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={bootstrapping}
                  onClick={handleBootstrap}
                  className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold cursor-pointer"
                >
                  {bootstrapping ? 'Initializing Super Admin...' : 'Initialize First Super Admin'}
                </button>
                <button
                  type="button"
                  onClick={onExitAdmin}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 text-slate-200 cursor-pointer"
                >
                  Return to Public Site
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4 text-xs text-slate-300">
              <p className="leading-relaxed">
                Your Firebase account does not have an active admin role in the <code className="text-emerald-400">admins</code> collection. Ask your Super Admin to assign your role (<span className="font-medium text-white">{user.email || 'signed-in account'}</span>).
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={onExitAdmin}
                  className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-bold cursor-pointer"
                >
                  Back to Public Site
                </button>
                <button
                  type="button"
                  onClick={() => logout()}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-200 cursor-pointer"
                >
                  Sign Out
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  /* ---------- Authenticated Admin Workspace ---------- */
  const visibleNavItems = NAV_ITEMS.filter((item) => canAccessAdminModule(adminRole, item.id));
  const visibleHrNavItems = HR_NAV_ITEMS.filter((item) => canAccessAdminModule(adminRole, item.id));
  const currentTitle =
    [...visibleNavItems, ...visibleHrNavItems].find((i) => i.id === activeModule)?.label ||
    (adminRole === 'hr_admin' ? 'HR Overview' : 'Dashboard');

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip bg-slate-950 text-slate-100 flex" data-testid="admin-portal-shell">
      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/80 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Left Sidebar (256px) */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-[100dvh] w-64 shrink-0 bg-slate-900 border-r border-slate-800 flex flex-col transition-transform duration-200 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="h-16 px-4 border-b border-slate-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4.5 h-4.5 text-emerald-400" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-white leading-snug truncate">Dhanexa Admin</div>
              <div className="text-[11px] text-emerald-400 font-semibold leading-snug truncate">
                {formatAdminRoleLabel(adminRole, employeeProfile?.employeeId)}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white lg:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50 cursor-pointer"
            aria-label="Close Sidebar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const active = activeModule === item.id;
            const showPrivacyBadge =
              item.id === 'users' && adminRole === 'super_admin' && openPrivacyCount > 0;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'users') {
                    setUsersInitialSection('users');
                  }
                  setActiveModule(item.id);
                  setSidebarOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 min-h-[42px] rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-semibold'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white border border-transparent'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
                {showPrivacyBadge && (
                  <span
                    data-testid="admin-sidebar-privacy-badge"
                    className="ml-auto min-w-[18px] h-[18px] px-1.5 rounded-full bg-rose-500 text-white text-[10px] font-extrabold inline-flex items-center justify-center tabular-nums"
                    title={`${openPrivacyCount} open DPDP privacy / erasure request(s)`}
                  >
                    {openPrivacyCount}
                  </span>
                )}
              </button>
            );
          })}

          {visibleHrNavItems.length > 0 && (
            <div className={visibleNavItems.length > 0 ? 'pt-3 mt-3 border-t border-slate-800 space-y-1' : 'space-y-1'}>
              <div className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                HR
              </div>
              {visibleHrNavItems.map((item) => {
                const Icon = item.icon;
                const active = activeModule === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveModule(item.id);
                      setSidebarOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 min-h-[42px] rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-blue-500/15 text-blue-300 border border-blue-500/35 font-semibold'
                        : 'text-slate-300 hover:bg-slate-800 hover:text-white border border-transparent'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </nav>

        <div className="p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-slate-800 space-y-2 text-xs">
          {isEmployee && onOpenEmployeePortal && (
            <button
              type="button"
              onClick={onOpenEmployeePortal}
              data-testid="admin-sidebar-employee-portal-btn"
              className="w-full flex items-center gap-2 px-3 py-2.5 min-h-[40px] rounded-lg bg-blue-500/15 hover:bg-blue-500/25 text-blue-300 border border-blue-500/35 font-semibold cursor-pointer"
            >
              <Briefcase className="w-3.5 h-3.5 text-blue-400" />
              <span>Employee Portal</span>
            </button>
          )}
          <button
            type="button"
            onClick={onExitAdmin}
            className="w-full flex items-center gap-2 px-3 py-2.5 min-h-[40px] rounded-lg bg-slate-950 hover:bg-slate-800 text-slate-200 border border-slate-800 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-emerald-400" />
            <span>Back to Public Site</span>
          </button>
          <button
            type="button"
            onClick={() => logout()}
            className="w-full flex items-center gap-2 px-3 py-2.5 min-h-[40px] rounded-lg text-rose-300 hover:bg-rose-950/40 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="admin-topbar-header sticky top-0 z-30 h-16 px-4 sm:px-6 bg-slate-950/90 backdrop-blur-md border-b border-slate-800 flex items-center justify-between gap-4 shrink-0">
          {/* Left Zone: Mobile Menu + Contextual Breadcrumb Title */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl border border-slate-800 hover:border-emerald-500/50 bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-emerald-400 transition-colors cursor-pointer lg:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50 shrink-0"
              aria-label="Open Admin Menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                aria-hidden="true"
                className="w-1 h-7 rounded-full bg-gradient-to-b from-emerald-400 via-cyan-400 to-indigo-500 shrink-0"
              />
              <div className="min-w-0">
                <div className="hidden sm:flex items-center gap-1.5 text-[11px] text-slate-400 font-medium leading-snug">
                  <span>Admin Console</span>
                  <span aria-hidden="true" className="text-slate-600">/</span>
                  <span className="text-emerald-400 font-semibold">
                    {formatAdminRoleLabel(adminRole, employeeProfile?.employeeId)}
                  </span>
                </div>
                <h1 className="text-sm sm:text-base font-extrabold tracking-tight text-white leading-normal pb-0.5 truncate">
                  {currentTitle}
                </h1>
              </div>
            </div>
          </div>

          {/* Right Zone: Unified Executive Utility Dock + Admin Identity */}
          <div className="flex items-center gap-3 shrink-0">
            <div
              data-testid="admin-header-utility-dock"
              className="admin-topbar-dock relative inline-flex items-center p-1 rounded-xl border border-slate-700/80 bg-slate-900/95"
            >
              <span
                aria-hidden="true"
                className="admin-dock-accent-line pointer-events-none absolute inset-x-4 top-0 h-[1.5px] rounded-full bg-gradient-to-r from-transparent via-emerald-400/80 to-transparent"
              />

              <LiveRealTimeClock variant="dock" className="hidden md:inline-flex" />

              <span
                aria-hidden="true"
                className="admin-dock-divider hidden md:block w-px h-5 mx-1 shrink-0"
              />

              <button
                type="button"
                onClick={loadInitialAdminData}
                disabled={dataLoading}
                title="Refresh live Firestore records"
                className="admin-dock-btn group h-8 px-3 rounded-lg text-xs font-semibold text-slate-200 hover:text-white inline-flex items-center gap-1.5 transition-all duration-150 cursor-pointer disabled:opacity-50 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 text-emerald-400 transition-transform duration-300 ${
                    dataLoading ? 'animate-spin' : 'group-hover:rotate-90'
                  }`}
                />
                <span className="hidden sm:inline">Refresh</span>
              </button>

              {canAccessHr(adminRole) && (
                <>
                  <span
                    aria-hidden="true"
                    className="admin-dock-divider w-px h-5 mx-1 shrink-0"
                  />
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setHrNotifOpen((prev) => !prev)}
                      title={
                        adminRole === 'super_admin'
                          ? 'Admin Notifications (DPDP Privacy, Erasure & HR)'
                          : 'HR Notifications'
                      }
                      aria-label={
                        adminRole === 'super_admin'
                          ? 'Admin Notifications'
                          : 'HR Notifications'
                      }
                      data-testid="admin-hr-notif-btn"
                      className="admin-dock-btn relative h-8 w-8 rounded-lg text-slate-200 hover:text-white inline-flex items-center justify-center transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50"
                    >
                      <Bell className="w-4 h-4 text-blue-400" />
                      {totalAlertCount > 0 && (
                        <span
                          data-testid="admin-notif-badge-count"
                          className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[10px] font-extrabold flex items-center justify-center tabular-nums"
                        >
                          {totalAlertCount}
                        </span>
                      )}
                    </button>

                    {hrNotifOpen && (
                      <div
                        data-testid="admin-notif-dropdown"
                        className="fixed inset-x-3 top-[4.25rem] sm:absolute sm:inset-x-auto sm:top-auto sm:right-0 sm:mt-2 sm:w-96 rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl z-50 overflow-hidden"
                      >
                        <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-white">
                            {adminRole === 'super_admin'
                              ? 'Admin Notifications'
                              : 'HR Notifications'}
                          </span>
                          <div className="flex items-center gap-2">
                            {hrNotifications.some((n) => !n.read) && (
                              <button
                                type="button"
                                onClick={async () => {
                                  const unread = hrNotifications.filter((n) => !n.read);
                                  await Promise.all(unread.map((n) => markHrNotificationRead(n.id)));
                                }}
                                className="text-[11px] font-semibold text-blue-400 hover:text-blue-300 cursor-pointer"
                              >
                                Mark HR read
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setHrNotifOpen(false)}
                              className="min-w-[36px] min-h-[36px] -mr-1.5 flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                              aria-label="Close notifications"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        <div className="max-h-[70dvh] sm:max-h-96 overflow-y-auto overscroll-contain divide-y divide-slate-800">
                          {adminRole === 'super_admin' && openPrivacyRequests.length > 0 && (
                            <div className="bg-amber-950/15">
                              <div className="px-4 py-2 flex items-center justify-between gap-2 border-b border-slate-800/80">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                                  DPDP Privacy &amp; Erasure ({openPrivacyRequests.length})
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setUsersInitialSection('privacy');
                                    setActiveModule('users');
                                    setHrNotifOpen(false);
                                  }}
                                  className="text-[11px] font-semibold text-emerald-400 hover:text-emerald-300 cursor-pointer"
                                >
                                  Open Queue
                                </button>
                              </div>
                              <div className="divide-y divide-slate-800/70">
                                {openPrivacyRequests.slice(0, 6).map((req) => {
                                  const selfDeleted = isSelfDeletedAccountRequest(
                                    req,
                                    activeUserUidSet
                                  );
                                  return (
                                    <button
                                      key={req.id}
                                      type="button"
                                      onClick={() => {
                                        setUsersInitialSection('privacy');
                                        setActiveModule('users');
                                        setHrNotifOpen(false);
                                      }}
                                      className="w-full text-left px-4 py-2.5 hover:bg-slate-800/80 transition-colors cursor-pointer space-y-0.5"
                                    >
                                      <div className="flex items-center justify-between gap-2">
                                        <span className="text-xs font-bold text-white truncate">
                                          {selfDeleted
                                            ? 'Account Self-Deleted (Erasure)'
                                            : `DPDP ${req.requestType.replace(/_/g, ' ')}`}
                                        </span>
                                        <span
                                          className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase shrink-0 ${
                                            selfDeleted
                                              ? 'bg-rose-500/20 text-rose-300'
                                              : 'bg-amber-500/20 text-amber-300'
                                          }`}
                                        >
                                          {req.status === 'in_progress' ? 'In Review' : 'Open'}
                                        </span>
                                      </div>
                                      <p className="text-[11px] text-slate-300 truncate">
                                        {req.userEmail}
                                      </p>
                                      <p className="text-[10px] font-mono text-slate-400 truncate">
                                        Ref: {req.id}
                                      </p>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {adminRole === 'super_admin' && openPrivacyRequests.length > 0 && (
                            <div className="px-4 py-1.5 bg-slate-950/60 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              HR Notifications
                            </div>
                          )}

                          {hrNotifications.length === 0 ? (
                            <p className="px-4 py-5 text-center text-xs text-slate-400">
                              {adminRole === 'super_admin' && openPrivacyRequests.length > 0
                                ? 'No HR notifications.'
                                : 'No notifications yet.'}
                            </p>
                          ) : (
                            hrNotifications.slice(0, 10).map((notif) => (
                              <button
                                key={notif.id}
                                type="button"
                                onClick={() => {
                                  if (!notif.read) {
                                    markHrNotificationRead(notif.id).catch(() => {});
                                  }
                                  setActiveModule('hr-approvals');
                                  setHrNotifOpen(false);
                                }}
                                className={`w-full text-left px-4 py-3 hover:bg-slate-800/80 transition-colors cursor-pointer space-y-0.5 ${
                                  notif.read ? 'opacity-70' : 'bg-blue-500/5'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-bold text-white truncate">
                                    {notif.title}
                                  </span>
                                  {!notif.read && (
                                    <span className="w-2 h-2 rounded-full bg-blue-400 shrink-0" />
                                  )}
                                </div>
                                <p className="text-[11px] text-slate-300 leading-snug line-clamp-2">
                                  {notif.message}
                                </p>
                              </button>
                            ))
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </>
              )}

              <span
                aria-hidden="true"
                className="admin-dock-divider w-px h-5 mx-1 shrink-0"
              />

              <button
                type="button"
                onClick={onToggleTheme}
                title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                className="admin-dock-btn admin-dock-theme-btn h-8 w-8 rounded-lg text-slate-200 hover:text-white inline-flex items-center justify-center transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50"
                aria-label="Toggle Theme"
              >
                {theme === 'dark' ? (
                  <Sun className="w-4 h-4 text-amber-400" />
                ) : (
                  <Moon className="w-4 h-4 text-indigo-400" />
                )}
              </button>
            </div>

            {/* Admin Account Identity */}
            <div className="hidden sm:flex items-center gap-2.5 pl-3 border-l border-slate-800">
              <div className="text-right min-w-0 max-w-[190px]">
                <div className="text-xs font-bold text-white leading-snug truncate">
                  {adminMember?.displayName || employeeProfile?.fullName || user.displayName || 'Admin'}
                </div>
                <div className="text-[11px] text-slate-400 leading-snug truncate">
                  {user.email}
                </div>
              </div>
              {toSafeMediaUrl(user.photoURL) ? (
                <img
                  src={toSafeMediaUrl(user.photoURL)!}
                  alt={adminMember?.displayName || employeeProfile?.fullName || user.displayName || 'Admin'}
                  referrerPolicy="no-referrer"
                  className="w-9 h-9 rounded-xl object-cover border border-emerald-500/35 shrink-0 shadow-xs"
                />
              ) : (
                <div
                  aria-hidden="true"
                  className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center text-xs font-extrabold text-emerald-400 shrink-0"
                >
                  {(adminMember?.displayName || employeeProfile?.fullName || user.displayName || user.email || 'DA')
                    .split(/\s+/)
                    .filter(Boolean)
                    .slice(0, 2)
                    .map((w) => w[0]?.toUpperCase() || '')
                    .join('') || 'DA'}
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Feedback Banner */}
        {statusBanner && (
          <div className="mx-4 sm:mx-6 mt-4 p-3 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-xs text-emerald-200">
            {statusBanner}
          </div>
        )}

        {/* Real-Time Listener Diagnostic Banner */}
        {listenerError && (
          <div
            data-testid="admin-listener-error"
            className="mx-4 sm:mx-6 mt-4 p-3 rounded-xl bg-rose-950/60 border border-rose-500/40 text-xs text-rose-200 flex items-center justify-between gap-2"
          >
            <span>{listenerError}</span>
            <button
              type="button"
              onClick={() => setListenerError(null)}
              className="text-rose-300 hover:text-white font-semibold shrink-0 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Active Module Content */}
        <main className="flex-1 min-w-0 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          {activeModule === 'dashboard' && (
            <AdminDashboardView
              leads={leads}
              partners={partners}
              users={users}
              privacyRequests={privacyRequests}
              visitorStats={visitorStats}
              services={services}
              logs={logs}
              onNavigateModule={(m) => {
                if (canAccessAdminModule(adminRole, m)) {
                  if (m === 'users') {
                    setUsersInitialSection('users');
                  }
                  setActiveModule(m);
                }
              }}
            />
          )}

          {activeModule === 'leads' && actor && (
            <AdminLeadsView
              leads={leads}
              services={services}
              admins={admins}
              hasMore={leadsHasMore}
              onLoadMore={loadMoreLeads}
              onUpdateLead={async (lead, patch) => {
                await updateLeadRecord(actor, lead, patch);
                setLeads((prev) =>
                  prev.map((l) => (l.id === lead.id ? { ...l, ...patch } : l))
                );
                notify(`Lead ${lead.id} updated.`);
              }}
              onDeleteLead={
                canPurgeCollections(actor.role)
                  ? async (lead) => {
                      await hardDeleteLeadRecord(actor, lead);
                      setLeads((prev) => prev.filter((l) => l.id !== lead.id));
                      notify(`Lead ${lead.id} permanently deleted from Firebase.`);
                    }
                  : undefined
              }
              onPurgeAllLeads={
                canPurgeCollections(actor.role)
                  ? async () => {
                      const count = await purgeAllLeadsFromFirestore(actor);
                      setLeads([]);
                      setLeadsCursor(null);
                      setLeadsHasMore(false);
                      notify(
                        count > 0
                          ? `Permanently cleared all ${count} lead(s) from Firebase. Ready for fresh enquiries!`
                          : 'Firebase leads collection is already empty.'
                      );
                      return count;
                    }
                  : undefined
              }
            />
          )}

          {activeModule === 'demos' && actor && (
            <AdminDemosView
              leads={leads}
              onUpdateLead={async (lead, patch) => {
                await updateLeadRecord(actor, lead, patch);
                setLeads((prev) =>
                  prev.map((l) => (l.id === lead.id ? { ...l, ...patch } : l))
                );
                notify(
                  patch.status === 'closed'
                    ? `Demo booking ${lead.id} marked as Closed and removed from active Demo Bookings.`
                    : `Demo request ${lead.id} updated.`
                );
              }}
            />
          )}

          {activeModule === 'partners' && actor && (
            <AdminPartnersView
              partners={partners}
              hasMore={partnersHasMore}
              onLoadMore={loadMorePartners}
              onUpdatePartner={async (partner, patch) => {
                await updatePartnerRecord(actor, partner, patch);
                setPartners((prev) =>
                  prev.map((p) => (p.id === partner.id ? { ...p, ...patch } : p))
                );
                notify(`Partner application ${partner.id} updated.`);
              }}
              onDeletePartner={
                canPurgeCollections(actor.role)
                  ? async (partner) => {
                      await hardDeletePartnerRecord(actor, partner);
                      setPartners((prev) => prev.filter((p) => p.id !== partner.id));
                      notify(`Partner application ${partner.id} permanently deleted from Firebase.`);
                    }
                  : undefined
              }
              onPurgeAllPartners={
                canPurgeCollections(actor.role)
                  ? async () => {
                      const count = await purgeAllPartnersFromFirestore(actor);
                      setPartners([]);
                      setPartnersCursor(null);
                      setPartnersHasMore(false);
                      notify(
                        count > 0
                          ? `Permanently cleared all ${count} partner application(s) from Firebase.`
                          : 'Firebase partners collection is already empty.'
                      );
                      return count;
                    }
                  : undefined
              }
            />
          )}

          {activeModule === 'services' && actor && (
            <AdminServicesView
              services={services}
              onSeedCatalog={
                canManageCatalogDestructive(actor.role)
                  ? async () => {
                      const res = await seedInitialCatalog(actor);
                      await loadInitialAdminData();
                      notify(
                        `Seeded ${res.servicesSeeded} services and ${res.portfolioSeeded} case studies.`
                      );
                    }
                  : undefined
              }
              onSaveService={
                canEditCatalog(actor.role)
                  ? async (svc, isNew) => {
                      await upsertServiceRecord(actor, svc, isNew);
                      setServices((prev) => {
                        const exists = prev.some((s) => s.id === svc.id);
                        return exists ? prev.map((s) => (s.id === svc.id ? svc : s)) : [...prev, svc];
                      });
                      notify(`Service "${svc.title}" saved.`);
                    }
                  : undefined
              }
              onSwapOrder={
                canEditCatalog(actor.role)
                  ? async (a, b) => {
                      await swapServiceOrder(actor, a, b);
                      await loadInitialAdminData();
                      notify('Service order updated.');
                    }
                  : undefined
              }
              onDeleteService={
                canManageCatalogDestructive(actor.role)
                  ? async (svc) => {
                      await deleteServiceRecord(actor, svc);
                      setServices((prev) => prev.filter((s) => s.id !== svc.id));
                      notify(`Service "${svc.title}" deleted.`);
                    }
                  : undefined
              }
            />
          )}

          {activeModule === 'portfolio' && actor && (
            <AdminPortfolioView
              studies={portfolio}
              onUploadBanner={
                canEditCatalog(actor.role)
                  ? (file, caseId) => uploadPortfolioImage(file, caseId)
                  : undefined
              }
              onSaveStudy={
                canEditCatalog(actor.role)
                  ? async (study, isNew) => {
                      await upsertPortfolioRecord(actor, study, isNew);
                      setPortfolio((prev) => {
                        const exists = prev.some((c) => c.id === study.id);
                        return exists
                          ? prev.map((c) => (c.id === study.id ? study : c))
                          : [...prev, study];
                      });
                      notify(`Case study "${study.title}" saved.`);
                    }
                  : undefined
              }
              onDeleteStudy={
                canManageCatalogDestructive(actor.role)
                  ? async (study) => {
                      await deletePortfolioRecord(actor, study);
                      setPortfolio((prev) => prev.filter((c) => c.id !== study.id));
                      notify(`Case study "${study.title}" deleted.`);
                    }
                  : undefined
              }
            />
          )}

          {activeModule === 'users' && actor && (
            <AdminUsersView
              users={users}
              leads={leads}
              partners={partners}
              privacyRequests={privacyRequests}
              initialSection={usersInitialSection}
              currentRole={actor.role}
              hasMore={usersHasMore}
              onLoadMore={loadMoreUsers}
              onToggleActive={async (targetUser, active) => {
                await setUserActiveStatus(actor, targetUser, active);
                setUsers((prev) =>
                  prev.map((u) => (u.uid === targetUser.uid ? { ...u, active } : u))
                );
                notify(`User ${targetUser.email} ${active ? 'activated' : 'deactivated'}.`);
              }}
              onDeleteUser={async (targetUser) => {
                await deleteUserProfileRecord(actor, targetUser);
                setUsers((prev) => prev.filter((u) => u.uid !== targetUser.uid));
                notify(`User profile ${targetUser.email} deleted.`);
              }}
              onUpdatePrivacyRequest={
                actor.role === 'super_admin'
                  ? async (req, patch) => {
                      const updated = await updateDataPrivacyRequestStatus(actor, req, patch);
                      setPrivacyRequests((prev) =>
                        prev.map((r) => (r.id === req.id ? updated : r))
                      );
                      const destinationSection =
                        patch.status === 'completed' || patch.status === 'rejected'
                          ? 'Resolved'
                          : 'Open / Pending';
                      notify(
                        `DPDP ticket ${req.id} updated to ${patch.status.replace('_', ' ')} and moved to ${destinationSection}.`
                      );
                    }
                  : undefined
              }
              onDeletePrivacyRequest={
                actor.role === 'super_admin'
                  ? async (req) => {
                      await deleteDataPrivacyRequest(actor, req);
                      setPrivacyRequests((prev) => prev.filter((r) => r.id !== req.id));
                      notify(`DPDP ticket ${req.id} permanently deleted.`);
                    }
                  : undefined
              }
              onDeleteLinkedLead={
                canPurgeCollections(actor.role)
                  ? async (lead) => {
                      await hardDeleteLeadRecord(actor, lead);
                      setLeads((prev) => prev.filter((l) => l.id !== lead.id));
                      notify(`Linked lead ${lead.id} permanently purged from Firebase.`);
                    }
                  : undefined
              }
              onDeleteLinkedPartner={
                canPurgeCollections(actor.role)
                  ? async (partner) => {
                      await hardDeletePartnerRecord(actor, partner);
                      setPartners((prev) => prev.filter((p) => p.id !== partner.id));
                      notify(`Linked partner application ${partner.id} permanently purged.`);
                    }
                  : undefined
              }
            />
          )}

          {activeModule === 'visitors' && (
            <AdminVisitorsView stats={visitorStats} />
          )}

          {activeModule === 'admins' && actor && (
            <AdminMembersView
              admins={admins}
              users={users}
              currentUid={actor.uid}
              onSaveAdmin={async (member, isNew) => {
                await upsertAdminMember(actor, member, isNew);
                setAdmins((prev) => {
                  const exists = prev.some((a) => a.uid === member.uid);
                  return exists
                    ? prev.map((a) => (a.uid === member.uid ? member : a))
                    : [...prev, member];
                });
                notify(`Admin member ${member.email} updated.`);
              }}
              onRemoveAdmin={async (member) => {
                await removeAdminMember(actor, member);
                setAdmins((prev) => prev.filter((a) => a.uid !== member.uid));
                notify(`Removed admin access for ${member.email}.`);
              }}
            />
          )}

          {activeModule === 'reports' && (
            <AdminReportsView
              leads={leads}
              partners={partners}
              users={users}
              services={services}
            />
          )}

          {activeModule === 'activity-logs' && (
            <AdminActivityLogsView
              logs={logs}
              hasMore={logsHasMore}
              onLoadMore={loadMoreLogs}
            />
          )}

          {activeModule === 'hr-overview' && canAccessHr(adminRole) && (
            <AdminHrOverviewView
              employees={hrEmployees}
              invites={hrInvites}
              attendance={hrAttendance}
              leaves={hrLeaves}
              loading={hrLoading}
              error={hrError}
              onRetry={() => setHrReloadNonce((n) => n + 1)}
              onNavigateHr={(m) => setActiveModule(m)}
            />
          )}

          {activeModule === 'hr-employees' && actor && canAccessHr(adminRole) && (
            <AdminHrEmployeesView
              actor={actor}
              employees={hrEmployees}
              invites={hrInvites}
              admins={admins}
              loading={hrLoading}
              error={hrError}
              onRetry={() => setHrReloadNonce((n) => n + 1)}
              onNotify={notify}
              onRevokeAdminRole={
                actor.role === 'super_admin'
                  ? async (member) => {
                      await removeAdminMember(actor, member);
                      setAdmins((prev) => prev.filter((a) => a.uid !== member.uid));
                      notify(
                        `Revoked Admin Portal access for ${member.email}. They now have standard Employee Portal access only.`
                      );
                    }
                  : undefined
              }
            />
          )}

          {activeModule === 'hr-attendance' && actor && canAccessHr(adminRole) && (
            <AdminHrAttendanceView
              actor={actor}
              employees={hrEmployees}
              attendance={hrAttendance}
              leaves={hrLeaves}
              loading={hrLoading}
              error={hrError}
              onRetry={() => setHrReloadNonce((n) => n + 1)}
              onNotify={notify}
            />
          )}

          {activeModule === 'hr-leaves' && actor && canAccessHr(adminRole) && (
            <AdminHrLeavesView
              actor={actor}
              actorDisplayName={adminMember?.displayName || user?.displayName || actor.email}
              employees={hrEmployees}
              leaves={hrLeaves}
              leaveGrants={hrLeaveGrants}
              loading={hrLoading}
              error={hrError}
              onRetry={() => setHrReloadNonce((n) => n + 1)}
              onNotify={notify}
            />
          )}

          {activeModule === 'hr-approvals' && actor && canAccessHr(adminRole) && (
            <AdminHrApprovalsView
              actor={actor}
              actorDisplayName={
                adminMember?.displayName ||
                employeeProfile?.fullName ||
                user?.displayName ||
                actor.email
              }
              leaves={hrLeaves}
              corrections={hrCorrections}
              resignations={hrResignations}
              profileRequests={hrProfileRequests}
              dailyReports={hrDailyReports}
              onOpenEmployeeProfile={() => setActiveModule('hr-employees')}
              onNotify={notify}
            />
          )}

          {activeModule === 'hr-payroll' && actor && canAccessHr(adminRole) && (
            <AdminHrPayrollDocsView
              actor={actor}
              employees={hrEmployees}
              payslips={hrPayslips}
              documents={hrDocuments}
              onNotify={notify}
            />
          )}

          {activeModule === 'hr-notices' && actor && canAccessHr(adminRole) && (
            <AdminHrNoticesHolidaysView
              actor={actor}
              notices={hrNotices}
              holidays={hrHolidays}
              onNotify={notify}
            />
          )}
        </main>
      </div>
    </div>
  );
};
