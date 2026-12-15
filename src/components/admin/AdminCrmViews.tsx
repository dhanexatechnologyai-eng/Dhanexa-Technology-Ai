import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Download,
  ExternalLink,
  Mail,
  MessageSquare,
  Phone,
  Search,
  Trash2,
  UserCheck,
  Clock,
  ChevronRight,
  Flag,
} from 'lucide-react';
import {
  AdminMember,
  EnquirySubmission,
  LEAD_PRIORITY_LIST,
  LEAD_STATUS_LIST,
  LeadPriority,
  LeadStatus,
  PARTNER_STATUS_LIST,
  PartnerCategory,
  PartnerSubmission,
  ServiceDetail,
} from '../../types/index.ts';
import {
  filterOpenDemoBookings,
  formatLeadsCsv,
  isDemoBookingLead,
} from '../../utils/adminLogic.ts';
import {
  getLeadPriorityConfig,
  normalizeLeadPriority,
} from '../../utils/adminDrawerUtils.ts';
import {
  SortOrder,
  formatCalendarDate,
  formatRealTimeDateTime,
  formatRelativeTime,
  getLocalDateInputValue,
  groupDemoBookingsByDate,
  sortByDateOrder,
  sortDemoBookings,
} from '../../utils/dateTimeSort.ts';
import { SortOrderToggle, useRealTimeTick } from '../SortOrderToggle.tsx';
import { ResponsiveTableWrapper } from '../ResponsiveTableWrapper.tsx';

interface LeadsViewProps {
  leads: EnquirySubmission[];
  services: ServiceDetail[];
  admins: AdminMember[];
  hasMore: boolean;
  onLoadMore: () => void;
  onUpdateLead: (lead: EnquirySubmission, patch: Partial<EnquirySubmission>) => Promise<void>;
  onDeleteLead?: (lead: EnquirySubmission) => Promise<void>;
  onPurgeAllLeads?: () => Promise<number>;
}

const LEAD_STATUS_LABEL: Record<LeadStatus, string> = {
  new: 'New',
  contacted: 'Contacted',
  demo_scheduled: 'Demo Scheduled',
  in_discussion: 'In Discussion',
  closed: 'Closed',
};

