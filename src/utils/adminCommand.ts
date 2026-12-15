import {
  AnnouncementBannerConfig,
  EnquirySubmission,
  LEAD_STATUS_LIST,
  LeadStatus,
  PartnerSubmission,
  ServiceId,
} from '../types/index.ts';
import {
  cleanPhoneNumber,
  extractTenDigitPhone,
  isValidEmail,
} from './leadValidation.ts';
import { isOpenDemoBookingLead } from './adminLogic.ts';

export interface AdminCommandMetrics {
  totalActiveLeads: number;
  newLeadsCount: number;
  demoRequestsCount: number;
  pendingPartnersCount: number;
  totalActivePartners: number;
  urgentAttentionCount: number;
}

export interface AdminQuickLeadInput {
  name: string;
  phone: string;
  email: string;
  organization: string;
  serviceId: ServiceId;
  serviceName: string;
  type: 'general_enquiry' | 'demo_request';
  status: LeadStatus;
  preferredDate?: string;
  preferredTime?: string;
  message?: string;
  adminNotes?: string;
}

export interface AdminQuickLeadBuildResult {
  valid: boolean;
  errors: Record<string, string>;
  submission?: EnquirySubmission;
}

const VALID_BANNER_VARIANTS = new Set<AnnouncementBannerConfig['variant']>([
  'info',
  'promo',
  'alert',
]);

const VALID_CTA_SECTIONS = new Set([
  '',
  'hero',
  'shristi-ai',
  'erp-demo',
  'services',
  'about',
  'portfolio',
  'faq',
  'enquiry',
]);

export function sanitizeAnnouncementBanner(
  input?: Partial<AnnouncementBannerConfig> | null
): AnnouncementBannerConfig {
  const variant =
    input?.variant && VALID_BANNER_VARIANTS.has(input.variant)
      ? input.variant
      : 'promo';
  const message = (input?.message || '').trim().slice(0, 240);
  const ctaLabel = (input?.ctaLabel || '').trim().slice(0, 40);
  const rawSection = (input?.ctaSection || '').trim();
  const ctaSection = VALID_CTA_SECTIONS.has(rawSection) ? rawSection : '';

  return {
    enabled: Boolean(input?.enabled && message.length > 0),
    message,
    variant,
    ctaLabel,
    ctaSection,
  };
}

export function sanitizeBookingsPausedMessage(raw?: string): string {
  return (raw || '').trim().slice(0, 300);
}

export function computeAdminCommandMetrics(
  leads: EnquirySubmission[],
  partners: PartnerSubmission[]
): AdminCommandMetrics {
  const activeLeads = leads.filter((l) => !l.deletedAt);
  const activePartners = partners.filter((p) => !p.deletedAt);

  const newLeadsCount = activeLeads.filter((l) => l.status === 'new').length;
  const demoRequestsCount = activeLeads.filter((l) => isOpenDemoBookingLead(l)).length;
  const pendingPartnersCount = activePartners.filter(
    (p) => p.status === 'new' || p.status === 'reviewed'
  ).length;

  return {
    totalActiveLeads: activeLeads.length,
    newLeadsCount,
    demoRequestsCount,
    pendingPartnersCount,
    totalActivePartners: activePartners.length,
    urgentAttentionCount: newLeadsCount + pendingPartnersCount,
  };
}

export function buildAdminManualLead(
  input: AdminQuickLeadInput,
  actor: { uid: string; email: string }
): AdminQuickLeadBuildResult {
  const errors: Record<string, string> = {};

  if (!input.name || input.name.trim().length < 2) {
    errors.name = 'Client name must be at least 2 characters.';
  }
  if (!extractTenDigitPhone(input.phone)) {
    errors.phone = 'Enter a valid 10-digit mobile number.';
  }
  if (!isValidEmail(input.email)) {
    errors.email = 'Enter a valid email address.';
  }
  if (!input.organization || input.organization.trim().length < 2) {
    errors.organization = 'Institution or company name is required.';
  }
  if (!LEAD_STATUS_LIST.includes(input.status)) {
    errors.status = 'Select a valid CRM status.';
  }
  if (input.type === 'demo_request' && !input.preferredDate) {
    errors.preferredDate = 'Select a preferred demo date.';
  }

  if (Object.keys(errors).length > 0) {
    return { valid: false, errors };
  }

  const now = new Date().toISOString();
  const prefix = input.type === 'demo_request' ? 'DX-ADM-DEMO' : 'DX-ADM-ENQ';
  const id = `${prefix}-${Math.floor(100000 + Math.random() * 900000)}`;

  const submission: EnquirySubmission = {
    id,
    createdAt: now,
    updatedAt: now,
    name: input.name.trim().slice(0, 160),
    phone: cleanPhoneNumber(input.phone),
    email: input.email.trim().slice(0, 200),
    organization: input.organization.trim().slice(0, 200),
    serviceId: (input.serviceId || 'college-erp').trim().slice(0, 80),
    serviceName: (input.serviceName || 'General Consultation').trim().slice(0, 160),
    message: (input.message || '').trim().slice(0, 3000),
    status: input.status,
    type: input.type,
    preferredDate: input.type === 'demo_request' ? (input.preferredDate || '').trim().slice(0, 40) : undefined,
    preferredTime: input.type === 'demo_request' ? (input.preferredTime || '11:30 AM - 12:30 PM').trim().slice(0, 60) : undefined,
    userId: actor.uid,
    userEmail: actor.email,
    adminNotes: (input.adminNotes || 'Logged directly by Admin Command Center.').trim().slice(0, 2000),
    assignedToUid: actor.uid,
    assignedToEmail: actor.email,
  };

  return { valid: true, errors: {}, submission };
}

