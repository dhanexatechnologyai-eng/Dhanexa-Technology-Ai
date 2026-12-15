import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Briefcase,
  Calendar,
  CheckCircle2,
  FolderKanban,
  HeartHandshake,
  Inbox,
  Megaphone,
  PauseCircle,
  PlayCircle,
  PlusCircle,
  Shield,
  ShieldCheck,
  Sliders,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import {
  AdminActor,
  createAdminLeadInFirestore,
  updateSiteOperationalControls,
} from '../lib/adminService.ts';
import {
  AdminModuleId,
  AnnouncementBannerConfig,
  EnquirySubmission,
  LEAD_STATUS_LIST,
  LeadStatus,
  PartnerSubmission,
  ServiceDetail,
  ServiceId,
  SiteSettings,
} from '../types/index.ts';
import {
  buildAdminManualLead,
  computeAdminCommandMetrics,
  sanitizeAnnouncementBanner,
} from '../utils/adminCommand.ts';
import { sanitizePhoneInput } from '../utils/leadValidation.ts';
import { getLocalDateInputValue } from '../utils/dateTimeSort.ts';
import { SERVICES_DATA } from '../data/servicesData.ts';

interface AdminCommandModalProps {
  isOpen: boolean;
  onClose: () => void;
  leads: EnquirySubmission[];
  partners: PartnerSubmission[];
  services: ServiceDetail[];
  siteSettings: SiteSettings;
  onSiteSettingsUpdated: (next: SiteSettings) => void;
  onAdminLeadCreated: (submission: EnquirySubmission) => void;
  onOpenAdminModule: (moduleId: AdminModuleId) => void;
  onOpenQuickDrawer: (tab: 'leads' | 'partners' | 'users' | 'erp') => void;
}

const LEAD_STATUS_LABELS: Record<LeadStatus, string> = {
  new: 'New',
  contacted: 'Contacted',
  demo_scheduled: 'Demo Scheduled',
  in_discussion: 'In Discussion',
  closed: 'Closed / Deployed',
};

const CTA_SECTION_OPTIONS = [
  { value: '', label: 'No Button' },
  { value: 'erp-demo', label: 'College ERP Demo' },
  { value: 'shristi-ai', label: 'ShristiAI Showcase' },
  { value: 'services', label: 'Services Catalog' },
  { value: 'portfolio', label: 'Case Studies' },
  { value: 'enquiry', label: 'Enquiry Form' },
];