export const AdminLeadsView: React.FC<LeadsViewProps> = ({
  leads,
  services,
  admins,
  hasMore,
  onLoadMore,
  onUpdateLead,
  onDeleteLead,
  onPurgeAllLeads,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | LeadStatus>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | LeadPriority>('all');
  const [serviceFilter, setServiceFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | 'general_enquiry' | 'demo_request'>('all');
  const [editingLead, setEditingLead] = useState<EnquirySubmission | null>(null);
  const [notesDraft, setNotesDraft] = useState('');
  const [assignedDraft, setAssignedDraft] = useState('');
  const [followUpDraft, setFollowUpDraft] = useState('');
  const [priorityDraft, setPriorityDraft] = useState<LeadPriority>('medium');
  const [saving, setSaving] = useState(false);
  const [sortOrder, setSortOrder] = useState<SortOrder>('newest');
  const [confirmPurgeOpen, setConfirmPurgeOpen] = useState(false);
  const [purgingAll, setPurgingAll] = useState(false);
  const [purgeError, setPurgeError] = useState<string | null>(null);
  const nowMs = useRealTimeTick(30000);

  const visibleLeads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = leads.filter((l) => {
      if (l.deletedAt) return false;
      if (statusFilter !== 'all' && l.status !== statusFilter) return false;
      if (priorityFilter !== 'all' && normalizeLeadPriority(l.priority) !== priorityFilter) return false;
      if (serviceFilter !== 'all' && l.serviceId !== serviceFilter) return false;
      if (typeFilter !== 'all' && l.type !== typeFilter) return false;
      if (q) {
        const hay = `${l.id} ${l.name} ${l.organization} ${l.email} ${l.phone} ${l.serviceName} ${l.message} ${l.adminNotes || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return sortByDateOrder(filtered, (l) => l.createdAt, sortOrder);
  }, [leads, searchQuery, statusFilter, priorityFilter, serviceFilter, typeFilter, sortOrder]);

  const openEditor = (lead: EnquirySubmission) => {
    setEditingLead(lead);
    setNotesDraft(lead.adminNotes || '');
    setAssignedDraft(lead.assignedToUid || '');
    setFollowUpDraft(lead.followUpDate || '');
    setPriorityDraft(normalizeLeadPriority(lead.priority));
  };

  const handleSaveCrm = async () => {
    if (!editingLead) return;
    setSaving(true);
    try {
      const assignedAdmin = admins.find((a) => a.uid === assignedDraft);
      await onUpdateLead(editingLead, {
        adminNotes: notesDraft,
        assignedToUid: assignedDraft,
        assignedToEmail: assignedAdmin?.email || '',
        followUpDate: followUpDraft,
        priority: priorityDraft,
      });
      setEditingLead(null);
    } finally {
      setSaving(false);
    }
  };

  const handleExportCsv = () => {
    const csv = formatLeadsCsv(visibleLeads);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `dhanexa_leads_${getLocalDateInputValue()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 flex flex-col lg:flex-row gap-3 lg:items-center justify-between">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative flex-1 min-w-[210px]">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, college, phone, ID..."
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:border-emerald-500"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | LeadStatus)}
            aria-label="Filter leads by status"
            className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-200"
          >
            <option value="all">All Statuses</option>
            {LEAD_STATUS_LIST.map((st) => (
              <option key={st} value={st}>
                {LEAD_STATUS_LABEL[st]}
              </option>
            ))}
          </select>

          <select
            value={serviceFilter}
            onChange={(e) => setServiceFilter(e.target.value)}
            aria-label="Filter leads by service"
            className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-200"
          >
            <option value="all">All Services</option>
            {services.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title}
              </option>
            ))}
          </select>

          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as 'all' | LeadPriority)}
            aria-label="Filter leads by priority"
            className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-200"
          >
            <option value="all">All Priorities</option>
            {LEAD_PRIORITY_LIST.map((prio) => (
              <option key={prio} value={prio}>
                {getLeadPriorityConfig(prio).label} Priority
              </option>
            ))}
          </select>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'all' | 'general_enquiry' | 'demo_request')}
            aria-label="Filter leads by request type"
            className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-200"
          >
            <option value="all">All Types</option>
            <option value="general_enquiry">General Enquiry</option>
            <option value="demo_request">Demo Request</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <SortOrderToggle
            value={sortOrder}
            onChange={setSortOrder}
            testIdPrefix="leads-sort"
          />

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={visibleLeads.length === 0}
            className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-xs font-semibold text-white flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-emerald-400" />
            <span>Export CSV ({visibleLeads.length})</span>
          </button>

          {onPurgeAllLeads && (
            <button
              type="button"
              onClick={() => {
                setPurgeError(null);
                setConfirmPurgeOpen(true);
              }}
              data-testid="purge-all-leads-btn"
              className="px-4 py-2 rounded-lg bg-rose-950/60 hover:bg-rose-900/70 border border-rose-500/40 text-xs font-semibold text-rose-200 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              title="Permanently delete all demo/existing leads from Firebase Firestore"
            >
              <Trash2 className="w-3.5 h-3.5 text-rose-400" />
              <span>Clear All Leads (Firebase)</span>
            </button>
          )}
        </div>
      </div>

      {/* Table / Cards */}
      {visibleLeads.length === 0 ? (
        <div className="p-10 rounded-xl bg-slate-900 border border-slate-800 text-center text-xs text-slate-400">
          No matching leads found for the current filters.
        </div>
      ) : (
        <ResponsiveTableWrapper
          ariaLabel="Leads and enquiries table"
          className="rounded-xl bg-slate-900 border border-slate-800 overflow-hidden"
        >
          <table className="w-full min-w-[820px] text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400 bg-slate-950/60">
                <th className="py-3 px-4 font-semibold">Lead &amp; Organization</th>
                <th className="py-3 px-4 font-semibold">Service / Type</th>
                <th className="py-3 px-4 font-semibold">Contact</th>
                <th className="py-3 px-4 font-semibold">Priority</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold">Assigned / Follow-up</th>
                <th className="py-3 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {visibleLeads.map((lead) => {
                const currentPriority = normalizeLeadPriority(lead.priority);
                const priorityStyle = getLeadPriorityConfig(currentPriority);
                return (
                <tr key={lead.id} className="enquiry-row-zoom">
                  <td className="py-3 px-4">
                    <div className="font-bold text-white flex items-center gap-2">
                      <span>{lead.name}</span>
                      <span
                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-bold uppercase ${priorityStyle.badgeClass}`}
                      >
                        <Flag className="w-2.5 h-2.5" />
                        <span>{priorityStyle.label}</span>
                      </span>
                    </div>
                    <div className="text-slate-400">{lead.organization}</div>
                    <div className="text-[11px] font-mono text-slate-400 mt-0.5 tabular-nums flex flex-wrap items-center gap-1.5">
                      <span className="text-slate-500">{lead.id}</span>
                      <span>·</span>
                      <span>{formatRealTimeDateTime(lead.createdAt)}</span>
                      {formatRelativeTime(lead.createdAt, nowMs) && (
                        <span className="text-emerald-400/90 font-sans font-medium">
                          ({formatRelativeTime(lead.createdAt, nowMs)})
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="text-slate-200 font-medium">{lead.serviceName}</div>
                    <div className="text-[11px] text-slate-400">
                      {lead.type === 'demo_request' ? 'Live Demo Request' : 'Project Enquiry'}
                      {lead.caseStudyTitle ? ` · ${lead.caseStudyTitle}` : ''}
                    </div>
                  </td>
                  <td className="py-3 px-4 space-y-0.5">
                    <div className="text-slate-300 font-mono">{lead.phone}</div>
                    <div className="text-slate-400">{lead.email}</div>
                  </td>
                  <td className="py-3 px-4">
                    <div
                      className="inline-flex items-center gap-1"
                      role="group"
                      aria-label={`Priority for ${lead.name}`}
                    >
                      {LEAD_PRIORITY_LIST.map((option) => {
                        const cfg = getLeadPriorityConfig(option);
                        const active = currentPriority === option;
                        return (
                          <button
                            key={option}
                            type="button"
                            aria-pressed={active}
                            aria-label={`Set ${lead.name} priority to ${cfg.label}`}
                            onClick={() => onUpdateLead(lead, { priority: option })}
                            className={`px-2 py-1 rounded-md border text-[11px] transition-colors cursor-pointer ${
                              active
                                ? cfg.activeButtonClass
                                : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-white hover:border-slate-700'
                            }`}
                          >
                            {cfg.shortLabel}
                          </button>
                        );
                      })}
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <select
                      value={lead.status}
                      onChange={(e) =>
                        onUpdateLead(lead, { status: e.target.value as LeadStatus })
                      }
                      aria-label={`Change status for ${lead.name}`}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-emerald-400 font-semibold"
                    >
                      {LEAD_STATUS_LIST.map((st) => (
                        <option key={st} value={st}>
                          {LEAD_STATUS_LABEL[st]}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-3 px-4 text-slate-300">
                    <div>{lead.assignedToEmail || 'Unassigned'}</div>
                    {lead.followUpDate && (
                      <div className="text-[11px] text-amber-400 font-mono tabular-nums">
                        Follow-up: {formatCalendarDate(lead.followUpDate)}
                      </div>
                    )}
                    {lead.adminNotes && (
                      <div className="text-[11px] text-slate-400 truncate max-w-[180px]">
                        Note: {lead.adminNotes}
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditor(lead)}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium cursor-pointer"
                      >
                        CRM Notes
                      </button>
                      {onDeleteLead && (
                        <button
                          type="button"
                          onClick={() => onDeleteLead(lead)}
                          aria-label={`Delete lead ${lead.name}`}
                          className="p-1.5 rounded-lg bg-rose-950/40 hover:bg-rose-900/60 text-rose-300 border border-rose-500/30 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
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
      )}

      {hasMore && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            onClick={onLoadMore}
            className="px-4 py-2 rounded-lg bg-slate-900 border border-slate-700 hover:bg-slate-800 text-xs font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer"
          >
            <span>Load Next Page</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* CRM Edit Modal */}
      {editingLead && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
          <div className="w-full max-w-lg max-h-[90dvh] overflow-y-auto overscroll-contain rounded-2xl bg-slate-900 border border-slate-700 p-4 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-base font-bold text-white">Lead CRM Details</h3>
                <p className="text-xs text-slate-400 truncate">
                  {editingLead.name} · {editingLead.organization}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingLead(null)}
                className="min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0"
              >
                Close
              </button>
            </div>

            <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-300">
              {editingLead.message || 'No message provided.'}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Assign to Admin
                </label>
                <select
                  value={assignedDraft}
                  onChange={(e) => setAssignedDraft(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
                >
                  <option value="">Unassigned</option>
                  {admins
                    .filter((a) => a.active)
                    .map((a) => (
                      <option key={a.uid} value={a.uid}>
                        {a.displayName} ({a.role})
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Follow-up Date
                </label>
                <input
                  type="date"
                  value={followUpDraft}
                  onChange={(e) => setFollowUpDraft(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Lead Priority Tag
              </label>
              <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Lead priority tag">
                {LEAD_PRIORITY_LIST.map((option) => {
                  const cfg = getLeadPriorityConfig(option);
                  const active = priorityDraft === option;
                  return (
                    <button
                      key={option}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setPriorityDraft(option)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs transition-colors cursor-pointer ${
                        active
                          ? cfg.activeButtonClass
                          : 'border-slate-700 bg-slate-950 text-slate-400 hover:text-white'
                      }`}
                    >
                      <span className={`w-2 h-2 rounded-full ${cfg.dotClass}`} />
                      <span>{cfg.label} Priority</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Internal Admin Notes
              </label>
              <textarea
                rows={4}
                value={notesDraft}
                onChange={(e) => setNotesDraft(e.target.value)}
                placeholder="Call outcome, proposal quotation sent, next meeting notes..."
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingLead(null)}
                className="px-4 py-2 rounded-lg text-xs text-slate-300 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveCrm}
                className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs cursor-pointer"
              >
                {saving ? 'Saving...' : 'Save CRM Notes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Permanent Purge All Leads Confirmation Modal */}
      {confirmPurgeOpen && onPurgeAllLeads && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm"
          data-testid="purge-all-leads-modal"
        >
          <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto overscroll-contain rounded-2xl bg-slate-900 border border-rose-500/40 p-5 sm:p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-rose-400" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">
                  Permanently Clear All Leads in Firebase?
                </h3>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                  This will permanently delete every existing test/demo enquiry and demo booking in the Firestore <code className="text-rose-300">leads</code> collection (including any previously archived entries) so only fresh real enquiries appear going forward. Services, Portfolio, and Admin accounts will not be affected.
                </p>
              </div>
            </div>

            {purgeError && (
              <div className="p-2.5 rounded-lg bg-rose-950/60 border border-rose-500/40 text-xs text-rose-200">
                {purgeError}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={purgingAll}
                onClick={() => setConfirmPurgeOpen(false)}
                className="px-4 py-2 rounded-lg text-xs text-slate-300 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={purgingAll}
                data-testid="confirm-purge-all-leads-btn"
                onClick={async () => {
                  setPurgingAll(true);
                  setPurgeError(null);
                  try {
                    await onPurgeAllLeads();
                    setConfirmPurgeOpen(false);
                  } catch (err: unknown) {
                    setPurgeError(
                      err instanceof Error ? err.message : 'Failed to purge leads from Firebase.'
                    );
                  } finally {
                    setPurgingAll(false);
                  }
                }}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white font-bold text-xs cursor-pointer"
              >
                {purgingAll ? 'Deleting from Firebase...' : 'Yes, Permanently Delete All'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

interface DemosViewProps {
  leads: EnquirySubmission[];
  onUpdateLead: (lead: EnquirySubmission, patch: Partial<EnquirySubmission>) => Promise<void>;
}

export const AdminDemosView: React.FC<DemosViewProps> = ({ leads, onUpdateLead }) => {
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('calendar');
  const [sortOrder, setSortOrder] = useState<SortOrder>('newest');
  const nowMs = useRealTimeTick(30000);

  const demoLeads = useMemo(() => {
    const filtered = filterOpenDemoBookings(leads);
    return sortDemoBookings(filtered, sortOrder);
  }, [leads, sortOrder]);

  const closedDemoCount = useMemo(
    () =>
      leads.filter(
        (l) => isDemoBookingLead(l) && String(l.status || '').trim().toLowerCase() === 'closed'
      ).length,
    [leads]
  );

  const groupedByDate = useMemo(
    () => groupDemoBookingsByDate(demoLeads, sortOrder),
    [demoLeads, sortOrder]
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-slate-900 border border-slate-800">
        <div>
          <h3 className="text-sm font-bold text-white">Scheduled Campus &amp; Solution Demos</h3>
          <p className="text-xs text-slate-400">
            {demoLeads.length} active demo {demoLeads.length === 1 ? 'booking' : 'bookings'} · Sorted{' '}
            {sortOrder === 'newest' ? 'newest first (top to bottom)' : 'oldest first (top to bottom)'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:justify-end">
          <SortOrderToggle
            value={sortOrder}
            onChange={setSortOrder}
            testIdPrefix="demos-sort"
          />
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-950 border border-slate-800">
            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                viewMode === 'calendar' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300'
              }`}
            >
              Schedule View
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                viewMode === 'list' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300'
              }`}
            >
              Flat List
            </button>
          </div>
        </div>
      </div>

      {demoLeads.length === 0 ? (
        <div className="p-10 rounded-xl bg-slate-900 border border-slate-800 text-center text-xs text-slate-400">
          {closedDemoCount > 0
            ? 'All demo bookings have been closed. You can review closed records in Leads & Enquiries.'
            : 'No active demo bookings right now.'}
        </div>
      ) : viewMode === 'calendar' ? (
        <div className="space-y-4">
          {groupedByDate.map(([dateKey, items]) => (
            <div key={dateKey} className="rounded-xl bg-slate-900 border border-slate-800 overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-emerald-400">
                  <Calendar className="w-4 h-4 shrink-0" />
                  <span>{formatCalendarDate(dateKey)}</span>
                  {dateKey !== 'Unscheduled Date' && (
                    <span className="text-[11px] font-mono text-slate-500 font-normal">
                      ({dateKey})
                    </span>
                  )}
                </div>
                <span className="text-xs text-slate-400 shrink-0">{items.length} booking(s)</span>
              </div>
              <div className="divide-y divide-slate-800 p-2">
                {items.map((item) => (
                  <div
                    key={item.id}
                    className="enquiry-hover-zoom rounded-lg p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Clock className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                        <span className="font-mono font-semibold text-white">
                          {item.preferredTime || 'Flexible Time'}
                        </span>
                        <span className="text-slate-500">·</span>
                        <span className="text-emerald-400 font-semibold">{item.serviceName}</span>
                      </div>
                      <div className="text-slate-200 font-bold">
                        {item.name} — {item.organization}
                      </div>
                      <div className="text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span>{item.phone}</span>
                        <span>·</span>
                        <span>{item.email}</span>
                        <span>·</span>
                        <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                          Booked: {formatRealTimeDateTime(item.createdAt)}
                          {formatRelativeTime(item.createdAt, nowMs)
                            ? ` (${formatRelativeTime(item.createdAt, nowMs)})`
                            : ''}
                        </span>
                      </div>
                    </div>

                    <select
                      value={item.status}
                      onChange={(e) =>
                        onUpdateLead(item, { status: e.target.value as LeadStatus })
                      }
                      aria-label={`Demo status for ${item.name}`}
                      className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-emerald-400 font-semibold"
                    >
                      {LEAD_STATUS_LIST.map((st) => (
                        <option key={st} value={st}>
                          {LEAD_STATUS_LABEL[st]}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-xl bg-slate-900 border border-slate-800 divide-y divide-slate-800 p-2">
          {demoLeads.map((item) => (
            <div key={item.id} className="enquiry-hover-zoom rounded-lg p-3.5 flex flex-col sm:flex-row justify-between gap-3 text-xs">
              <div className="space-y-1">
                <div className="font-bold text-white">
                  {item.name} ({item.organization})
                </div>
                <div className="text-slate-400">
                  Preferred: <span className="text-emerald-400 font-medium">{item.preferredDate ? formatCalendarDate(item.preferredDate) : 'TBD'}</span> · {item.preferredTime || 'TBD'} · {item.serviceName}
                </div>
                <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                  Booked: {formatRealTimeDateTime(item.createdAt)}
                  {formatRelativeTime(item.createdAt, nowMs)
                    ? ` · ${formatRelativeTime(item.createdAt, nowMs)}`
                    : ''}
                </div>
              </div>
              <select
                value={item.status}
                onChange={(e) =>
                  onUpdateLead(item, { status: e.target.value as LeadStatus })
                }
                aria-label={`Demo status for ${item.name}`}
                className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-emerald-400 font-semibold self-start"
              >
                {LEAD_STATUS_LIST.map((st) => (
                  <option key={st} value={st}>
                    {LEAD_STATUS_LABEL[st]}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

interface PartnersViewProps {
  partners: PartnerSubmission[];
  hasMore: boolean;
  onLoadMore: () => void;
  onUpdatePartner: (partner: PartnerSubmission, patch: Partial<PartnerSubmission>) => Promise<void>;
  onDeletePartner?: (partner: PartnerSubmission) => Promise<void>;
  onPurgeAllPartners?: () => Promise<number>;
}

const PARTNER_CAT_LABELS: Record<PartnerCategory, string> = {
  academic_college: 'Academic ERP Partner',
  enterprise_solution: 'Enterprise Partner',
  ai_nlp_researcher: 'AI & NLP Research',
  engineering_talent: 'Core Engineering Team',
  investor_ecosystem: 'Investor & Ecosystem',
  channel_distributor: 'Channel Distributor',
};

export const AdminPartnersView: React.FC<PartnersViewProps> = ({
  partners,
  hasMore,
  onLoadMore,
  onUpdatePartner,
  onDeletePartner,
  onPurgeAllPartners,
}) => {
  const [categoryFilter, setCategoryFilter] = useState<'all' | PartnerCategory>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | PartnerSubmission['status']>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [noteTarget, setNoteTarget] = useState<PartnerSubmission | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [sortOrder, setSortOrder] = useState<SortOrder>('newest');
  const [confirmPurgePartnersOpen, setConfirmPurgePartnersOpen] = useState(false);
  const [purgingPartners, setPurgingPartners] = useState(false);
  const [purgePartnersError, setPurgePartnersError] = useState<string | null>(null);
  const nowMs = useRealTimeTick(30000);

  const visiblePartners = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = partners.filter((p) => {
      if (p.deletedAt) return false;
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (q) {
        const hay = `${p.fullName} ${p.organization} ${p.city} ${p.email} ${p.collaborationProposal}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return sortByDateOrder(filtered, (p) => p.createdAt, sortOrder);
  }, [partners, categoryFilter, statusFilter, searchQuery, sortOrder]);

  return (
    <div className="space-y-4">
      <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search applicant, org, city..."
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'all' | PartnerCategory)}
            aria-label="Filter partner category"
            className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-200"
          >
            <option value="all">All Categories</option>
            {Object.entries(PARTNER_CAT_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | PartnerSubmission['status'])}
            aria-label="Filter partner status"
            className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-200"
          >
            <option value="all">All Statuses</option>
            {PARTNER_STATUS_LIST.map((s) => (
              <option key={s} value={s}>
                {s.charAt(0).toUpperCase() + s.slice(1)}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <SortOrderToggle
            value={sortOrder}
            onChange={setSortOrder}
            testIdPrefix="partners-sort"
          />

          {onPurgeAllPartners && (
            <button
              type="button"
              onClick={() => {
                setPurgePartnersError(null);
                setConfirmPurgePartnersOpen(true);
              }}
              data-testid="purge-all-partners-btn"
              className="px-3.5 py-2 rounded-lg bg-rose-950/60 hover:bg-rose-900/70 border border-rose-500/40 text-xs font-semibold text-rose-200 flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
              title="Permanently delete all partner applications from Firebase Firestore"
            >
              <Trash2 className="w-3.5 h-3.5 text-rose-400" />
              <span>Clear All Partners (Firebase)</span>
            </button>
          )}
        </div>
      </div>

      {visiblePartners.length === 0 ? (
        <div className="p-10 rounded-xl bg-slate-900 border border-slate-800 text-center text-xs text-slate-400">
          No partner applications match your filter.
        </div>
      ) : (
        <div className="space-y-3">
          {visiblePartners.map((p) => (
            <div
              key={p.id}
              className="enquiry-hover-zoom p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-3 text-xs"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-bold text-white">
                    {p.fullName} · {p.organization}
                  </div>
                  <div className="text-slate-400">
                    {PARTNER_CAT_LABELS[p.category]} · {p.city} · {p.timeline.replace('_', ' ')}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={p.status}
                    onChange={(e) =>
                      onUpdatePartner(p, {
                        status: e.target.value as PartnerSubmission['status'],
                      })
                    }
                    aria-label={`Partner status for ${p.fullName}`}
                    className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-emerald-400 font-semibold"
                  >
                    {PARTNER_STATUS_LIST.map((st) => (
                      <option key={st} value={st}>
                        {st.charAt(0).toUpperCase() + st.slice(1)}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      setNoteTarget(p);
                      setNoteDraft(p.adminNotes || '');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium cursor-pointer"
                  >
                    Notes
                  </button>
                  {onDeletePartner && (
                    <button
                      type="button"
                      onClick={() => onDeletePartner(p)}
                      aria-label={`Delete partner application ${p.fullName}`}
                      className="p-1.5 rounded-lg bg-rose-950/40 hover:bg-rose-900/60 text-rose-300 border border-rose-500/30 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
              <p className="text-slate-300 leading-relaxed">{p.collaborationProposal}</p>
              <div className="flex flex-wrap items-center gap-4 text-slate-400">
                <span className="flex items-center gap-1">
                  <Phone className="w-3.5 h-3.5" /> {p.phone}
                </span>
                <span className="flex items-center gap-1">
                  <Mail className="w-3.5 h-3.5" /> {p.email}
                </span>
                <span className="flex items-center gap-1 font-mono text-[11px] tabular-nums">
                  <Clock className="w-3.5 h-3.5 text-slate-500" />
                  <span>{formatRealTimeDateTime(p.createdAt)}</span>
                  {formatRelativeTime(p.createdAt, nowMs) && (
                    <span className="text-emerald-400/90 font-sans">
                      ({formatRelativeTime(p.createdAt, nowMs)})
                    </span>
                  )}
                </span>
                {p.adminNotes && (
                  <span className="text-amber-300">Note: {p.adminNotes}</span>
                )}
              </div>
            </div>
          ))}
        </div>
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

      {noteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
          <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto overscroll-contain rounded-2xl bg-slate-900 border border-slate-700 p-5 sm:p-6 space-y-4">
            <h3 className="text-sm font-bold text-white">
              Partner Review Notes · {noteTarget.fullName}
            </h3>
            <textarea
              rows={4}
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white"
            />
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setNoteTarget(null)}
                className="min-h-[38px] px-3 py-1.5 text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onUpdatePartner(noteTarget, { adminNotes: noteDraft });
                  setNoteTarget(null);
                }}
                className="min-h-[38px] px-4 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-bold text-xs cursor-pointer"
              >
                Save Notes
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmPurgePartnersOpen && onPurgeAllPartners && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm"
          data-testid="purge-all-partners-modal"
        >
          <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto overscroll-contain rounded-2xl bg-slate-900 border border-rose-500/40 p-5 sm:p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-rose-400" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">
                  Permanently Clear All Partner Applications?
                </h3>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                  This permanently deletes all records in the Firestore <code className="text-rose-300">partners</code> collection so new partner applications start completely fresh.
                </p>
              </div>
            </div>
            {purgePartnersError && (
              <div className="p-2.5 rounded-lg bg-rose-950/60 border border-rose-500/40 text-xs text-rose-200">
                {purgePartnersError}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={purgingPartners}
                onClick={() => setConfirmPurgePartnersOpen(false)}
                className="px-4 py-2 rounded-lg text-xs text-slate-300 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={purgingPartners}
                onClick={async () => {
                  setPurgingPartners(true);
                  setPurgePartnersError(null);
                  try {
                    await onPurgeAllPartners();
                    setConfirmPurgePartnersOpen(false);
                  } catch (err: unknown) {
                    setPurgePartnersError(
                      err instanceof Error ? err.message : 'Failed to purge partners.'
                    );
                  } finally {
                    setPurgingPartners(false);
                  }
                }}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white font-bold text-xs cursor-pointer"
              >
                {purgingPartners ? 'Deleting...' : 'Yes, Delete All Partners'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