export interface ServiceEdgeTheme {
  topEdgeGradient: string;
  cornerBracket: string;
  hoverRing: string;
  iconShell: string;
  categoryAccent: string;
  ctaHover: string;
  glowHalo: string;
}

export function getServiceEdgeTheme(iconName: string): ServiceEdgeTheme {
  switch (iconName) {
    case 'GraduationCap':
    case 'Bot':
    case 'Search':
      return {
        topEdgeGradient: 'from-transparent via-emerald-500/80 to-transparent',
        cornerBracket: 'border-emerald-500/55 group-hover:border-emerald-500',
        hoverRing: 'hover:border-emerald-500/50',
        iconShell: 'border-emerald-500/25 group-hover:border-emerald-500/60',
        categoryAccent: 'text-emerald-400',
        ctaHover: 'hover:border-emerald-500/70 hover:bg-emerald-500 hover:text-slate-950',
        glowHalo: 'from-emerald-500/12 via-teal-500/5 to-transparent',
      };
    case 'Cpu':
      return {
        topEdgeGradient: 'from-transparent via-indigo-500/80 to-transparent',
        cornerBracket: 'border-indigo-500/55 group-hover:border-indigo-500',
        hoverRing: 'hover:border-indigo-500/50',
        iconShell: 'border-indigo-500/25 group-hover:border-indigo-500/60',
        categoryAccent: 'text-indigo-400',
        ctaHover: 'hover:border-indigo-500/70 hover:bg-indigo-500 hover:text-white',
        glowHalo: 'from-indigo-500/12 via-violet-500/5 to-transparent',
      };
    case 'Globe':
      return {
        topEdgeGradient: 'from-transparent via-cyan-500/80 to-transparent',
        cornerBracket: 'border-cyan-500/55 group-hover:border-cyan-500',
        hoverRing: 'hover:border-cyan-500/50',
        iconShell: 'border-cyan-500/25 group-hover:border-cyan-500/60',
        categoryAccent: 'text-cyan-400',
        ctaHover: 'hover:border-cyan-500/70 hover:bg-cyan-500 hover:text-slate-950',
        glowHalo: 'from-cyan-500/12 via-sky-500/5 to-transparent',
      };
    case 'Smartphone':
      return {
        topEdgeGradient: 'from-transparent via-amber-500/80 to-transparent',
        cornerBracket: 'border-amber-500/55 group-hover:border-amber-500',
        hoverRing: 'hover:border-amber-500/50',
        iconShell: 'border-amber-500/25 group-hover:border-amber-500/60',
        categoryAccent: 'text-amber-400',
        ctaHover: 'hover:border-amber-500/70 hover:bg-amber-500 hover:text-slate-950',
        glowHalo: 'from-amber-500/12 via-orange-500/5 to-transparent',
      };
    case 'Share2':
      return {
        topEdgeGradient: 'from-transparent via-rose-500/80 to-transparent',
        cornerBracket: 'border-rose-500/55 group-hover:border-rose-500',
        hoverRing: 'hover:border-rose-500/50',
        iconShell: 'border-rose-500/25 group-hover:border-rose-500/60',
        categoryAccent: 'text-rose-400',
        ctaHover: 'hover:border-rose-500/70 hover:bg-rose-500 hover:text-white',
        glowHalo: 'from-rose-500/12 via-pink-500/5 to-transparent',
      };
    case 'TrendingUp':
      return {
        topEdgeGradient: 'from-transparent via-purple-500/80 to-transparent',
        cornerBracket: 'border-purple-500/55 group-hover:border-purple-500',
        hoverRing: 'hover:border-purple-500/50',
        iconShell: 'border-purple-500/25 group-hover:border-purple-500/60',
        categoryAccent: 'text-purple-400',
        ctaHover: 'hover:border-purple-500/70 hover:bg-purple-500 hover:text-white',
        glowHalo: 'from-purple-500/12 via-indigo-500/5 to-transparent',
      };
    default:
      return {
        topEdgeGradient: 'from-transparent via-emerald-500/80 to-transparent',
        cornerBracket: 'border-emerald-500/55 group-hover:border-emerald-500',
        hoverRing: 'hover:border-emerald-500/50',
        iconShell: 'border-emerald-500/25 group-hover:border-emerald-500/60',
        categoryAccent: 'text-emerald-400',
        ctaHover: 'hover:border-emerald-500/70 hover:bg-emerald-500 hover:text-slate-950',
        glowHalo: 'from-emerald-500/12 via-teal-500/5 to-transparent',
      };
  }
}