export const AdminCommandModal: React.FC<AdminCommandModalProps> = ({
  isOpen,
  onClose,
  leads,
  partners,
  services,
  siteSettings,
  onSiteSettingsUpdated,
  onAdminLeadCreated,
  onOpenAdminModule,
  onOpenQuickDrawer,
}) => {
  const { user, adminRole } = useAuth();
  const [activeTab, setActiveTab] = useState<'overview' | 'broadcast' | 'quick-lead'>('overview');

  // Broadcast Banner State
  const [bannerEnabled, setBannerEnabled] = useState(false);
  const [bannerMessage, setBannerMessage] = useState('');
  const [bannerVariant, setBannerVariant] = useState<AnnouncementBannerConfig['variant']>('promo');
  const [bannerCtaLabel, setBannerCtaLabel] = useState('Explore ERP');
  const [bannerCtaSection, setBannerCtaSection] = useState('erp-demo');

  // Booking Intake Gate State
  const [bookingsPaused, setBookingsPaused] = useState(false);
  const [bookingsPausedMessage, setBookingsPausedMessage] = useState('');

  const [savingControls, setSavingControls] = useState(false);
  const [controlsFeedback, setControlsFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Quick-Log Lead State
  const availableServices = useMemo(
    () => (services.length > 0 ? services : SERVICES_DATA).filter((s) => !s.deletedAt),
    [services]
  );
  const [leadName, setLeadName] = useState('');
  const [leadPhone, setLeadPhone] = useState('');
  const [leadEmail, setLeadEmail] = useState('');
  const [leadOrg, setLeadOrg] = useState('');
  const [leadServiceId, setLeadServiceId] = useState<ServiceId>('college-erp');
  const [leadType, setLeadType] = useState<'demo_request' | 'general_enquiry'>('demo_request');
  const [leadStatus, setLeadStatus] = useState<LeadStatus>('demo_scheduled');
  const [leadDate, setLeadDate] = useState('');
  const [leadTime, setLeadTime] = useState('11:30 AM - 12:30 PM');
  const [leadMessage, setLeadMessage] = useState('');
  const [leadNotes, setLeadNotes] = useState('');
  const [leadErrors, setLeadErrors] = useState<Record<string, string>>({});
  const [savingLead, setSavingLead] = useState(false);
  const [leadFeedback, setLeadFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const banner = sanitizeAnnouncementBanner(siteSettings.announcementBanner);
    setBannerEnabled(banner.enabled);
    setBannerMessage(banner.message);
    setBannerVariant(banner.variant);
    setBannerCtaLabel(banner.ctaLabel || '');
    setBannerCtaSection(banner.ctaSection || '');
    setBookingsPaused(Boolean(siteSettings.bookingsPaused));
    setBookingsPausedMessage(siteSettings.bookingsPausedMessage || '');
    setControlsFeedback(null);
    setLeadFeedback(null);
    setLeadErrors({});
  }, [isOpen, siteSettings]);

  const metrics = useMemo(
    () => computeAdminCommandMetrics(leads, partners),
    [leads, partners]
  );

  if (!isOpen) return null;

  const actor: AdminActor | null =
    user && adminRole
      ? {
          uid: user.uid,
          email: user.email || 'admin@dhanexatechnologies.site',
          role: adminRole,
        }
      : null;

  const canManageContent = adminRole === 'super_admin' || adminRole === 'content_admin';
  const canManageSales = adminRole === 'super_admin' || adminRole === 'sales_admin';

  const handleSaveOperationalControls = async (override?: {
    banner?: AnnouncementBannerConfig;
    paused?: boolean;
    pausedMsg?: string;
  }) => {
    if (!actor || !canManageContent) {
      setControlsFeedback({
        type: 'error',
        text: 'Requires Super Admin or Content Admin permissions to update live site controls.',
      });
      return;
    }

    const nextBanner =
      override?.banner ||
      sanitizeAnnouncementBanner({
        enabled: bannerEnabled,
        message: bannerMessage,
        variant: bannerVariant,
        ctaLabel: bannerCtaLabel,
        ctaSection: bannerCtaSection,
      });

    if (bannerEnabled && !bannerMessage.trim() && !override) {
      setControlsFeedback({
        type: 'error',
        text: 'Enter a broadcast announcement message before enabling the live banner.',
      });
      return;
    }

    setSavingControls(true);
    setControlsFeedback(null);
    try {
      const updated = await updateSiteOperationalControls(actor, siteSettings, {
        announcementBanner: nextBanner,
        bookingsPaused: override?.paused ?? bookingsPaused,
        bookingsPausedMessage: override?.pausedMsg ?? bookingsPausedMessage,
      });
      onSiteSettingsUpdated(updated);
      setControlsFeedback({
        type: 'success',
        text: 'Live controls synced to Firebase Firestore and applied across the website.',
      });
    } catch (err) {
      setControlsFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to sync operational controls to Firebase.',
      });
    } finally {
      setSavingControls(false);
    }
  };

  const handleQuickLogLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actor || !canManageSales) {
      setLeadFeedback({
        type: 'error',
        text: 'Requires Super Admin or Sales Admin permissions to log CRM leads.',
      });
      return;
    }

    const svc = availableServices.find((s) => s.id === leadServiceId);
    const built = buildAdminManualLead(
      {
        name: leadName,
        phone: leadPhone,
        email: leadEmail,
        organization: leadOrg,
        serviceId: leadServiceId,
        serviceName: svc ? svc.title : 'General Consultation',
        type: leadType,
        status: leadStatus,
        preferredDate: leadDate,
        preferredTime: leadTime,
        message: leadMessage,
        adminNotes: leadNotes,
      },
      { uid: actor.uid, email: actor.email }
    );

    if (!built.valid || !built.submission) {
      setLeadErrors(built.errors);
      return;
    }

    setLeadErrors({});
    setSavingLead(true);
    setLeadFeedback(null);
    try {
      const res = await createAdminLeadInFirestore(actor, built.submission);
      if (res.synced) {
        onAdminLeadCreated({ ...built.submission, syncStatus: 'synced' });
        setLeadFeedback({
          type: 'success',
          text: `Saved ${built.submission.id} to Firebase CRM and logged in audit trail.`,
        });
        setLeadName('');
        setLeadPhone('');
        setLeadEmail('');
        setLeadOrg('');
        setLeadDate('');
        setLeadMessage('');
        setLeadNotes('');
      } else {
        setLeadFeedback({
          type: 'error',
          text: `Firestore write failed (${res.code || 'error'}): ${res.error || 'Check permissions'}`,
        });
      }
    } finally {
      setSavingLead(false);
    }
  };

  const previewBannerClass =
    bannerVariant === 'alert'
      ? 'bg-amber-950/80 border-amber-500/40 text-amber-200'
      : bannerVariant === 'info'
      ? 'bg-indigo-950/80 border-indigo-500/40 text-indigo-200'
      : 'bg-emerald-950/80 border-emerald-500/40 text-emerald-200';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Admin Command Center"
      data-testid="admin-command-modal"
    >
      <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-3xl w-full max-h-[90dvh] overflow-y-auto overscroll-contain shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 z-10 bg-slate-900/95 backdrop-blur-md border-b border-slate-800 px-4 sm:px-6 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center shrink-0">
              <Sliders className="w-5 h-5 text-emerald-400" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-extrabold text-white tracking-tight">
                  Admin Command Center
                </h2>
                <span className="text-[11px] font-semibold text-emerald-400">
                  · Live Firebase Control
                </span>
              </div>
              <p className="text-xs text-slate-400 truncate">
                Real-time site broadcast, booking intake gate, direct CRM lead logging, and instant portal navigation.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0"
            aria-label="Close Admin Command Center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-6 pt-4 border-b border-slate-800 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-t-lg border-b-2 transition-colors flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'overview'
                ? 'border-emerald-400 text-emerald-400 bg-slate-950/60'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Controls &amp; Shortcuts</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('broadcast')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-t-lg border-b-2 transition-colors flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'broadcast'
                ? 'border-emerald-400 text-emerald-400 bg-slate-950/60'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <Megaphone className="w-3.5 h-3.5" />
            <span>Live Site Broadcast</span>
            {siteSettings.announcementBanner?.enabled && (
              <span className="text-[10px] font-bold text-emerald-400">ON</span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('quick-lead')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-t-lg border-b-2 transition-colors flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'quick-lead'
                ? 'border-emerald-400 text-emerald-400 bg-slate-950/60'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <PlusCircle className="w-3.5 h-3.5" />
            <span>Quick-Log Walk-In / Phone Lead</span>
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-6">
          {/* TAB 1: OVERVIEW & OPERATIONAL CONTROLS */}
          {activeTab === 'overview' && (
            <>
              {/* Live Firestore KPI Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800">
                  <div className="text-[11px] font-medium text-slate-400">New Unreviewed Leads</div>
                  <div className="text-2xl font-extrabold text-emerald-400 mt-1 tabular-nums">
                    {metrics.newLeadsCount}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                    {metrics.totalActiveLeads} total active
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800">
                  <div className="text-[11px] font-medium text-slate-400">Open Demo Bookings</div>
                  <div className="text-2xl font-extrabold text-indigo-400 mt-1 tabular-nums">
                    {metrics.demoRequestsCount}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">Live Firestore queue</div>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800">
                  <div className="text-[11px] font-medium text-slate-400">Pending Partners</div>
                  <div className="text-2xl font-extrabold text-amber-400 mt-1 tabular-nums">
                    {metrics.pendingPartnersCount}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                    {metrics.totalActivePartners} total apps
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800">
                  <div className="text-[11px] font-medium text-slate-400">Intake &amp; Broadcast</div>
                  <div className="text-sm font-bold text-white mt-1.5">
                    {siteSettings.bookingsPaused ? 'Bookings Paused' : 'Accepting Leads'}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    Banner: {siteSettings.announcementBanner?.enabled ? 'Live' : 'Off'}
                  </div>
                </div>
              </div>

              {/* Public Intake Gate Control (Firebase-Persisted) */}
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-white flex items-center gap-2">
                      {bookingsPaused ? (
                        <PauseCircle className="w-4 h-4 text-amber-400" />
                      ) : (
                        <PlayCircle className="w-4 h-4 text-emerald-400" />
                      )}
                      <span>Public Demo &amp; Enquiry Intake Gate</span>
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Pause new online form submissions during maintenance or high-capacity slots while keeping phone &amp; WhatsApp helplines visible.
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={savingControls || !canManageContent}
                    onClick={() => setBookingsPaused((prev) => !prev)}
                    className={`px-3.5 py-2 rounded-lg text-xs font-bold border transition-colors cursor-pointer disabled:opacity-50 ${
                      bookingsPaused
                        ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                        : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    }`}
                  >
                    {bookingsPaused ? 'Paused (Click to Resume)' : 'Active (Click to Pause)'}
                  </button>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                    Custom Notice Shown When Paused (optional)
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      maxLength={300}
                      value={bookingsPausedMessage}
                      onChange={(e) => setBookingsPausedMessage(e.target.value)}
                      placeholder="e.g. Demo slots are full for today — please reach us on WhatsApp +91 82801 16812."
                      className="flex-1 px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                    />
                    <button
                      type="button"
                      disabled={savingControls || !canManageContent}
                      onClick={() => handleSaveOperationalControls()}
                      className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      {savingControls ? 'Saving...' : 'Sync to Firebase'}
                    </button>
                  </div>
                </div>

                {controlsFeedback && (
                  <div
                    className={`text-xs px-3 py-2 rounded-lg border flex items-center gap-2 ${
                      controlsFeedback.type === 'success'
                        ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-300'
                        : 'bg-rose-950/50 border-rose-500/40 text-rose-300'
                    }`}
                  >
                    {controlsFeedback.type === 'success' ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                    )}
                    <span>{controlsFeedback.text}</span>
                  </div>
                )}
              </div>

              {/* Quick CRM Drawer Triggers */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2.5">
                  Instant Live CRM Drawer (Stay on Current Page)
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenQuickDrawer('leads');
                    }}
                    className="p-3 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 hover:border-emerald-500/40 text-left transition-colors cursor-pointer"
                  >
                    <Inbox className="w-4 h-4 text-emerald-400 mb-1.5" />
                    <div className="text-xs font-bold text-white">Leads &amp; Demos</div>
                    <div className="text-[11px] text-slate-400">Filter, CSV &amp; Bulk Actions</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenQuickDrawer('partners');
                    }}
                    className="p-3 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 hover:border-indigo-500/40 text-left transition-colors cursor-pointer"
                  >
                    <HeartHandshake className="w-4 h-4 text-indigo-400 mb-1.5" />
                    <div className="text-xs font-bold text-white">Partner Apps</div>
                    <div className="text-[11px] text-slate-400">Review &amp; Shortlist</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenQuickDrawer('users');
                    }}
                    className="p-3 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 hover:border-cyan-500/40 text-left transition-colors cursor-pointer"
                  >
                    <Users className="w-4 h-4 text-cyan-400 mb-1.5" />
                    <div className="text-xs font-bold text-white">Registered Users</div>
                    <div className="text-[11px] text-slate-400">Live Firestore Directory</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenQuickDrawer('erp');
                    }}
                    className="p-3 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 hover:border-amber-500/40 text-left transition-colors cursor-pointer"
                  >
                    <Calendar className="w-4 h-4 text-amber-400 mb-1.5" />
                    <div className="text-xs font-bold text-white">Campus ERP Feed</div>
                    <div className="text-[11px] text-slate-400">Attendance &amp; Alerts</div>
                  </button>
                </div>
              </div>

              {/* Direct Deep Links to Full /admin Modules */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2.5">
                  Jump Directly to Full Admin Portal (/admin)
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {[
                    { id: 'leads' as AdminModuleId, label: 'Leads CRM', icon: Inbox },
                    { id: 'demos' as AdminModuleId, label: 'Demo Schedule', icon: Calendar },
                    { id: 'services' as AdminModuleId, label: 'Services CMS', icon: Briefcase },
                    { id: 'portfolio' as AdminModuleId, label: 'Case Studies CMS', icon: FolderKanban },
                    { id: 'admins' as AdminModuleId, label: 'Officers & Roles', icon: Shield },
                    { id: 'activity-logs' as AdminModuleId, label: 'Audit Trail', icon: Activity },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenAdminModule(item.id);
                        }}
                        className="px-3 py-2.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-xs font-semibold text-slate-200 hover:text-white flex items-center justify-between transition-colors cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          <Icon className="w-3.5 h-3.5 text-emerald-400" />
                          <span>{item.label}</span>
                        </span>
                        <ArrowUpRight className="w-3.5 h-3.5 text-slate-500" />
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {/* TAB 2: LIVE SITE BROADCAST BANNER */}
          {activeTab === 'broadcast' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between p-4 rounded-xl bg-slate-950 border border-slate-800">
                <div>
                  <h3 className="text-sm font-bold text-white">Live Announcement Strip</h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Broadcast an urgent notice, admissions announcement, or limited-time campus rollout offer to every visitor in real time.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setBannerEnabled((prev) => !prev)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                    bannerEnabled
                      ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                      : 'bg-slate-900 text-slate-300 border-slate-700'
                  }`}
                >
                  {bannerEnabled ? 'Enabled' : 'Disabled'}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {(
                  [
                    { id: 'promo', label: 'Emerald Highlight' },
                    { id: 'info', label: 'Indigo Notice' },
                    { id: 'alert', label: 'Amber Priority Alert' },
                  ] as const
                ).map((tone) => (
                  <button
                    key={tone.id}
                    type="button"
                    onClick={() => setBannerVariant(tone.id)}
                    className={`px-3 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                      bannerVariant === tone.id
                        ? 'bg-slate-800 border-emerald-500 text-white'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    {tone.label}
                  </button>
                ))}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-300">
                    Broadcast Message *
                  </label>
                  <span className="text-[11px] text-slate-500 tabular-nums">
                    {bannerMessage.length}/240
                  </span>
                </div>
                <textarea
                  rows={2}
                  maxLength={240}
                  value={bannerMessage}
                  onChange={(e) => setBannerMessage(e.target.value)}
                  placeholder="e.g. 2026 Academic Intake: Book a complimentary on-campus Biometric Face ERP audit in Odisha before June 30."
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Optional Action Link Label
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={bannerCtaLabel}
                    onChange={(e) => setBannerCtaLabel(e.target.value)}
                    placeholder="e.g. Explore ERP"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Target Section on Click
                  </label>
                  <select
                    value={bannerCtaSection}
                    onChange={(e) => setBannerCtaSection(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:border-emerald-500"
                  >
                    {CTA_SECTION_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Live Preview */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-400">Live Visitor Preview</div>
                <div className={`px-4 py-2.5 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${previewBannerClass}`}>
                  <div className="flex items-center gap-2 font-medium">
                    <Megaphone className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {bannerMessage.trim() || 'Your live broadcast announcement will appear here...'}
                    </span>
                  </div>
                  {bannerCtaLabel.trim() && bannerCtaSection && (
                    <span className="font-bold underline underline-offset-2">
                      {bannerCtaLabel.trim()} →
                    </span>
                  )}
                </div>
              </div>

              {controlsFeedback && (
                <div
                  className={`text-xs px-3 py-2 rounded-lg border flex items-center gap-2 ${
                    controlsFeedback.type === 'success'
                      ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-300'
                      : 'bg-rose-950/50 border-rose-500/40 text-rose-300'
                  }`}
                >
                  {controlsFeedback.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{controlsFeedback.text}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                {siteSettings.announcementBanner?.enabled && (
                  <button
                    type="button"
                    disabled={savingControls || !canManageContent}
                    onClick={() => {
                      setBannerEnabled(false);
                      handleSaveOperationalControls({
                        banner: sanitizeAnnouncementBanner({
                          enabled: false,
                          message: bannerMessage,
                          variant: bannerVariant,
                          ctaLabel: bannerCtaLabel,
                          ctaSection: bannerCtaSection,
                        }),
                      });
                    }}
                    className="px-4 py-2 rounded-xl border border-rose-500/40 bg-rose-950/30 text-rose-300 text-xs font-semibold hover:bg-rose-950/60 cursor-pointer disabled:opacity-50"
                  >
                    Turn Off Broadcast
                  </button>
                )}
                <button
                  type="button"
                  disabled={savingControls || !canManageContent}
                  onClick={() => handleSaveOperationalControls()}
                  className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition-colors cursor-pointer disabled:opacity-50"
                >
                  {savingControls ? 'Publishing to Firebase...' : 'Publish Live Broadcast'}
                </button>
              </div>
            </div>
          )}

          {/* TAB 3: QUICK-LOG WALK-IN / PHONE LEAD */}
          {activeTab === 'quick-lead' && (
            <form onSubmit={handleQuickLogLead} className="space-y-4">
              <p className="text-xs text-slate-400">
                Received a direct phone call, WhatsApp message, or campus walk-in inquiry? Log it directly into Firebase CRM with an initial status and assignee.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Client / Principal Name *
                  </label>
                  <input
                    type="text"
                    value={leadName}
                    onChange={(e) => setLeadName(e.target.value)}
                    placeholder="e.g. Dr. Subrat Nayak"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                  {leadErrors.name && <p className="text-[11px] text-rose-400 mt-1">{leadErrors.name}</p>}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Mobile / WhatsApp (10 digits) *
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={leadPhone}
                    onChange={(e) => setLeadPhone(sanitizePhoneInput(e.target.value))}
                    placeholder="10-digit number"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                  {leadErrors.phone && <p className="text-[11px] text-rose-400 mt-1">{leadErrors.phone}</p>}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Email Address *
                  </label>
                  <input
                    type="email"
                    value={leadEmail}
                    onChange={(e) => setLeadEmail(e.target.value)}
                    placeholder="client@institution.edu.in"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                  {leadErrors.email && <p className="text-[11px] text-rose-400 mt-1">{leadErrors.email}</p>}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    College / Organization *
                  </label>
                  <input
                    type="text"
                    value={leadOrg}
                    onChange={(e) => setLeadOrg(e.target.value)}
                    placeholder="e.g. Kalinga College of Engineering"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                  {leadErrors.organization && (
                    <p className="text-[11px] text-rose-400 mt-1">{leadErrors.organization}</p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Service Vertical
                  </label>
                  <select
                    value={leadServiceId}
                    onChange={(e) => setLeadServiceId(e.target.value as ServiceId)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:border-emerald-500"
                  >
                    {availableServices.map((svc) => (
                      <option key={svc.id} value={svc.id}>
                        {svc.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Record Type
                  </label>
                  <select
                    value={leadType}
                    onChange={(e) =>
                      setLeadType(e.target.value as 'demo_request' | 'general_enquiry')
                    }
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:border-emerald-500"
                  >
                    <option value="demo_request">Demo Request</option>
                    <option value="general_enquiry">General Enquiry</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Initial CRM Status
                  </label>
                  <select
                    value={leadStatus}
                    onChange={(e) => setLeadStatus(e.target.value as LeadStatus)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:border-emerald-500"
                  >
                    {LEAD_STATUS_LIST.map((st) => (
                      <option key={st} value={st}>
                        {LEAD_STATUS_LABELS[st]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {leadType === 'demo_request' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Scheduled Demo Date *
                    </label>
                    <input
                      type="date"
                      min={getLocalDateInputValue()}
                      value={leadDate}
                      onChange={(e) => setLeadDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:border-emerald-500"
                    />
                    {leadErrors.preferredDate && (
                      <p className="text-[11px] text-rose-400 mt-1">{leadErrors.preferredDate}</p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Preferred Time Slot
                    </label>
                    <input
                      type="text"
                      value={leadTime}
                      onChange={(e) => setLeadTime(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Client Requirement Summary
                  </label>
                  <textarea
                    rows={2}
                    value={leadMessage}
                    onChange={(e) => setLeadMessage(e.target.value)}
                    placeholder="Summary discussed over phone/WhatsApp..."
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Internal Admin Notes
                  </label>
                  <textarea
                    rows={2}
                    value={leadNotes}
                    onChange={(e) => setLeadNotes(e.target.value)}
                    placeholder="Source, budget range, next follow-up owner..."
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              {leadFeedback && (
                <div
                  className={`text-xs px-3 py-2 rounded-lg border flex items-center gap-2 ${
                    leadFeedback.type === 'success'
                      ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-300'
                      : 'bg-rose-950/50 border-rose-500/40 text-rose-300'
                  }`}
                >
                  {leadFeedback.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{leadFeedback.text}</span>
                </div>
              )}

              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  disabled={savingLead || !canManageSales}
                  className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <PlusCircle className="w-4 h-4" />
                  <span>{savingLead ? 'Logging to Firebase...' : 'Log Lead to Firebase CRM'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
