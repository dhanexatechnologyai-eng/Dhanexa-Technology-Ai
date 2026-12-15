import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  X,
  ShieldCheck,
  Calendar,
  MessageSquare,
  Phone,
  Mail,
  Download,
  Trash2,
  CheckCircle,
  Clock,
  Filter,
  Users,
  Building2,
  GraduationCap,
  HeartHandshake,
  Search,
  ExternalLink,
  AlertTriangle,
  UserCheck,
  FileSpreadsheet,
  RefreshCw,
  Copy,
  Check,
  Sparkles,
  Radio,
  Send,
  Flag
} from 'lucide-react';
import {
  EmailTemplateKey,
  EmailTemplatesConfig,
  EnquirySubmission,
  LEAD_PRIORITY_LIST,
  LEAD_STATUS_LIST,
  LeadPriority,
  LeadStatus,
  PARTNER_STATUS_LIST,
  PartnerCategory,
  PartnerSubmission,
  StudentAttendanceRecord,
  UserProfile,
} from '../types/index.ts';
import { INITIAL_STUDENTS } from '../data/mockErpData.ts';
import { ResponsiveTableWrapper } from './ResponsiveTableWrapper.tsx';
import {
  calculateAttendanceSummary,
  filterStudents,
  generateParentAlertMessage
} from '../utils/erpCalculations.ts';
import {
  LeadSearchField,
  canAccessAdminModule,
  computeDrawerStatusSummary,
  filterDrawerLeads,
  filterDrawerPartners,
  formatFilteredDrawerCsv,
  pruneSelectionIds,
  toggleSelectAllIds,
  toggleSelectionId,
} from '../utils/adminLogic.ts';
import {
  computeLeadPriorityCounts,
  detectNewIncomingIds,
  getDrawerStatusBadgeConfig,
  getLeadPriorityConfig,
  mergeLiveDrawerRecords,
  normalizeLeadPriority,
  splitHighlightSegments,
} from '../utils/adminDrawerUtils.ts';
import { sanitizeCsvCell, toSafeMediaUrl } from '../utils/securityUtils.ts';
import { useAuth } from '../context/AuthContext.tsx';
import {
  DEFAULT_EMAIL_TEMPLATES,
  buildLeadMailtoUrl,
  renderEmailTemplate,
  selectEmailTemplateKeyForLead,
} from '../utils/emailTemplates.ts';
import { subscribeEmailTemplates } from '../lib/adminService.ts';
import { db } from '../lib/firebase.ts';
import { collection, getDocs, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import {
  SortOrder,
  formatCalendarDate,
  formatRealTimeDateTime,
  formatRelativeTime,
  getLocalDateInputValue,
  sortByDateOrder,
} from '../utils/dateTimeSort.ts';
import {
  LiveRealTimeClock,
  SortOrderToggle,
  useRealTimeTick,
} from './SortOrderToggle.tsx';

const LEAD_STATUS_OPTIONS: Array<{ value: LeadStatus; label: string }> = [
  { value: 'new', label: 'New' },
  { value: 'contacted', label: 'Contacted' },
  { value: 'demo_scheduled', label: 'Demo Scheduled' },
  { value: 'in_discussion', label: 'In Discussion' },
  { value: 'closed', label: 'Closed / Deployed' },
];

const PARTNER_STATUS_OPTIONS: Array<{ value: PartnerSubmission['status']; label: string }> = [
  { value: 'new', label: 'New' },
  { value: 'reviewed', label: 'Reviewed' },
  { value: 'shortlisted', label: 'Shortlisted' },
  { value: 'partnered', label: 'Partnered' },
  { value: 'archived', label: 'Archived' },
];

interface AdminLeadsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  leads: EnquirySubmission[];
  partners?: PartnerSubmission[];
  initialTab?: 'leads' | 'users' | 'partners' | 'erp';
  onUpdateStatus: (
    id: string,
    status: EnquirySubmission['status'],
    lead?: EnquirySubmission
  ) => void | Promise<void>;
  onUpdatePriority?: (
    id: string,
    priority: LeadPriority,
    lead?: EnquirySubmission
  ) => void | Promise<void>;
  onUpdatePartnerStatus?: (id: string, status: PartnerSubmission['status']) => void;
  onSendLeadEmail?: (lead: EnquirySubmission, templateLabel: string, subject: string) => void;
  onClearLeads: () => void | Promise<void>;
  onClearPartners?: () => void | Promise<void>;
  onClearAll?: () => void | Promise<void>;
}

