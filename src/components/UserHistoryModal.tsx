import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Clock,
  Calendar,
  Building,
  Phone,
  Mail,
  ShieldCheck,
  HelpCircle,
  FileCheck2,
  Layers,
  Search,
  Copy,
  Check,
  Download,
  RotateCcw,
  CheckCircle2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { EnquirySubmission, PartnerSubmission } from '../types/index.ts';
import {
  ActivityFilterType,
  ActivityStatusBucket,
  ActivityStatusFilter,
  UserActivityItem,
  buildUserActivityFeed,
  filterActivityFeed,
  filterUserLeads,
  filterUserPartners,
  getServiceFilterOptions,
  getStatusCounts,
  queryUserActivityFeed,
} from '../utils/userHistory.ts';
import { downloadUserHistoryPdf } from '../utils/pdfGenerator.ts';
import {
  SortOrder,
  formatCalendarDate,
  formatRealTimeDateTime,
  formatRelativeTime,
  sortByDateOrder,
} from '../utils/dateTimeSort.ts';
import { SortOrderToggle, useRealTimeTick } from './SortOrderToggle.tsx';

interface UserHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  leads: EnquirySubmission[];
  partners?: PartnerSubmission[];
  onRequestNewDemo: () => void;
  onClearHistory?: () => void;
}

const STATUS_TABS: Array<{
  id: ActivityStatusFilter;
  label: string;
  dotClass: string;
  activeClass: string;
  activeCountClass: string;
}> = [
  {
    id: 'all',
    label: 'All',
    dotClass: 'bg-emerald-400',
    activeClass: 'bg-emerald-500 text-slate-950 border-emerald-400 font-bold shadow-sm',
    activeCountClass: 'bg-black/15 text-slate-950',
  },
  {
    id: 'pending',
    label: 'Pending',
    dotClass: 'bg-amber-400',
    activeClass: 'bg-amber-500 text-slate-950 border-amber-400 font-bold shadow-sm',
    activeCountClass: 'bg-black/15 text-slate-950',
  },
  {
    id: 'in_progress',
    label: 'In Progress',
    dotClass: 'bg-indigo-400',
    activeClass: 'bg-indigo-600 text-white border-indigo-500 font-bold shadow-sm',
    activeCountClass: 'bg-white/20 text-white',
  },
  {
    id: 'completed',
    label: 'Completed',
    dotClass: 'bg-emerald-400',
    activeClass: 'bg-emerald-500 text-slate-950 border-emerald-400 font-bold shadow-sm',
    activeCountClass: 'bg-black/15 text-slate-950',
  },
];

const TYPE_FILTERS: Array<{ id: ActivityFilterType; label: string }> = [
  { id: 'all', label: 'All Types' },
  { id: 'enquiry', label: 'Enquiries' },
  { id: 'demo', label: 'Demos & Cases' },
  { id: 'partner', label: 'Applied Forms' },
];

const STAGE_STEPS: Array<{ key: ActivityStatusBucket; label: string }> = [
  { key: 'pending', label: 'Pending' },
  { key: 'in_progress', label: 'In Progress' },
  { key: 'completed', label: 'Completed' },
];

export const UserHistoryModal: React.FC<UserHistoryModalProps> = ({
  isOpen,
  onClose,
  leads,
  partners = [],
  onRequestNewDemo,
  onClearHistory,
}) => {
  const { user, isAdmin } = useAuth();
  const [statusFilter, setStatusFilter] = useState<ActivityStatusFilter>('all');
  const [typeFilter, setTypeFilter] = useState<ActivityFilterType>('all');
  const [serviceFilter, setServiceFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortOrder, setSortOrder] = useState<SortOrder>('newest');
  const nowMs = useRealTimeTick(30000);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (!copiedId) return;
    const timer = setTimeout(() => setCopiedId(null), 2000);
    return () => clearTimeout(timer);
  }, [copiedId]);

  const userLeads = useMemo(() => filterUserLeads(leads, user), [leads, user]);
  const userPartners = useMemo(() => filterUserPartners(partners, user), [partners, user]);
  const allActivity = useMemo(
    () => buildUserActivityFeed(userLeads, userPartners),
    [userLeads, userPartners]
  );

  const serviceOptions = useMemo(() => getServiceFilterOptions(allActivity), [allActivity]);

  // Compute status counts within the active request-type + service scope so counts match what can be toggled
  const typeScopedActivity = useMemo(() => {
    const byType = filterActivityFeed(allActivity, typeFilter);
    return queryUserActivityFeed(byType, { serviceFilter });
  }, [allActivity, typeFilter, serviceFilter]);

  const statusCounts = useMemo(
    () => getStatusCounts(typeScopedActivity),
    [typeScopedActivity]
  );

  const typeCounts = useMemo(
    () => ({
      all: allActivity.length,
      enquiry: allActivity.filter((a) => a.kind === 'enquiry').length,
      demo: allActivity.filter((a) => a.kind === 'demo').length,
      partner: allActivity.filter((a) => a.kind === 'partner').length,
    }),
    [allActivity]
  );

  const filteredActivity = useMemo(
    () =>
      sortByDateOrder(
        queryUserActivityFeed(allActivity, {
          statusFilter,
          typeFilter,
          serviceFilter,
          searchQuery,
        }),
        (item) => item.createdAt,
        sortOrder
      ),
    [allActivity, statusFilter, typeFilter, serviceFilter, searchQuery, sortOrder]
  );

  const hasActiveFilters =
    statusFilter !== 'all' ||
    typeFilter !== 'all' ||
    serviceFilter !== 'all' ||
    searchQuery.trim().length > 0;

  const resetFilters = () => {
    setStatusFilter('all');
    setTypeFilter('all');
    setServiceFilter('all');
    setSearchQuery('');
  };

  const handleCopyId = async (id: string) => {
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(id);
        copied = true;
      }
    } catch {
      copied = false;
    }

    if (!copied) {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = id;
        textarea.setAttribute('readonly', '');
        textarea.className = 'sr-only';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      } catch {
        // Ignore fallback copy restrictions
      }
    }

    setCopiedId(id);
  };

  if (!isOpen || !user || isAdmin) return null;

  const getStatusBadge = (item: UserActivityItem) => {
    const raw = item.status.toLowerCase();
    if (item.statusBucket === 'completed') {
      const label =
        raw === 'partnered'
          ? 'Completed · Active Partner'
          : raw === 'archived'
          ? 'Completed · Archived'
          : 'Completed';
      return (
        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 inline-flex items-center gap-1">
          <CheckCircle2 className="w-3 h-3" />
          <span>{label}</span>
        </span>
      );
    }
    if (item.statusBucket === 'in_progress') {
      const label =
        raw === 'demo_scheduled'
          ? 'In Progress · Consultation Scheduled'
          : raw === 'shortlisted'
          ? 'In Progress · Shortlisted'
          : raw === 'contacted'
          ? 'In Progress · Contacted'
          : 'In Progress · Specialist Reviewing';
      return (
        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 inline-flex items-center gap-1">
          <span className="w-1.5 h-1.5 rounded-full bg-indigo-400" />
          <span>{label}</span>
        </span>
      );
    }
    return (
      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-400 border border-amber-500/30 inline-flex items-center gap-1">
        <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
        <span>Pending · Awaiting Review</span>
      </span>
    );
  };

  const getKindBadge = (kind: 'enquiry' | 'demo' | 'partner', label: string) => {
    if (kind === 'partner') {
      return (
        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
          {label}
        </span>
      );
    }
    if (kind === 'demo') {
      return (
        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
          {label}
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
        {label}
      </span>
    );
  };

  const activeStageIndex = (bucket: ActivityStatusBucket) =>
    bucket === 'completed' ? 2 : bucket === 'in_progress' ? 1 : 0;

  const activeStatusLabel =
    STATUS_TABS.find((t) => t.id === statusFilter)?.label || 'Matching';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200">
      <div
        className="relative w-full max-w-2xl max-h-[90dvh] flex flex-col rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl overflow-hidden text-slate-100"
        role="dialog"
        aria-modal="true"
        aria-labelledby="user-history-title"
        data-testid="user-history-modal"
      >
        {/* Header */}
        <div className="p-4 sm:p-6 border-b border-slate-800 flex items-center justify-between gap-3 bg-slate-950/60">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400 uppercase tracking-wider mb-1">
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span>User Activity &amp; Records</span>
            </div>
            <h2 id="user-history-title" className="text-lg sm:text-xl font-bold text-white">
              My Submissions &amp; Consultation History
            </h2>
            <p className="text-xs text-slate-400 mt-0.5 truncate">
              {user?.email ? (
                <>
                  Logged in as <span className="text-white font-medium">{user.email}</span>
                </>
              ) : (
                <span>Current browser session activity (sign in to sync across devices)</span>
              )}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
            aria-label="Close My History"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-5">
          {/* Direct Support Hotline Banner */}
          <div className="p-4 rounded-xl bg-emerald-950/30 border border-emerald-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4" />
                <span>Dedicated Institutional Representative Assigned</span>
              </div>
              <p className="text-xs text-slate-300 mt-0.5">
                Need urgent assistance regarding biometric setup, custom software, or quotation?
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <a
                href="https://wa.me/918280116812?text=Hello%20Dhanexa,%20I%20am%20checking%20my%20enquiry%20status"
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 transition-colors"
              >
                <Phone className="w-3 h-3" />
                <span>WhatsApp Us</span>
              </a>
            </div>
          </div>

          {/* Submissions List & Filters */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <FileCheck2 className="w-4 h-4 text-emerald-400" />
                <span>Your Requests &amp; Applied Forms ({allActivity.length})</span>
              </h3>
              <div className="flex items-center gap-3">
                {filteredActivity.length > 0 && (
                  <button
                    type="button"
                    data-testid="export-history-btn"
                    onClick={() =>
                      downloadUserHistoryPdf(
                        filteredActivity,
                        `Dhanexa_Activity_History_${statusFilter}.pdf`,
                        activeStatusLabel,
                        user?.email
                      )
                    }
                    className="text-xs text-slate-300 hover:text-white font-semibold inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 hover:border-slate-700 transition-colors cursor-pointer"
                  >
                    <Download className="w-3 h-3 text-emerald-400" />
                    <span>Export (.pdf)</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onRequestNewDemo();
                  }}
                  className="text-xs text-emerald-400 hover:text-emerald-300 font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <span>+ Request New Demo</span>
                </button>
              </div>
            </div>

            {allActivity.length > 0 && (
              <div className="space-y-3 mb-4">
                {/* Primary Status Filter Tabs */}
                <div
                  role="tablist"
                  aria-label="Filter requests by status"
                  className="grid grid-cols-2 sm:grid-cols-4 gap-2"
                  data-testid="history-status-tabs"
                >
                  {STATUS_TABS.map((tab) => {
                    const isActive = statusFilter === tab.id;
                    const count = statusCounts[tab.id];
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        data-testid={`status-tab-${tab.id}`}
                        onClick={() => setStatusFilter(tab.id)}
                        className={`px-3 py-2 rounded-xl border text-xs flex items-center justify-between gap-2 transition-all cursor-pointer ${
                          isActive
                            ? tab.activeClass
                            : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700 hover:text-white font-semibold'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1.5 truncate">
                          {tab.id !== 'all' && !isActive && (
                            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${tab.dotClass}`} />
                          )}
                          <span className="truncate">{tab.label}</span>
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold shrink-0 ${
                            isActive
                              ? tab.activeCountClass
                              : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Search + Type Filter Controls */}
                <div className="flex flex-col gap-2.5">
                  <div className="relative w-full">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search by reference ID, service, case study, or organization..."
                      aria-label="Search requests and applications"
                      data-testid="history-search-input"
                      className="w-full pl-8 pr-8 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        aria-label="Clear search"
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded text-slate-400 hover:text-white cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {TYPE_FILTERS.map((typeTab) => {
                        const isActive = typeFilter === typeTab.id;
                        return (
                          <button
                            key={typeTab.id}
                            type="button"
                            data-testid={`type-filter-${typeTab.id}`}
                            onClick={() => setTypeFilter(typeTab.id)}
                            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                              isActive
                                ? 'bg-indigo-600 text-white font-bold'
                                : 'bg-slate-950 border border-slate-800 text-slate-400 hover:text-white'
                            }`}
                          >
                            {typeTab.label} ({typeCounts[typeTab.id]})
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 ml-auto">
                      {serviceOptions.length > 0 && (
                        <select
                          value={serviceFilter}
                          onChange={(e) => setServiceFilter(e.target.value)}
                          aria-label="Filter by Dhanexa service track"
                          data-testid="history-service-filter"
                          className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-[11px] text-slate-200 font-semibold focus:outline-none focus:border-emerald-500 max-w-full sm:max-w-[200px]"
                        >
                          <option value="all">All Services ({allActivity.length})</option>
                          {serviceOptions.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              {opt.label} ({opt.count})
                            </option>
                          ))}
                        </select>
                      )}
                      <SortOrderToggle
                        value={sortOrder}
                        onChange={setSortOrder}
                        compact
                        testIdPrefix="history-sort"
                      />
                    </div>
                  </div>
                </div>

                {/* Active filter count indicator */}
                {hasActiveFilters && (
                  <div className="flex items-center justify-between text-[11px] text-slate-400 px-0.5">
                    <span>
                      Showing <span className="text-white font-semibold">{filteredActivity.length}</span> of{' '}
                      {allActivity.length} submissions
                    </span>
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="text-emerald-400 hover:text-emerald-300 font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Reset Filters</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {filteredActivity.length === 0 ? (
              <div
                className="p-8 rounded-xl bg-slate-950 border border-dashed border-slate-800 text-center"
                data-testid="history-empty-state"
              >
                <HelpCircle className="w-8 h-8 text-slate-600 mx-auto mb-2" />
                <p className="text-xs text-slate-300 font-semibold">
                  {allActivity.length === 0
                    ? 'No inquiries or applications submitted under this account yet.'
                    : statusFilter !== 'all' && !searchQuery.trim()
                    ? `No ${activeStatusLabel} requests found.`
                    : 'No requests match your current search or filter criteria.'}
                </p>
                <p className="text-[11px] text-slate-500 mt-1 max-w-sm mx-auto">
                  {allActivity.length === 0
                    ? 'When you submit a project enquiry, request a case consultation, book a College ERP demo, or submit a partnership form, it will appear here with real-time status updates.'
                    : 'Try switching status tabs above or resetting your search and type filters to view all submitted requests.'}
                </p>
                {allActivity.length === 0 ? (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onRequestNewDemo();
                    }}
                    className="mt-4 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer shadow-md"
                  >
                    <Calendar className="w-3.5 h-3.5" />
                    <span>Request Demo / Consultation</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    data-testid="reset-history-filters-btn"
                    onClick={resetFilters}
                    className="mt-4 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer shadow-md"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset Filters</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-3" data-testid="user-activity-list">
                {filteredActivity.map((item) => {
                  const stageIdx = activeStageIndex(item.statusBucket);
                  const isCopied = copiedId === item.id;
                  const whatsappHref = `https://wa.me/918280116812?text=${encodeURIComponent(
                    `Hello Dhanexa, I am following up on ${item.id} (${item.title}).`
                  )}`;

                  return (
                    <div
                      key={item.id}
                      data-testid={`activity-item-${item.id}`}
                      data-status-bucket={item.statusBucket}
                      className="enquiry-hover-zoom p-4 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-emerald-400">{item.id}</span>
                          <button
                            type="button"
                            data-testid={`copy-id-${item.id}`}
                            onClick={() => handleCopyId(item.id)}
                            title="Copy Reference ID"
                            className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 hover:border-slate-700 text-[10px] font-medium text-slate-300 hover:text-white inline-flex items-center gap-1 transition-colors cursor-pointer"
                          >
                            {isCopied ? (
                              <>
                                <Check className="w-2.5 h-2.5 text-emerald-400" />
                                <span className="text-emerald-400">Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-2.5 h-2.5" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                          {getKindBadge(item.kind, item.kindLabel)}
                          <span className="text-[11px] text-slate-400 font-medium tabular-nums">
                            {formatRealTimeDateTime(item.createdAt)} ·{' '}
                            <span className="text-emerald-400 font-semibold">
                              {formatRelativeTime(item.createdAt, nowMs)}
                            </span>
                          </span>
                        </div>
                        {getStatusBadge(item)}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <div className="text-sm font-bold text-white">{item.title}</div>
                        {item.serviceCategory && (
                          <span className="px-2 py-0.5 rounded-md bg-slate-900 border border-slate-800 text-[10px] font-semibold text-slate-300">
                            {item.serviceCategory}
                          </span>
                        )}
                        {item.syncStatus === 'failed' && (
                          <span
                            title={item.syncError || 'Pending cloud retry'}
                            className="px-2 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/30 text-[10px] font-semibold text-amber-300"
                          >
                            Local Saved · Sync Pending
                          </span>
                        )}
                      </div>

                      {item.subtitle && (
                        <div className="text-[11px] text-emerald-400 font-medium mb-1.5 flex items-center gap-1.5">
                          <Layers className="w-3 h-3 shrink-0" />
                          <span>{item.subtitle}</span>
                        </div>
                      )}

                      {item.scope && (
                        <div className="text-[11px] text-slate-400 mb-2">
                          Scope: <span className="text-slate-200 font-medium">{item.scope}</span>
                        </div>
                      )}

                      {item.message && (
                        <p className="text-xs text-slate-300 leading-relaxed bg-slate-900/60 p-2.5 rounded-lg border border-slate-800/80 mb-3">
                          &ldquo;{item.message}&rdquo;
                        </p>
                      )}

                      {/* 3-Stage Request Progress Tracker */}
                      <div className="mb-3 px-2.5 py-2 rounded-lg bg-slate-900/50 border border-slate-800/80">
                        <div className="flex items-center justify-between gap-2">
                          {STAGE_STEPS.map((step, idx) => {
                            const reached = idx <= stageIdx;
                            const isCurrent = idx === stageIdx;
                            const dotColor = !reached
                              ? 'bg-slate-700 border-slate-600'
                              : item.statusBucket === 'pending' && isCurrent
                              ? 'bg-amber-400 border-amber-300'
                              : item.statusBucket === 'in_progress' && isCurrent
                              ? 'bg-indigo-400 border-indigo-300'
                              : 'bg-emerald-400 border-emerald-300';
                            const labelColor = !reached
                              ? 'text-slate-500'
                              : isCurrent
                              ? 'text-white font-bold'
                              : 'text-emerald-400 font-medium';

                            return (
                              <React.Fragment key={step.key}>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <span
                                    className={`w-2 h-2 rounded-full border ${dotColor}`}
                                    aria-hidden="true"
                                  />
                                  <span className={`text-[10px] ${labelColor}`}>{step.label}</span>
                                </div>
                                {idx < STAGE_STEPS.length - 1 && (
                                  <div
                                    className={`flex-1 h-0.5 rounded-full ${
                                      idx < stageIdx ? 'bg-emerald-500/60' : 'bg-slate-800'
                                    }`}
                                    aria-hidden="true"
                                  />
                                )}
                              </React.Fragment>
                            );
                          })}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/70">
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-400">
                          {item.organization && (
                            <span className="flex items-center gap-1">
                              <Building className="w-3 h-3 text-slate-500" />
                              <span>{item.organization}</span>
                            </span>
                          )}
                          {item.phone && (
                            <span className="flex items-center gap-1">
                              <Phone className="w-3 h-3 text-slate-500" />
                              <span>{item.phone}</span>
                            </span>
                          )}
                          {item.email && (
                            <span className="flex items-center gap-1">
                              <Mail className="w-3 h-3 text-slate-500" />
                              <span>{item.email}</span>
                            </span>
                          )}
                          {item.preferredDate && (
                            <span className="flex items-center gap-1 text-emerald-400 font-medium">
                              <Calendar className="w-3 h-3" />
                              <span>
                                Preferred: {formatCalendarDate(item.preferredDate)}
                                {item.preferredTime ? ` (${item.preferredTime})` : ''}
                              </span>
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <a
                            href={whatsappHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2 py-1 rounded-md bg-emerald-500/15 border border-emerald-500/30 hover:bg-emerald-500/25 text-[10px] font-semibold text-emerald-400 inline-flex items-center gap-1 transition-colors"
                          >
                            <Phone className="w-2.5 h-2.5" />
                            <span>Follow Up</span>
                          </a>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-950 border-t border-slate-800 flex items-center justify-between">
          {allActivity.length > 0 && onClearHistory ? (
            <button
              type="button"
              onClick={onClearHistory}
              className="px-3 py-1.5 rounded-lg border border-rose-500/30 bg-rose-950/30 hover:bg-rose-900/40 text-rose-300 font-semibold text-xs transition-colors cursor-pointer"
            >
              Clear Local History
            </button>
          ) : (
            <span />
          )}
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