export const AdminLeadsDrawer: React.FC<AdminLeadsDrawerProps> = ({
  isOpen,
  onClose,
  leads,
  partners = [],
  initialTab = 'leads',
  onUpdateStatus,
  onUpdatePriority,
  onUpdatePartnerStatus,
  onSendLeadEmail,
  onClearLeads,
  onClearPartners,
  onClearAll,
}) => {
  const { isAdmin, adminRole } = useAuth();
  const canViewUsers = Boolean(isAdmin && canAccessAdminModule(adminRole, 'users'));
  const [activeTab, setActiveTab] = useState<'leads' | 'users' | 'partners' | 'erp'>(
    initialTab === 'users' && !canViewUsers ? 'leads' : initialTab
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [searchField, setSearchField] = useState<LeadSearchField>('all');
  const [leadFilterType, setLeadFilterType] = useState<'all' | 'demo_request' | 'general_enquiry'>('all');
  const [leadPriorityFilter, setLeadPriorityFilter] = useState<'all' | LeadPriority>('all');
  const [savingPriorityLeadId, setSavingPriorityLeadId] = useState<string | null>(null);
  const [savedPriorityLeadId, setSavedPriorityLeadId] = useState<string | null>(null);
  const [priorityErrorByLeadId, setPriorityErrorByLeadId] = useState<Record<string, string>>({});
  const [partnerCategoryFilter, setPartnerCategoryFilter] = useState<'all' | PartnerCategory>('all');
  const [userSearchQuery, setUserSearchQuery] = useState('');
  const [sortOrder, setSortOrder] = useState<SortOrder>('newest');
  const nowMs = useRealTimeTick(30000);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [selectedLeadIds, setSelectedLeadIds] = useState<string[]>([]);
  const [selectedPartnerIds, setSelectedPartnerIds] = useState<string[]>([]);
  const [bulkLeadStatus, setBulkLeadStatus] = useState<LeadStatus>(LEAD_STATUS_LIST[1] || 'contacted');
  const [bulkPartnerStatus, setBulkPartnerStatus] = useState<PartnerSubmission['status']>(
    PARTNER_STATUS_LIST[1] || 'reviewed'
  );
  const [bulkFeedback, setBulkFeedback] = useState<string | null>(null);

  // Email Templates & Individual Lead Email Composer State
  const [emailTemplates, setEmailTemplates] = useState<EmailTemplatesConfig>(
    DEFAULT_EMAIL_TEMPLATES
  );
  const [emailComposerLead, setEmailComposerLead] = useState<EnquirySubmission | null>(null);
  const [selectedTemplateKey, setSelectedTemplateKey] = useState<EmailTemplateKey>('new');
  const [composerSubject, setComposerSubject] = useState('');
  const [composerBody, setComposerBody] = useState('');
  const [emailCopied, setEmailCopied] = useState(false);
  const [emailDispatched, setEmailDispatched] = useState(false);
  const [pendingClearScope, setPendingClearScope] = useState<'leads' | 'partners' | 'all' | null>(null);
  const [clearingScope, setClearingScope] = useState(false);

  // Firestore Real-Time Registered Users List
  const [firestoreUsers, setFirestoreUsers] = useState<UserProfile[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);

  // Optimized Firestore Real-Time Listeners + Polling Fallback for Leads & Partners
  const [liveLeads, setLiveLeads] = useState<EnquirySubmission[] | null>(null);
  const [livePartners, setLivePartners] = useState<PartnerSubmission[] | null>(null);
  const [highlightedLeadIds, setHighlightedLeadIds] = useState<string[]>([]);
  const [highlightedPartnerIds, setHighlightedPartnerIds] = useState<string[]>([]);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [isSyncingLive, setIsSyncingLive] = useState(false);

  const knownLeadIdsRef = useRef<Set<string>>(new Set());
  const knownPartnerIdsRef = useRef<Set<string>>(new Set());
  const leadsHydratedRef = useRef(false);
  const partnersHydratedRef = useRef(false);

  const registerIncomingLeads = useCallback((records: EnquirySubmission[]) => {
    const ids = records.map((r) => r.id);
    if (!leadsHydratedRef.current) {
      knownLeadIdsRef.current = new Set(ids);
      leadsHydratedRef.current = true;
      return;
    }
    const newlyArrived = detectNewIncomingIds(knownLeadIdsRef.current, ids);
    if (newlyArrived.length > 0) {
      newlyArrived.forEach((id) => knownLeadIdsRef.current.add(id));
      setHighlightedLeadIds((prev) => Array.from(new Set([...newlyArrived, ...prev])));
      window.setTimeout(() => {
        setHighlightedLeadIds((prev) => prev.filter((id) => !newlyArrived.includes(id)));
      }, 15000);
    }
  }, []);

  const registerIncomingPartners = useCallback((records: PartnerSubmission[]) => {
    const ids = records.map((r) => r.id);
    if (!partnersHydratedRef.current) {
      knownPartnerIdsRef.current = new Set(ids);
      partnersHydratedRef.current = true;
      return;
    }
    const newlyArrived = detectNewIncomingIds(knownPartnerIdsRef.current, ids);
    if (newlyArrived.length > 0) {
      newlyArrived.forEach((id) => knownPartnerIdsRef.current.add(id));
      setHighlightedPartnerIds((prev) => Array.from(new Set([...newlyArrived, ...prev])));
      window.setTimeout(() => {
        setHighlightedPartnerIds((prev) => prev.filter((id) => !newlyArrived.includes(id)));
      }, 15000);
    }
  }, []);

  // Track parent-prop updates as well so even local/optimistic additions highlight smoothly
  useEffect(() => {
    if (!isOpen) return;
    registerIncomingLeads(leads);
  }, [isOpen, leads, registerIncomingLeads]);

  useEffect(() => {
    if (!isOpen) return;
    registerIncomingPartners(partners);
  }, [isOpen, partners, registerIncomingPartners]);

  // Manual & periodic background polling sync helper (complements onSnapshot listeners)
  const pullLatestFromFirestore = useCallback(async () => {
    setIsSyncingLive(true);
    try {
      const [leadsSnap, partnersSnap] = await Promise.all([
        getDocs(query(collection(db, 'leads'), orderBy('createdAt', 'desc'))),
        getDocs(query(collection(db, 'partners'), orderBy('createdAt', 'desc'))),
      ]);
      const fetchedLeads: EnquirySubmission[] = [];
      leadsSnap.forEach((d) => {
        const data = d.data() as EnquirySubmission;
        if (!data.deletedAt) fetchedLeads.push({ ...data, id: data.id || d.id });
      });
      const fetchedPartners: PartnerSubmission[] = [];
      partnersSnap.forEach((d) => {
        const data = d.data() as PartnerSubmission;
        if (!data.deletedAt) fetchedPartners.push({ ...data, id: data.id || d.id });
      });
      setLiveLeads(fetchedLeads);
      setLivePartners(fetchedPartners);
      registerIncomingLeads(fetchedLeads);
      registerIncomingPartners(fetchedPartners);
      setLastSyncedAt(new Date().toLocaleTimeString('en-IN'));
    } catch {
      // Gracefully keep parent state if rules restrict read (e.g. unauthenticated preview)
    } finally {
      setIsSyncingLive(false);
    }
  }, [registerIncomingLeads, registerIncomingPartners]);

  // Subscribe to Firestore Email Templates while drawer is open
  useEffect(() => {
    if (!isOpen) {
      setEmailComposerLead(null);
      return;
    }
    const unsub = subscribeEmailTemplates((cfg) => setEmailTemplates(cfg));
    return () => unsub();
  }, [isOpen]);

  const openLeadEmailComposer = (lead: EnquirySubmission) => {
    const key = selectEmailTemplateKeyForLead(lead.status);
    const rendered = renderEmailTemplate(emailTemplates.templates[key], lead);
    setEmailComposerLead(lead);
    setSelectedTemplateKey(key);
    setComposerSubject(rendered.subject);
    setComposerBody(rendered.body);
    setEmailCopied(false);
    setEmailDispatched(false);
  };

  const handleSelectComposerTemplate = (key: EmailTemplateKey) => {
    setSelectedTemplateKey(key);
    if (!emailComposerLead) return;
    const rendered = renderEmailTemplate(emailTemplates.templates[key], emailComposerLead);
    setComposerSubject(rendered.subject);
    setComposerBody(rendered.body);
    setEmailDispatched(false);
  };

  // Live Firestore onSnapshot listeners + 20s heartbeat poll while drawer is open
  useEffect(() => {
    if (!isOpen) {
      leadsHydratedRef.current = false;
      partnersHydratedRef.current = false;
      setHighlightedLeadIds([]);
      setHighlightedPartnerIds([]);
      return;
    }

    const unsubs: Array<() => void> = [];

    try {
      const leadsQ = query(collection(db, 'leads'), orderBy('createdAt', 'desc'));
      unsubs.push(
        onSnapshot(
          leadsQ,
          (snapshot) => {
            const list: EnquirySubmission[] = [];
            snapshot.forEach((d) => {
              const data = d.data() as EnquirySubmission;
              if (!data.deletedAt) list.push({ ...data, id: data.id || d.id });
            });
            setLiveLeads(list);
            registerIncomingLeads(list);
            setLastSyncedAt(new Date().toLocaleTimeString('en-IN'));
          },
          () => {
            // Silently fall back to parent-provided leads when unauthenticated
          }
        )
      );
    } catch {
      // Listener unavailable
    }

    try {
      const partnersQ = query(collection(db, 'partners'), orderBy('createdAt', 'desc'));
      unsubs.push(
        onSnapshot(
          partnersQ,
          (snapshot) => {
            const list: PartnerSubmission[] = [];
            snapshot.forEach((d) => {
              const data = d.data() as PartnerSubmission;
              if (!data.deletedAt) list.push({ ...data, id: data.id || d.id });
            });
            setLivePartners(list);
            registerIncomingPartners(list);
            setLastSyncedAt(new Date().toLocaleTimeString('en-IN'));
          },
          () => {
            // Silently fall back to parent-provided partners when unauthenticated
          }
        )
      );
    } catch {
      // Listener unavailable
    }

    const pollInterval = window.setInterval(() => {
      pullLatestFromFirestore();
    }, 20000);

    return () => {
      unsubs.forEach((fn) => fn());
      window.clearInterval(pollInterval);
    };
  }, [isOpen, pullLatestFromFirestore, registerIncomingLeads, registerIncomingPartners]);

  useEffect(() => {
    if (!isOpen || !canViewUsers) {
      setFirestoreUsers([]);
      setUsersLoading(false);
      return;
    }

    setUsersLoading(true);
    try {
      const q = query(collection(db, 'users'), limit(100));
      const unsub = onSnapshot(
        q,
        (snapshot) => {
          const list: UserProfile[] = [];
          snapshot.forEach((docSnap) => {
            list.push({ ...(docSnap.data() as UserProfile), uid: docSnap.id });
          });
          // Sort by lastLoginAt or createdAt descending
          list.sort((a, b) => {
            const timeA = new Date(a.lastLoginAt || a.createdAt).getTime();
            const timeB = new Date(b.lastLoginAt || b.createdAt).getTime();
            return timeB - timeA;
          });
          setFirestoreUsers(list);
          setUsersLoading(false);
        },
        (err) => {
          if (import.meta.env.DEV) {
            console.warn('Could not fetch real-time users from Firestore:', err);
          }
          setUsersLoading(false);
        }
      );
      return () => unsub();
    } catch (e) {
      if (import.meta.env.DEV) {
        console.warn('Users listener setup failed:', e);
      }
      setUsersLoading(false);
    }
  }, [isOpen, canViewUsers]);

  // ERP Simulator State
  const [erpStudents, setErpStudents] = useState<StudentAttendanceRecord[]>(INITIAL_STUDENTS);
  const [erpDept, setErpDept] = useState<string>('All');
  const [erpStatusFilter, setErpStatusFilter] = useState<'all' | 'present' | 'absent' | 'late' | 'critical'>('all');
  const [erpAlertLog, setErpAlertLog] = useState<{ id: string; time: string; msg: string; recipient: string }[]>([]);

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab === 'users' && !canViewUsers ? 'leads' : initialTab);
    }
  }, [initialTab, isOpen, canViewUsers]);

  useEffect(() => {
    if (activeTab === 'users' && !canViewUsers) {
      setActiveTab('leads');
    }
  }, [activeTab, canViewUsers]);

  const erpDepartments = ['All', 'Computer Science', 'Electronics', 'Mechanical', 'Civil Engg', 'MBA'];
  const erpSummary = calculateAttendanceSummary(erpStudents, 75);
  const filteredErpStudents = filterStudents(erpStudents, erpDept, erpStatusFilter, 75);

  const toggleErpStudentStatus = (id: string, newStatus: 'present' | 'absent' | 'late') => {
    setErpStudents((prev) =>
      prev.map((student) => {
        if (student.id !== id) return student;
        const nowTime = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
        return {
          ...student,
          status: newStatus,
          checkInTime: newStatus === 'absent' ? '-' : nowTime,
          attendanceRate:
            newStatus === 'absent'
              ? Math.max(student.attendanceRate - 2, 45)
              : Math.min(student.attendanceRate + 1, 99),
        };
      })
    );
  };

  const handleSendErpParentAlert = (student: StudentAttendanceRecord) => {
    const alertMsg = generateParentAlertMessage(student, 'Utkal Tech Institute (Bhubaneswar)');
    setErpAlertLog((prev) => [
      {
        id: `alert-${Date.now()}`,
        time: new Date().toLocaleTimeString(),
        msg: alertMsg,
        recipient: `${student.parentName} (${student.parentPhone})`,
      },
      ...prev.slice(0, 4),
    ]);
  };

  const handleExportErpCsv = () => {
    const headers = 'Roll No,Student Name,Department,Semester,Status,Check-In Time,Method,Cumulative Attendance,Parent Name,Parent Phone\n';
    const rows = erpStudents
      .map((s) =>
        [
          s.rollNo,
          s.name,
          s.department,
          s.semester,
          s.status.toUpperCase(),
          s.checkInTime,
          s.method,
          `${s.attendanceRate}%`,
          s.parentName,
          s.parentPhone,
        ]
          .map((cell) => sanitizeCsvCell(cell))
          .join(',')
      )
      .join('\n');

    const blob = new Blob(['\uFEFF' + headers + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Dhanexa_Campus_ERP_Attendance_${getLocalDateInputValue()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleResetErpData = () => {
    setErpStudents(INITIAL_STUDENTS);
    setErpAlertLog([]);
  };

  if (!isOpen) return null;

  // Merge parent props with live Firestore real-time stream (newest first, no refresh needed)
  const effectiveLeads = mergeLiveDrawerRecords(leads, liveLeads);
  const effectivePartners = mergeLiveDrawerRecords(partners, livePartners);

  // Filtered Leads & Partners (shared top search bar filters by name or email in real time)
  const searchMatchedLeads = filterDrawerLeads(effectiveLeads, {
    searchQuery,
    searchField,
  });
  const typeMatchedLeads = filterDrawerLeads(effectiveLeads, {
    searchQuery,
    searchField,
    typeFilter: leadFilterType,
  });
  const priorityCounts = computeLeadPriorityCounts(typeMatchedLeads);
  const filteredLeads = sortByDateOrder(
    filterDrawerLeads(effectiveLeads, {
      searchQuery,
      searchField,
      typeFilter: leadFilterType,
      priorityFilter: leadPriorityFilter,
    }),
    (lead) => lead.createdAt,
    sortOrder
  );

  const renderHighlightedText = (value?: string | null, shouldHighlight = true) => {
    const raw = value || '';
    if (!shouldHighlight || !searchQuery.trim()) return raw;
    return splitHighlightSegments(raw, searchQuery).map((seg, idx) =>
      seg.match ? (
        <mark
          key={`${idx}-${seg.text}`}
          className="drawer-search-highlight rounded-sm px-0.5 bg-emerald-500/25 text-emerald-200 font-semibold"
        >
          {seg.text}
        </mark>
      ) : (
        <React.Fragment key={`${idx}-${seg.text}`}>{seg.text}</React.Fragment>
      )
    );
  };

  const handleToggleLeadPriority = async (lead: EnquirySubmission, nextPriority: LeadPriority) => {
    const currentPriority = normalizeLeadPriority(lead.priority);
    if (currentPriority === nextPriority) return;

    setPriorityErrorByLeadId((prev) => {
      if (!prev[lead.id]) return prev;
      const copy = { ...prev };
      delete copy[lead.id];
      return copy;
    });

    // Immediate optimistic update for live-streamed Firestore leads
    setLiveLeads((prev) =>
      prev ? prev.map((item) => (item.id === lead.id ? { ...item, priority: nextPriority } : item)) : prev
    );

    if (!onUpdatePriority) return;

    setSavingPriorityLeadId(lead.id);
    try {
      await onUpdatePriority(lead.id, nextPriority, lead);
      setSavedPriorityLeadId(lead.id);
      window.setTimeout(() => {
        setSavedPriorityLeadId((current) => (current === lead.id ? null : current));
      }, 2200);
    } catch (err) {
      // Revert optimistic update on Firestore failure
      setLiveLeads((prev) =>
        prev
          ? prev.map((item) => (item.id === lead.id ? { ...item, priority: currentPriority } : item))
          : prev
      );
      setPriorityErrorByLeadId((prev) => ({
        ...prev,
        [lead.id]: err instanceof Error ? err.message : 'Could not save priority to Firestore.',
      }));
    } finally {
      setSavingPriorityLeadId((current) => (current === lead.id ? null : current));
    }
  };

  const filteredPartners = sortByDateOrder(
    filterDrawerPartners(effectivePartners, {
      searchQuery,
      categoryFilter: partnerCategoryFilter,
    }),
    (partner) => partner.createdAt,
    sortOrder
  );
  const hasSearchQuery = searchQuery.trim().length > 0;
  const statusSummaryEntries = computeDrawerStatusSummary(filteredLeads, filteredPartners);
  const totalIncomingHighlights = highlightedLeadIds.length + highlightedPartnerIds.length;

  const visibleLeadIds = filteredLeads.map((lead) => lead.id);
  const visiblePartnerIds = filteredPartners.map((partner) => partner.id);
  const activeSelectedLeadIds = pruneSelectionIds(selectedLeadIds, visibleLeadIds);
  const activeSelectedPartnerIds = pruneSelectionIds(selectedPartnerIds, visiblePartnerIds);
  const allVisibleLeadsSelected =
    visibleLeadIds.length > 0 && activeSelectedLeadIds.length === visibleLeadIds.length;
  const allVisiblePartnersSelected =
    visiblePartnerIds.length > 0 && activeSelectedPartnerIds.length === visiblePartnerIds.length;
  const totalFilteredExportCount = filteredLeads.length + filteredPartners.length;

  const showBulkConfirmation = (message: string) => {
    setBulkFeedback(message);
    window.setTimeout(() => {
      setBulkFeedback((current) => (current === message ? null : current));
    }, 3500);
  };

  const handleApplyBulkLeadStatus = () => {
    if (activeSelectedLeadIds.length === 0) return;
    activeSelectedLeadIds.forEach((id) => onUpdateStatus(id, bulkLeadStatus));
    const statusLabel =
      LEAD_STATUS_OPTIONS.find((opt) => opt.value === bulkLeadStatus)?.label || bulkLeadStatus;
    const count = activeSelectedLeadIds.length;
    setSelectedLeadIds([]);
    showBulkConfirmation(`Updated ${count} ${count === 1 ? 'lead' : 'leads'} to ${statusLabel}`);
  };

  const handleApplyBulkPartnerStatus = () => {
    if (activeSelectedPartnerIds.length === 0 || !onUpdatePartnerStatus) return;
    activeSelectedPartnerIds.forEach((id) => onUpdatePartnerStatus(id, bulkPartnerStatus));
    const statusLabel =
      PARTNER_STATUS_OPTIONS.find((opt) => opt.value === bulkPartnerStatus)?.label || bulkPartnerStatus;
    const count = activeSelectedPartnerIds.length;
    setSelectedPartnerIds([]);
    showBulkConfirmation(`Updated ${count} ${count === 1 ? 'partner' : 'partners'} to ${statusLabel}`);
  };

  const renderStatusSummaryRow = () => (
    <div
      className="px-6 py-2.5 bg-slate-950/60 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs"
      data-testid="admin-drawer-status-summary"
      aria-label="Status summary of filtered leads and partner submissions"
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-slate-300">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Status Summary:
        </span>
        {statusSummaryEntries.length === 0 ? (
          <span className="text-slate-500">No matching leads or partners</span>
        ) : (
          <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-slate-200 font-medium">
            {statusSummaryEntries.map((entry, index) => {
              const style = getDrawerStatusBadgeConfig(entry.key);
              return (
                <React.Fragment key={entry.key}>
                  {index > 0 && <span className="text-slate-600">·</span>}
                  <span
                    title={`Leads: ${entry.leadCount}, Partners: ${entry.partnerCount}`}
                    className="inline-flex items-center gap-1.5"
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${style.dotClass}`} />
                    <span className="text-slate-300">{entry.label}:</span>
                    <strong className="text-white font-bold tabular-nums">{entry.count}</strong>
                  </span>
                </React.Fragment>
              );
            })}
          </span>
        )}
      </div>

      <div className="text-[11px] text-slate-400 shrink-0">
        Leads: <strong className="text-slate-200">{filteredLeads.length}</strong>
        <span className="mx-1.5 text-slate-600">·</span>
        Partners: <strong className="text-slate-200">{filteredPartners.length}</strong>
      </div>
    </div>
  );

  // Filtered Users (sorted top-to-bottom according to Newest / Oldest toggle)
  const filteredUsers = sortByDateOrder(
    firestoreUsers.filter((u) => {
      if (!userSearchQuery.trim()) return true;
      const q = userSearchQuery.toLowerCase();
      return (
        (u.displayName || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        (u.organization || '').toLowerCase().includes(q) ||
        (u.phone || '').toLowerCase().includes(q)
      );
    }),
    (u) => u.lastLoginAt || u.createdAt,
    sortOrder
  );

  const handleExportFilteredCsv = () => {
    if (filteredLeads.length === 0 && filteredPartners.length === 0) return;
    const csvContent = formatFilteredDrawerCsv(filteredLeads, filteredPartners);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute(
      'download',
      `Dhanexa_Filtered_Leads_and_Partners_${getLocalDateInputValue()}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportUsersCsv = () => {
    if (firestoreUsers.length === 0) return;
    const headers = 'Email,Name,Role,Organization,Phone,First Registered,Last Login\n';
    const rows = firestoreUsers
      .map((u) =>
        [
          u.email,
          u.displayName || '',
          u.role,
          u.organization || '',
          u.phone || '',
          u.createdAt,
          u.lastLoginAt || '',
        ]
          .map((cell) => sanitizeCsvCell(cell))
          .join(',')
      )
      .join('\n');

    const blob = new Blob(['\uFEFF' + headers + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Dhanexa_User_Accounts_${getLocalDateInputValue()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/80 backdrop-blur-sm animate-in fade-in">
      <div className="bg-slate-900 border-l border-slate-800 w-full max-w-4xl h-[100dvh] sm:h-full flex flex-col shadow-2xl text-slate-100">
        {/* Header */}
        <div className="p-4 sm:p-6 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-950/80 shrink-0">
          <div className="flex items-start justify-between gap-3 min-w-0">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-400">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className="truncate">Dhanexa Administrative Management Console</span>
              </div>
              <h3 className="text-lg sm:text-xl font-black text-white mt-1 truncate">
                {activeTab === 'leads' && 'Client Enquiries & Demo Requests'}
                {activeTab === 'users' && 'User Accounts & Login History'}
                {activeTab === 'partners' && 'Partner & Talent Applications'}
                {activeTab === 'erp' && 'College ERP & Attendance Simulator'}
              </h3>
            </div>
            <button
              onClick={onClose}
              className="sm:hidden min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
              aria-label="Close Admin Console"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex items-center gap-2 flex-wrap sm:justify-end">
            <LiveRealTimeClock compact className="hidden md:inline-flex" />
            {(activeTab === 'leads' || activeTab === 'partners') && (
              <button
                type="button"
                onClick={handleExportFilteredCsv}
                disabled={totalFilteredExportCount === 0}
                data-testid="admin-drawer-export-filtered-csv"
                className="min-h-[38px] px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-bold text-xs flex items-center gap-1.5 transition-colors shadow-md cursor-pointer"
                title="Export filtered leads and partner submissions to CSV for offline reporting"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Filtered CSV ({totalFilteredExportCount})</span>
              </button>
            )}

            {activeTab === 'users' && canViewUsers && (
              <button
                onClick={handleExportUsersCsv}
                disabled={firestoreUsers.length === 0}
                className="min-h-[38px] px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-bold text-xs flex items-center gap-1.5 transition-colors shadow-md cursor-pointer"
                title="Export registered users to CSV"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Users CSV</span>
              </button>
            )}

            {activeTab === 'erp' && (
              <button
                onClick={handleExportErpCsv}
                className="min-h-[38px] px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 transition-colors shadow-md cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </button>
            )}

            {(effectiveLeads.length > 0 || effectivePartners.length > 0) && onClearAll && (
              <button
                type="button"
                onClick={() => setPendingClearScope('all')}
                className="min-h-[38px] px-2.5 py-1.5 rounded-lg border border-rose-500/40 bg-rose-950/40 hover:bg-rose-900/60 text-rose-300 font-bold text-xs flex items-center gap-1.5 transition-colors shadow-sm cursor-pointer"
                title="Permanently clear all client enquiries and partner records from Firebase"
              >
                <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                <span>Clear All Data</span>
              </button>
            )}

            <button
              onClick={onClose}
              className="hidden sm:flex min-w-[40px] min-h-[40px] items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
              aria-label="Close Admin Console"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Top Real-Time Search Bar for Leads (Name / Email) & Partner Submissions */}
        <div className="px-6 py-3 bg-slate-950/75 border-b border-slate-800 space-y-2">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <div className="relative flex-1 group">
              <Search className="w-4 h-4 text-slate-400 group-focus-within:text-emerald-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none transition-colors" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape' && searchQuery) {
                    e.stopPropagation();
                    setSearchQuery('');
                  }
                }}
                placeholder={
                  searchField === 'name'
                    ? 'Search leads by client name in real time...'
                    : searchField === 'email'
                    ? 'Search leads by email address in real time...'
                    : 'Search leads by name or email in real time...'
                }
                aria-label="Search leads by name or email in real time"
                data-testid="admin-drawer-search-input"
                className="drawer-search-input w-full pl-10 pr-24 py-2 rounded-xl bg-slate-900 border border-slate-700/90 text-white text-xs placeholder-slate-400 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 transition-all"
              />
              <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                {hasSearchQuery && (
                  <>
                    <span
                      data-testid="admin-drawer-search-live-count"
                      className="text-[10px] font-mono tabular-nums font-semibold text-emerald-400 px-1.5 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/25"
                    >
                      {filteredLeads.length}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear search filter"
                      data-testid="admin-drawer-clear-search"
                      className="p-2 min-w-[32px] min-h-[32px] flex items-center justify-center rounded-md text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Real-Time Search Scope Toggle (All | Name | Email) */}
            <div
              role="group"
              aria-label="Lead search field scope"
              data-testid="admin-drawer-search-scope"
              className="inline-flex items-center p-0.5 rounded-lg bg-slate-900 border border-slate-800 shrink-0 self-start sm:self-auto"
            >
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'name', label: 'Name' },
                  { id: 'email', label: 'Email' },
                ] as const
              ).map((opt) => {
                const active = searchField === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    data-testid={`admin-drawer-search-scope-${opt.id}`}
                    onClick={() => setSearchField(opt.id)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        : 'text-slate-400 hover:text-white border border-transparent'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            {hasSearchQuery ? (
              <div className="flex items-center gap-2 text-[11px] text-slate-400 shrink-0" data-testid="admin-drawer-search-summary">
                <span>
                  Matches ({searchField === 'all' ? 'name, email & org' : searchField}):{' '}
                  <strong className="text-emerald-400 tabular-nums">{searchMatchedLeads.length}</strong> leads ·{' '}
                  <strong className="text-indigo-400 tabular-nums">{filteredPartners.length}</strong> partners
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-[11px] text-slate-400 shrink-0" data-testid="admin-drawer-live-sync">
                <span className="inline-flex items-center gap-1.5 text-emerald-400 font-semibold">
                  <Radio className="w-3.5 h-3.5" />
                  <span>Live Sync</span>
                </span>
                {lastSyncedAt && <span className="text-slate-500 font-mono text-[10px] tabular-nums">({lastSyncedAt})</span>}
                <button
                  type="button"
                  onClick={pullLatestFromFirestore}
                  disabled={isSyncingLive}
                  className="px-2 py-1 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white inline-flex items-center gap-1 transition-colors cursor-pointer"
                  title="Pull latest leads and partners from Firestore immediately"
                >
                  <RefreshCw className={`w-3 h-3 ${isSyncingLive ? 'animate-spin text-emerald-400' : ''}`} />
                  <span>Refresh</span>
                </button>
              </div>
            )}

            {activeTab !== 'erp' && (
              <SortOrderToggle
                value={sortOrder}
                onChange={setSortOrder}
                compact
                testIdPrefix="drawer-sort"
              />
            )}
          </div>
        </div>

        {/* Live Incoming Submissions Highlight Banner */}
        {totalIncomingHighlights > 0 && (
          <div
            data-testid="admin-drawer-incoming-banner"
            className="px-6 py-2 bg-emerald-500/15 border-b border-emerald-500/35 flex items-center justify-between gap-3 text-xs text-emerald-300"
          >
            <div className="flex items-center gap-2 font-semibold">
              <Sparkles className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>
                {totalIncomingHighlights} new incoming{' '}
                {totalIncomingHighlights === 1 ? 'submission' : 'submissions'} synced live — highlighted below.
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setHighlightedLeadIds([]);
                setHighlightedPartnerIds([]);
              }}
              className="text-[11px] font-bold text-emerald-300 hover:text-white underline cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Primary Tabs */}
        <div className="px-4 sm:px-6 pt-3 bg-slate-950/90 border-b border-slate-800 flex items-center gap-2 sm:gap-3 overflow-x-auto shrink-0">
          <button
            onClick={() => setActiveTab('leads')}
            className={`pb-2.5 px-3 text-xs font-bold border-b-2 transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap shrink-0 ${
              activeTab === 'leads'
                ? 'border-emerald-500 text-emerald-400'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <Calendar className="w-4 h-4 shrink-0" />
            <span>
              Enquiries &amp; Leads ({hasSearchQuery ? `${filteredLeads.length}/${effectiveLeads.length}` : effectiveLeads.length})
            </span>
          </button>

          {canViewUsers && (
            <button
              onClick={() => setActiveTab('users')}
              className={`pb-2.5 px-3 text-xs font-bold border-b-2 transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap shrink-0 ${
                activeTab === 'users'
                  ? 'border-emerald-500 text-emerald-400'
                  : 'border-transparent text-slate-400 hover:text-white'
              }`}
            >
              <Users className="w-4 h-4 shrink-0" />
              <span>User Accounts &amp; Logins ({firestoreUsers.length})</span>
            </button>
          )}

          <button
            onClick={() => setActiveTab('partners')}
            className={`pb-2.5 px-3 text-xs font-bold border-b-2 transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap shrink-0 ${
              activeTab === 'partners'
                ? 'border-emerald-500 text-emerald-400'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <HeartHandshake className="w-4 h-4 shrink-0" />
            <span>
              Partners &amp; Team ({hasSearchQuery ? `${filteredPartners.length}/${effectivePartners.length}` : effectivePartners.length})
            </span>
          </button>

          <button
            onClick={() => setActiveTab('erp')}
            className={`pb-2.5 px-3 text-xs font-bold border-b-2 transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap shrink-0 ${
              activeTab === 'erp'
                ? 'border-emerald-500 text-emerald-400'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <GraduationCap className="w-4 h-4 shrink-0" />
            <span>ERP Simulator</span>
          </button>
        </div>

        {/* Tab 1: Leads View with Direct Contact Actions */}
        {activeTab === 'leads' && (
          <>
            <div className="px-6 py-3 bg-slate-900/80 border-b border-slate-800 space-y-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-slate-400 mr-1">Filter:</span>
                  <button
                    onClick={() => setLeadFilterType('all')}
                    className={`px-2.5 py-1 rounded-md cursor-pointer ${
                      leadFilterType === 'all' ? 'bg-slate-800 text-white font-bold' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    All ({searchMatchedLeads.length})
                  </button>
                  <button
                    onClick={() => setLeadFilterType('demo_request')}
                    className={`px-2.5 py-1 rounded-md cursor-pointer ${
                      leadFilterType === 'demo_request'
                        ? 'bg-emerald-950 text-emerald-300 font-bold border border-emerald-500/30'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Demo Requests ({searchMatchedLeads.filter((l) => l.type === 'demo_request').length})
                  </button>
                  <button
                    onClick={() => setLeadFilterType('general_enquiry')}
                    className={`px-2.5 py-1 rounded-md cursor-pointer ${
                      leadFilterType === 'general_enquiry'
                        ? 'bg-indigo-950 text-indigo-300 font-bold border border-indigo-500/30'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Consultations ({searchMatchedLeads.filter((l) => l.type === 'general_enquiry').length})
                  </button>
                </div>

                {effectiveLeads.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setPendingClearScope('leads')}
                    className="px-2 py-1 rounded-md bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 hover:text-rose-300 flex items-center gap-1 text-[11px] font-semibold transition-colors cursor-pointer border border-rose-500/20"
                    title="Permanently clear all client enquiries from Firebase"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Clear All Leads ({effectiveLeads.length})</span>
                  </button>
                )}
              </div>

              {/* Priority Tag Filter Row */}
              <div
                className="flex items-center gap-1.5 flex-wrap pt-2 border-t border-slate-800/80"
                data-testid="admin-drawer-priority-filter"
                role="group"
                aria-label="Filter leads by priority"
              >
                <span className="inline-flex items-center gap-1 text-slate-400 mr-1 text-[11px] font-medium">
                  <Flag className="w-3 h-3 text-slate-400" />
                  <span>Priority:</span>
                </span>
                <button
                  type="button"
                  onClick={() => setLeadPriorityFilter('all')}
                  aria-pressed={leadPriorityFilter === 'all'}
                  data-testid="drawer-priority-filter-all"
                  className={`px-2.5 py-1 rounded-md text-[11px] border transition-colors cursor-pointer ${
                    leadPriorityFilter === 'all'
                      ? 'bg-slate-800 border-slate-600 text-white font-bold'
                      : 'border-transparent text-slate-400 hover:text-white'
                  }`}
                >
                  All ({typeMatchedLeads.length})
                </button>
                {LEAD_PRIORITY_LIST.map((prio) => {
                  const style = getLeadPriorityConfig(prio);
                  const active = leadPriorityFilter === prio;
                  return (
                    <button
                      key={prio}
                      type="button"
                      onClick={() => setLeadPriorityFilter(prio)}
                      aria-pressed={active}
                      data-testid={`drawer-priority-filter-${prio}`}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] border transition-colors cursor-pointer ${
                        active
                          ? style.activeButtonClass
                          : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:text-white hover:border-slate-700'
                      }`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${style.dotClass}`} />
                      <span>
                        {style.label} ({priorityCounts[prio]})
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {renderStatusSummaryRow()}

            {/* Select All & Bulk Actions Menu for Leads */}
            {filteredLeads.length > 0 && (
              <div className="px-6 py-2.5 bg-slate-900/90 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
                <label className="inline-flex items-center gap-2 text-slate-300 font-medium cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={allVisibleLeadsSelected}
                    onChange={() =>
                      setSelectedLeadIds(toggleSelectAllIds(activeSelectedLeadIds, visibleLeadIds))
                    }
                    aria-label="Select all visible leads"
                    data-testid="admin-drawer-select-all-leads"
                    className="w-4 h-4 rounded border-slate-600 bg-slate-950 text-emerald-500 focus:ring-emerald-500 cursor-pointer accent-emerald-500"
                  />
                  <span>
                    Select all visible ({filteredLeads.length})
                  </span>
                </label>

                {activeSelectedLeadIds.length > 0 ? (
                  <div
                    className="flex flex-wrap items-center gap-2"
                    data-testid="admin-drawer-bulk-actions"
                    role="region"
                    aria-label="Bulk actions for selected leads"
                  >
                    <span className="text-emerald-400 font-bold">
                      {activeSelectedLeadIds.length}{' '}
                      {activeSelectedLeadIds.length === 1 ? 'lead' : 'leads'} selected
                    </span>
                    <select
                      value={bulkLeadStatus}
                      onChange={(e) => setBulkLeadStatus(e.target.value as LeadStatus)}
                      aria-label="Bulk status target for selected leads"
                      data-testid="admin-drawer-bulk-status-select"
                      className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-700 text-slate-100 text-[11px] focus:outline-none focus:border-emerald-500 cursor-pointer"
                    >
                      {LEAD_STATUS_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          Set Status: {opt.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={handleApplyBulkLeadStatus}
                      data-testid="admin-drawer-bulk-apply"
                      className="px-3 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-[11px] transition-colors cursor-pointer"
                    >
                      Apply Status
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedLeadIds([])}
                      data-testid="admin-drawer-bulk-clear"
                      className="px-2 py-1 rounded-lg border border-slate-700 hover:border-slate-600 text-slate-300 hover:text-white text-[11px] transition-colors cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                ) : bulkFeedback ? (
                  <span
                    className="text-emerald-400 font-semibold flex items-center gap-1.5"
                    data-testid="admin-drawer-bulk-feedback"
                  >
                    <CheckCircle className="w-3.5 h-3.5" />
                    <span>{bulkFeedback}</span>
                  </span>
                ) : (
                  <span className="text-[11px] text-slate-500">
                    Select rows to bulk update status
                  </span>
                )}
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {filteredLeads.length === 0 ? (
                <div className="text-center py-16 text-slate-400 text-xs space-y-2">
                  <Calendar className="w-8 h-8 text-slate-600 mx-auto mb-2" />
                  <p className="text-sm font-semibold text-slate-300">
                    {hasSearchQuery ? 'No matching leads found' : 'All client enquiries cleared'}
                  </p>
                  <p className="text-slate-500 max-w-sm mx-auto">
                    {hasSearchQuery
                      ? `No leads matched "${searchQuery.trim()}" by ${
                          searchField === 'all' ? 'name, email, or organization' : searchField
                        }.`
                      : 'No client enquiries in this view. New demo requests and project consultations submitted from the site will appear here in real time.'}
                  </p>
                  {(hasSearchQuery || leadPriorityFilter !== 'all' || searchField !== 'all') && (
                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          setSearchField('all');
                          setLeadFilterType('all');
                          setLeadPriorityFilter('all');
                        }}
                        className="px-3 py-1.5 rounded-lg border border-slate-700 hover:border-slate-600 bg-slate-800 text-slate-300 hover:text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Clear Filters</span>
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                filteredLeads.map((lead) => {
                  const cleanPhone = lead.phone ? lead.phone.replace(/\D/g, '') : '';
                  const isSelected = activeSelectedLeadIds.includes(lead.id);
                  const isNewlyArrived = highlightedLeadIds.includes(lead.id);
                  const badge = getDrawerStatusBadgeConfig(lead.status);
                  const leadPriority = normalizeLeadPriority(lead.priority);
                  const priorityStyle = getLeadPriorityConfig(leadPriority);
                  const isSavingPriority = savingPriorityLeadId === lead.id;
                  const isSavedPriority = savedPriorityLeadId === lead.id;
                  const priorityErr = priorityErrorByLeadId[lead.id];
                  return (
                    <div
                      key={lead.id}
                      data-testid={`drawer-lead-row-${lead.id}`}
                      data-priority={leadPriority}
                      className={`enquiry-hover-zoom p-5 rounded-xl bg-slate-950 border text-xs space-y-3 shadow-md ${priorityStyle.cardAccentClass} ${
                        isNewlyArrived
                          ? 'border-emerald-400 ring-2 ring-emerald-400/35 bg-emerald-950/20'
                          : isSelected
                          ? 'border-emerald-500/70 ring-1 ring-emerald-500/30'
                          : 'border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-900 pb-2.5">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() =>
                              setSelectedLeadIds(toggleSelectionId(activeSelectedLeadIds, lead.id))
                            }
                            aria-label={`Select lead ${lead.name} (${lead.id})`}
                            className="w-4 h-4 rounded border-slate-600 bg-slate-900 text-emerald-500 focus:ring-emerald-500 cursor-pointer accent-emerald-500"
                          />
                          <span className="font-mono text-emerald-400 font-bold">{lead.id}</span>
                          <span className="text-slate-600">·</span>
                          <span
                            className={`text-[11px] font-semibold ${
                              lead.type === 'demo_request' ? 'text-amber-400' : 'text-indigo-400'
                            }`}
                          >
                            {lead.caseStudyTitle
                              ? 'Case Study Consultation'
                              : lead.type === 'demo_request'
                              ? 'Campus Demo Request'
                              : 'Consultation Enquiry'}
                          </span>
                          <span
                            data-testid={`lead-priority-badge-${lead.id}`}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase tracking-wide ${priorityStyle.badgeClass}`}
                          >
                            <Flag className="w-2.5 h-2.5" />
                            <span>{priorityStyle.label} Priority</span>
                          </span>
                          {isNewlyArrived && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500 text-slate-950 text-[10px] font-extrabold uppercase tracking-wider">
                              Just Arrived
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <span
                            data-testid={`lead-status-badge-${lead.id}`}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-bold ${badge.badgeClass}`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${badge.dotClass}`} />
                            <span>{badge.label}</span>
                          </span>

                          <select
                            value={lead.status}
                            onChange={(e) =>
                              onUpdateStatus(lead.id, e.target.value as EnquirySubmission['status'], lead)
                            }
                            aria-label={`Status for lead ${lead.name}`}
                            className="px-2.5 py-1 rounded bg-slate-900 border border-slate-700 text-slate-200 text-[11px] focus:outline-none cursor-pointer"
                          >
                            {LEAD_STATUS_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                Set: {opt.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {/* Interactive Visual Priority Tagging Bar (Persisted to Firestore) */}
                      <div
                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-900/60 border border-slate-800/80"
                        role="group"
                        aria-label={`Priority tag for ${lead.name}`}
                      >
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-400 font-medium">
                          <Flag className="w-3.5 h-3.5 text-slate-400" />
                          <span>Lead Priority:</span>
                          {isSavingPriority && (
                            <span className="text-[10px] text-slate-400 inline-flex items-center gap-1 ml-1">
                              <RefreshCw className="w-2.5 h-2.5 animate-spin text-emerald-400" />
                              Saving...
                            </span>
                          )}
                          {!isSavingPriority && isSavedPriority && (
                            <span className="text-[10px] text-emerald-400 font-semibold inline-flex items-center gap-1 ml-1">
                              <Check className="w-3 h-3" />
                              Saved
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {LEAD_PRIORITY_LIST.map((option) => {
                            const cfg = getLeadPriorityConfig(option);
                            const isActive = leadPriority === option;
                            return (
                              <button
                                key={option}
                                type="button"
                                disabled={isSavingPriority}
                                aria-pressed={isActive}
                                aria-label={`Set ${lead.name} priority to ${cfg.label}`}
                                data-testid={`drawer-lead-priority-${lead.id}-${option}`}
                                onClick={() => handleToggleLeadPriority(lead, option)}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] transition-all cursor-pointer disabled:opacity-60 ${
                                  isActive
                                    ? cfg.activeButtonClass
                                    : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:text-white hover:border-slate-700'
                                }`}
                              >
                                <span className={`w-1.5 h-1.5 rounded-full ${cfg.dotClass}`} />
                                <span>{cfg.label}</span>
                              </button>
                            );
                          })}
                        </div>

                        {priorityErr && (
                          <div className="w-full text-[11px] text-rose-400 pt-1">
                            {priorityErr}
                          </div>
                        )}
                      </div>

                      {/* Contact Credentials */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-slate-300">
                        <div>
                          <span className="text-slate-400">Prospect:</span>{' '}
                          <strong className="text-white font-bold">
                            {renderHighlightedText(
                              lead.name,
                              searchField === 'all' || searchField === 'name'
                            )}
                          </strong>
                        </div>
                        <div>
                          <span className="text-slate-400">College / Org:</span>{' '}
                          <strong className="text-white font-bold">
                            {renderHighlightedText(lead.organization, searchField === 'all')}
                          </strong>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Phone className="w-3.5 h-3.5 text-emerald-400" />
                          <span className="text-white font-mono">{lead.phone}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Mail className="w-3.5 h-3.5 text-cyan-400" />
                          <span className="text-slate-200 truncate">
                            {renderHighlightedText(
                              lead.email,
                              searchField === 'all' || searchField === 'email'
                            )}
                          </span>
                        </div>
                      </div>

                      {/* Service Request & Message */}
                      <div className="p-3 rounded-lg bg-slate-900/70 border border-slate-800 text-slate-200 space-y-1">
                        <div>
                          <span className="text-slate-400">Service:</span>{' '}
                          <span className="text-emerald-400 font-bold">{lead.serviceName}</span>
                        </div>
                        {lead.caseStudyTitle && (
                          <div className="text-[11px] text-slate-300">
                            <span className="text-slate-400">Case Reference:</span>{' '}
                            <span className="font-semibold text-white">{lead.caseStudyTitle}</span>
                          </div>
                        )}
                        {(lead.institutionType || lead.projectScale) && (
                          <div className="text-[11px] text-slate-300">
                            <span className="text-slate-400">Profile &amp; Scope:</span>{' '}
                            <span>
                              {[lead.institutionType, lead.projectScale].filter(Boolean).join(' · ')}
                            </span>
                          </div>
                        )}
                        {lead.preferredDate && (
                          <div className="text-xs text-amber-300">
                            Preferred Slot: <strong>{formatCalendarDate(lead.preferredDate)}</strong>
                            {lead.preferredTime ? ` (${lead.preferredTime})` : ''}
                          </div>
                        )}
                        {lead.message && (
                          <div className="pt-1 text-slate-300 italic text-[11px] leading-relaxed">
                            &ldquo;{lead.message}&rdquo;
                          </div>
                        )}
                      </div>

                      {/* Direct Connect Action Buttons */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-900">
                        <span className="text-[10px] text-slate-400 tabular-nums">
                          Logged: {formatRealTimeDateTime(lead.createdAt)} ·{' '}
                          <span className="text-emerald-400 font-semibold">
                            {formatRelativeTime(lead.createdAt, nowMs)}
                          </span>
                        </span>

                        <div className="flex items-center gap-2">
                          {/* Direct Phone Call */}
                          <a
                            href={`tel:${lead.phone}`}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-semibold text-[11px] transition-colors"
                          >
                            <Phone className="w-3 h-3 text-emerald-400" />
                            <span>Call</span>
                          </a>

                          {/* Direct WhatsApp Connect */}
                          <a
                            href={`https://wa.me/${cleanPhone}?text=Hello%20${encodeURIComponent(
                              lead.name
                            )},%20this%20is%20Dhanexa%20Technologies%20Team%20regarding%20your%20inquiry%20(${lead.id})%20for%20${encodeURIComponent(
                              lead.serviceName
                            )}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-[11px] transition-colors shadow-sm"
                          >
                            <MessageSquare className="w-3 h-3" />
                            <span>WhatsApp</span>
                          </a>

                          {/* Template-Powered Send Email Button */}
                          <button
                            type="button"
                            data-testid={`drawer-send-email-${lead.id}`}
                            onClick={() => openLeadEmailComposer(lead)}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-[11px] transition-colors cursor-pointer"
                          >
                            <Send className="w-3 h-3" />
                            <span>Send Email</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </>
        )}

        {/* Tab 2: Registered User Accounts & Login History */}
        {activeTab === 'users' && canViewUsers && (
          <div className="flex-1 overflow-y-auto p-6 space-y-4">
            {/* Search Input */}
            <div className="flex items-center gap-2 mb-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={userSearchQuery}
                  onChange={(e) => setUserSearchQuery(e.target.value)}
                  placeholder="Search user by name, email, organization, or phone..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white text-xs placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                />
              </div>
              {userSearchQuery && (
                <button
                  onClick={() => setUserSearchQuery('')}
                  className="text-xs text-slate-400 hover:text-white px-2 cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>

            {usersLoading ? (
              <div className="text-center py-12 text-slate-400 text-xs flex items-center justify-center gap-2">
                <RefreshCw className="w-4 h-4 animate-spin text-emerald-400" />
                <span>Loading user accounts from Firestore...</span>
              </div>
            ) : filteredUsers.length === 0 ? (
              <div className="text-center py-16 text-slate-400 text-xs">
                <Users className="w-8 h-8 text-slate-600 mx-auto mb-2" />
                <p>No user accounts recorded in Firestore yet.</p>
                <p className="text-[11px] text-slate-500 mt-1">
                  Users who sign in with Google or create an account will automatically be catalogued here with login timestamps.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredUsers.map((usr) => (
                  <div
                    key={usr.uid}
                    className="p-4 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 transition-all text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="flex items-start gap-3">
                      {toSafeMediaUrl(usr.photoURL) ? (
                        <img
                          src={toSafeMediaUrl(usr.photoURL)!}
                          alt={usr.displayName}
                          referrerPolicy="no-referrer"
                          className="w-10 h-10 rounded-full object-cover border border-slate-700"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-full bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400 font-bold text-sm shrink-0">
                          {(usr.displayName || usr.email || 'U')[0].toUpperCase()}
                        </div>
                      )}

                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-white text-sm">{usr.displayName || 'Dhanexa User'}</span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-800 text-slate-300">
                            Client User
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-400 mt-1">
                          <span className="flex items-center gap-1">
                            <Mail className="w-3 h-3 text-slate-500" />
                            <span>{usr.email}</span>
                          </span>
                          {usr.phone && (
                            <span className="flex items-center gap-1">
                              <Phone className="w-3 h-3 text-slate-500" />
                              <span>{usr.phone}</span>
                            </span>
                          )}
                          {usr.organization && (
                            <span className="flex items-center gap-1">
                              <Building2 className="w-3 h-3 text-slate-500" />
                              <span>{usr.organization}</span>
                            </span>
                          )}
                        </div>

                        <div className="text-[10px] text-slate-500 mt-1.5 flex items-center gap-2 tabular-nums">
                          <Clock className="w-3 h-3" />
                          <span>
                            Last login: {formatRealTimeDateTime(usr.lastLoginAt || usr.createdAt)} ·{' '}
                            <span className="text-emerald-400 font-semibold">
                              {formatRelativeTime(usr.lastLoginAt || usr.createdAt, nowMs)}
                            </span>
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 self-start sm:self-center shrink-0">
                      <button
                        onClick={() => copyToClipboard(usr.email, usr.uid)}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-300 hover:text-white text-[11px] flex items-center gap-1 transition-colors cursor-pointer"
                        title="Copy Email"
                      >
                        {copiedId === usr.uid ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedId === usr.uid ? 'Copied' : 'Copy'}</span>
                      </button>

                      <a
                        href={`mailto:${usr.email}`}
                        className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-[11px] flex items-center gap-1.5 transition-colors"
                      >
                        <Mail className="w-3 h-3" />
                        <span>Email User</span>
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tab 3: Partner & Collaboration Applications */}
        {activeTab === 'partners' && (
          <>
            {renderStatusSummaryRow()}

            {/* Select All & Bulk Actions Menu for Partners */}
            {filteredPartners.length > 0 && (
              <div className="px-6 py-2.5 bg-slate-900/90 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
                <label className="inline-flex items-center gap-2 text-slate-300 font-medium cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={allVisiblePartnersSelected}
                    onChange={() =>
                      setSelectedPartnerIds(
                        toggleSelectAllIds(activeSelectedPartnerIds, visiblePartnerIds)
                      )
                    }
                    aria-label="Select all visible partner submissions"
                    data-testid="admin-drawer-select-all-partners"
                    className="w-4 h-4 rounded border-slate-600 bg-slate-950 text-emerald-500 focus:ring-emerald-500 cursor-pointer accent-emerald-500"
                  />
                  <span>
                    Select all visible ({filteredPartners.length})
                  </span>
                </label>

                {activeSelectedPartnerIds.length > 0 ? (
                  <div
                    className="flex flex-wrap items-center gap-2"
                    data-testid="admin-drawer-bulk-actions"
                    role="region"
                    aria-label="Bulk actions for selected partner submissions"
                  >
                    <span className="text-indigo-400 font-bold">
                      {activeSelectedPartnerIds.length}{' '}
                      {activeSelectedPartnerIds.length === 1 ? 'partner' : 'partners'} selected
                    </span>
                    <select
                      value={bulkPartnerStatus}
                      onChange={(e) =>
                        setBulkPartnerStatus(e.target.value as PartnerSubmission['status'])
                      }
                      aria-label="Bulk status target for selected partner submissions"
                      data-testid="admin-drawer-bulk-status-select"
                      className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-700 text-slate-100 text-[11px] focus:outline-none focus:border-emerald-500 cursor-pointer"
                    >
                      {PARTNER_STATUS_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          Set Status: {opt.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={handleApplyBulkPartnerStatus}
                      disabled={!onUpdatePartnerStatus}
                      data-testid="admin-drawer-bulk-apply"
                      className="px-3 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-bold text-[11px] transition-colors cursor-pointer"
                    >
                      Apply Status
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedPartnerIds([])}
                      data-testid="admin-drawer-bulk-clear"
                      className="px-2 py-1 rounded-lg border border-slate-700 hover:border-slate-600 text-slate-300 hover:text-white text-[11px] transition-colors cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                ) : bulkFeedback ? (
                  <span
                    className="text-emerald-400 font-semibold flex items-center gap-1.5"
                    data-testid="admin-drawer-bulk-feedback"
                  >
                    <CheckCircle className="w-3.5 h-3.5" />
                    <span>{bulkFeedback}</span>
                  </span>
                ) : (
                  <span className="text-[11px] text-slate-500">
                    Select rows to bulk update status
                  </span>
                )}
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {effectivePartners.length > 0 && onClearPartners && (
                <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                  <span className="text-xs text-slate-400">
                    {hasSearchQuery
                      ? `Showing ${filteredPartners.length} of ${effectivePartners.length} applications`
                      : `Total applications: ${effectivePartners.length}`}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPendingClearScope('partners')}
                    className="px-2.5 py-1 rounded-md bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 hover:text-rose-300 flex items-center gap-1 text-[11px] font-semibold transition-colors cursor-pointer border border-rose-500/20"
                    title="Permanently clear all partner records from Firebase"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Clear All Applications ({effectivePartners.length})</span>
                  </button>
                </div>
              )}
              {filteredPartners.length === 0 ? (
                <div className="text-center py-16 text-slate-400 text-xs space-y-2">
                  <HeartHandshake className="w-8 h-8 text-slate-600 mx-auto mb-2" />
                  <p className="text-sm font-semibold text-slate-300">
                    {hasSearchQuery ? 'No matching partner applications' : 'All partner applications cleared'}
                  </p>
                  <p className="text-slate-500 max-w-sm mx-auto">
                    {hasSearchQuery
                      ? `No partner submissions matched "${searchQuery.trim()}" by name, email, or organization.`
                      : 'No applications recorded. Collaborative proposals submitted through the Partner Portal will automatically arrive here.'}
                  </p>
                  {hasSearchQuery && (
                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          setPartnerCategoryFilter('all');
                        }}
                        className="px-3 py-1.5 rounded-lg border border-slate-700 hover:border-slate-600 bg-slate-800 text-slate-300 hover:text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Clear Search Filter</span>
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                filteredPartners.map((p) => {
                  const isSelected = activeSelectedPartnerIds.includes(p.id);
                  const isNewlyArrived = highlightedPartnerIds.includes(p.id);
                  const badge = getDrawerStatusBadgeConfig(p.status);
                  return (
                    <div
                      key={p.id}
                      data-testid={`drawer-partner-row-${p.id}`}
                      className={`enquiry-hover-zoom p-5 rounded-xl bg-slate-950 border text-xs space-y-3 ${
                        isNewlyArrived
                          ? 'border-indigo-400 ring-2 ring-indigo-400/35 bg-indigo-950/20'
                          : isSelected
                          ? 'border-indigo-500/70 ring-1 ring-indigo-500/30'
                          : 'border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-900 pb-2">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() =>
                              setSelectedPartnerIds(toggleSelectionId(activeSelectedPartnerIds, p.id))
                            }
                            aria-label={`Select partner ${p.fullName} (${p.id})`}
                            className="w-4 h-4 rounded border-slate-600 bg-slate-900 text-emerald-500 focus:ring-emerald-500 cursor-pointer accent-emerald-500"
                          />
                          <span className="font-mono text-indigo-400 font-bold">{p.id}</span>
                          <span className="text-slate-600">·</span>
                          <span className="text-slate-400 capitalize">{p.category.replace(/_/g, ' ')}</span>
                          {isNewlyArrived && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-500 text-white text-[10px] font-extrabold uppercase tracking-wider">
                              Just Arrived
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <span
                            data-testid={`partner-status-badge-${p.id}`}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-bold ${badge.badgeClass}`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${badge.dotClass}`} />
                            <span>{badge.label}</span>
                          </span>

                          {onUpdatePartnerStatus && (
                            <select
                              value={p.status}
                              onChange={(e) =>
                                onUpdatePartnerStatus(p.id, e.target.value as PartnerSubmission['status'])
                              }
                              aria-label={`Status for partner ${p.fullName}`}
                              className="px-2.5 py-1 rounded bg-slate-900 border border-slate-700 text-slate-200 text-[11px] focus:outline-none cursor-pointer"
                            >
                              {PARTNER_STATUS_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  Set: {opt.label}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-slate-300">
                        <div>Applicant: <strong className="text-white">{p.fullName}</strong></div>
                        <div>Org: <strong className="text-white">{p.organization}</strong></div>
                        <div>Phone: <strong className="text-white">{p.phone}</strong></div>
                        <div>Email: <strong className="text-white">{p.email}</strong></div>
                      </div>

                      <div className="p-3 rounded-lg bg-slate-900/60 border border-slate-800 text-slate-300 leading-relaxed">
                        &ldquo;{p.collaborationProposal}&rdquo;
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-900">
                        <span className="text-[10px] text-slate-400 tabular-nums">
                          Submitted: {formatRealTimeDateTime(p.createdAt)} ·{' '}
                          <span className="text-indigo-400 font-semibold">
                            {formatRelativeTime(p.createdAt, nowMs)}
                          </span>
                        </span>
                        <a
                          href={`https://wa.me/${p.phone.replace(/\D/g, '')}?text=Hello%20${encodeURIComponent(p.fullName)},%20this%20is%20Dhanexa%20Technologies`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-[11px] flex items-center gap-1.5"
                        >
                          <MessageSquare className="w-3 h-3" />
                          <span>WhatsApp Connect</span>
                        </a>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </>
        )}

        {/* Tab 4: ERP Simulator */}
        {activeTab === 'erp' && (
          <div className="flex-1 overflow-y-auto p-6 space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                <div className="text-[11px] text-slate-400">Total Enrolled</div>
                <div className="text-xl font-bold text-white mt-0.5">{erpSummary.total}</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-950 border border-emerald-900/40">
                <div className="text-[11px] text-emerald-400">Present</div>
                <div className="text-xl font-bold text-emerald-400 mt-0.5">{erpSummary.presentCount}</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-950 border border-rose-900/40">
                <div className="text-[11px] text-rose-400">Absent</div>
                <div className="text-xl font-bold text-rose-400 mt-0.5">{erpSummary.absentCount}</div>
              </div>
              <div className="p-3 rounded-xl bg-slate-950 border border-rose-900/40 bg-rose-950/20">
                <div className="text-[11px] text-rose-300">&lt; 75% Debarment Risk</div>
                <div className="text-xl font-bold text-rose-400 mt-0.5">{erpSummary.belowThresholdCount}</div>
              </div>
            </div>

            <ResponsiveTableWrapper
              ariaLabel="Student attendance records table"
              className="rounded-xl bg-slate-950 border border-slate-800 overflow-hidden"
            >
              <table className="w-full min-w-[540px] text-left text-xs text-slate-300">
                <thead className="bg-slate-900/90 text-[10px] uppercase tracking-wider text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="px-3.5 py-2.5 whitespace-nowrap">Roll &amp; Name</th>
                    <th className="px-3.5 py-2.5 whitespace-nowrap">Dept</th>
                    <th className="px-3.5 py-2.5 whitespace-nowrap">Attendance</th>
                    <th className="px-3.5 py-2.5 whitespace-nowrap">Status</th>
                    <th className="px-3.5 py-2.5 text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 font-normal">
                  {filteredErpStudents.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-900/50">
                      <td className="px-3.5 py-2.5">
                        <div className="font-semibold text-white">{s.name}</div>
                        <div className="text-[10px] text-slate-500">{s.rollNo}</div>
                      </td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap">{s.department}</td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap">
                        <span className={`font-bold ${s.attendanceRate < 75 ? 'text-rose-400' : 'text-emerald-400'}`}>
                          {s.attendanceRate}%
                        </span>
                      </td>
                      <td className="px-3.5 py-2.5 capitalize whitespace-nowrap">{s.status}</td>
                      <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => toggleErpStudentStatus(s.id, 'present')}
                            className="px-2 py-0.5 rounded bg-emerald-950 text-emerald-400 border border-emerald-800/40 text-[10px] font-bold"
                          >
                            P
                          </button>
                          <button
                            onClick={() => toggleErpStudentStatus(s.id, 'absent')}
                            className="px-2 py-0.5 rounded bg-rose-950 text-rose-400 border border-rose-800/40 text-[10px] font-bold"
                          >
                            A
                          </button>
                          <button
                            onClick={() => toggleErpStudentStatus(s.id, 'late')}
                            className="px-2 py-0.5 rounded bg-amber-950 text-amber-400 border border-amber-800/40 text-[10px] font-bold"
                          >
                            L
                          </button>
                          <button
                            onClick={() => handleSendErpParentAlert(s)}
                            className="p-1 rounded bg-slate-800 text-indigo-300 ml-1"
                            title="Simulate WhatsApp Alert"
                            aria-label={`Simulate WhatsApp alert for ${s.name}`}
                          >
                            <MessageSquare className="w-3 h-3" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ResponsiveTableWrapper>

            {erpAlertLog.length > 0 && (
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                <div className="text-xs font-bold text-emerald-400">Recent Dispatched Alerts:</div>
                {erpAlertLog.map((log) => (
                  <div key={log.id} className="text-[11px] text-slate-300 bg-slate-900 p-2 rounded border border-slate-800">
                    <span className="text-slate-500 font-mono">[{log.time}]</span> To {log.recipient}: {log.msg}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Footer */}
        <div className="p-4 bg-slate-950 border-t border-slate-800 flex justify-end">
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold text-xs transition-colors cursor-pointer"
          >
            Close Dashboard
          </button>
        </div>

        {/* In-Drawer Send Email Composer Modal */}
        {emailComposerLead && (
          <div
            className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/80 backdrop-blur-xs p-4"
            data-testid="drawer-email-composer-modal"
          >
            <div className="w-full max-w-xl rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden flex flex-col max-h-[90dvh]">
              <div className="px-4 sm:px-5 py-4 bg-slate-950 border-b border-slate-800 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center shrink-0">
                    <Mail className="w-4 h-4 text-indigo-400" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-white truncate">
                      Send Email to {emailComposerLead.name}
                    </h3>
                    <p className="text-[11px] text-slate-400 truncate font-mono">
                      {emailComposerLead.email} · {emailComposerLead.id}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setEmailComposerLead(null)}
                  className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0"
                  aria-label="Close Email Composer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 sm:p-5 overflow-y-auto overscroll-contain space-y-4 text-xs">
                {/* Template Switcher */}
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-slate-300">
                    Choose Pre-defined Email Template:
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {(['new', 'reviewed', 'demo_scheduled'] as EmailTemplateKey[]).map((key) => {
                      const tpl = emailTemplates.templates[key];
                      const active = selectedTemplateKey === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => handleSelectComposerTemplate(key)}
                          className={`px-3 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                            active
                              ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300 font-bold'
                              : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                          }`}
                        >
                          <div className="text-[10px] uppercase tracking-wider opacity-80">
                            {tpl.statusTrigger}
                          </div>
                          <div className="truncate text-[11px]">{tpl.label}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Subject</label>
                  <input
                    type="text"
                    value={composerSubject}
                    onChange={(e) => setComposerSubject(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Message Body</label>
                  <textarea
                    rows={9}
                    value={composerBody}
                    onChange={(e) => setComposerBody(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-white leading-relaxed focus:outline-none focus:border-emerald-500"
                  />
                </div>

                {emailDispatched && (
                  <div className="p-3 rounded-lg bg-emerald-950/50 border border-emerald-500/40 text-emerald-200 flex items-center gap-2">
                    <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>
                      Mail client opened with your customized response and recorded in Admin Activity Log.
                    </span>
                  </div>
                )}
              </div>

              <div className="px-5 py-3.5 bg-slate-950 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard
                      .writeText(`Subject: ${composerSubject}\n\n${composerBody}`)
                      .catch(() => {});
                    setEmailCopied(true);
                    window.setTimeout(() => setEmailCopied(false), 1800);
                  }}
                  className="px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 hover:bg-slate-800 text-slate-200 flex items-center gap-1.5 cursor-pointer"
                >
                  {emailCopied ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{emailCopied ? 'Copied Message' : 'Copy Email'}</span>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEmailComposerLead(null)}
                    className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <a
                    href={buildLeadMailtoUrl(emailComposerLead.email, {
                      subject: composerSubject,
                      body: composerBody,
                    })}
                    onClick={() => {
                      const tplLabel = emailTemplates.templates[selectedTemplateKey].label;
                      onSendLeadEmail?.(emailComposerLead, tplLabel, composerSubject);
                      setEmailDispatched(true);
                    }}
                    className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold flex items-center gap-1.5 transition-colors"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Open Mail &amp; Send</span>
                  </a>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* In-Drawer Permanent Firebase Clear Confirmation Modal */}
        {pendingClearScope && (
          <div
            className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/85 backdrop-blur-xs p-4"
            data-testid="drawer-confirm-purge-modal"
          >
            <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto overscroll-contain rounded-2xl bg-slate-900 border border-rose-500/40 shadow-2xl p-5 sm:p-6 space-y-4">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5 text-rose-400" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">
                    {pendingClearScope === 'all'
                      ? 'Permanently Clear All Leads & Partners?'
                      : pendingClearScope === 'leads'
                      ? 'Permanently Clear All Leads?'
                      : 'Permanently Clear All Partner Applications?'}
                  </h3>
                  <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                    This permanently deletes the selected records from Firebase Firestore so fresh real enquiries start completely clean.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={clearingScope}
                  onClick={() => setPendingClearScope(null)}
                  className="min-h-[40px] px-3.5 py-2 rounded-lg text-xs text-slate-300 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={clearingScope}
                  onClick={async () => {
                    setClearingScope(true);
                    try {
                      if (pendingClearScope === 'all' && onClearAll) {
                        await onClearAll();
                        setLiveLeads([]);
                        setLivePartners([]);
                        setSelectedLeadIds([]);
                        setSelectedPartnerIds([]);
                      } else if (pendingClearScope === 'leads') {
                        await onClearLeads();
                        setLiveLeads([]);
                        setSelectedLeadIds([]);
                      } else if (pendingClearScope === 'partners' && onClearPartners) {
                        await onClearPartners();
                        setLivePartners([]);
                        setSelectedPartnerIds([]);
                      }
                      setPendingClearScope(null);
                    } finally {
                      setClearingScope(false);
                    }
                  }}
                  className="min-h-[40px] px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white font-bold text-xs cursor-pointer"
                >
                  {clearingScope ? 'Deleting from Firebase...' : 'Yes, Delete Permanently'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
