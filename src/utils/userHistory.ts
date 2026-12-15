import { SERVICES_DATA } from '../data/servicesData.ts';
import { EnquirySubmission, PartnerSubmission } from '../types/index.ts';

export type ActivityFilterType = 'all' | 'enquiry' | 'demo' | 'partner';
export type ActivityStatusBucket = 'pending' | 'in_progress' | 'completed';
export type ActivityStatusFilter = 'all' | ActivityStatusBucket;

export interface UserActivityItem {
  id: string;
  createdAt: string;
  kind: 'enquiry' | 'demo' | 'partner';
  kindLabel: string;
  title: string;
  subtitle?: string;
  serviceId?: string;
  serviceCategory?: string;
  organization: string;
  phone: string;
  email: string;
  message: string;
  status: string;
  statusBucket: ActivityStatusBucket;
  preferredDate?: string;
  preferredTime?: string;
  scope?: string;
  syncStatus?: 'synced' | 'pending' | 'failed';
  syncError?: string;
}

export interface ToastItem {
  id: string;
  title: string;
  description: string;
  referenceId: string;
  variant: 'success' | 'info';
}

export interface ActiveUserIdentity {
  uid?: string | null;
  email?: string | null;
}

export const SESSION_HISTORY_STORAGE_KEYS = [
  'dhanexa_leads_v1',
  'dhanexa_partners_v1',
] as const;

export function clearCachedSessionHistory(
  storage?: Pick<Storage, 'removeItem'> | null
): void {
  const target =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined'
      ? window.localStorage
      : null;
  if (!target) return;
  for (const key of SESSION_HISTORY_STORAGE_KEYS) {
    try {
      target.removeItem(key);
    } catch {
      // Ignore storage access restrictions
    }
  }
}

export const SAMPLE_SEEDED_IDS = new Set([
  'DX-DEMO-481920',
  'DX-ENQ-918231',
  'DX-PTR-902418',
  'DX-PTR-771204',
]);

const SERVICE_ALIAS_MAP: Record<string, string> = {
  'college erp': 'college-erp',
  'college_erp': 'college-erp',
  'erp': 'college-erp',
  'college erp & smart attendance': 'college-erp',
  'college erp & attendance system': 'college-erp',
  'ai chatbots': 'ai-chatbots',
  'ai_chatbots': 'ai-chatbots',
  'shristiai': 'ai-chatbots',
  'custom software': 'custom-software',
  'custom_software': 'custom-software',
  'web development': 'web-development',
  'web_development': 'web-development',
  'app development': 'app-development',
  'app_development': 'app-development',
  'digital marketing': 'digital-marketing',
  'digital_marketing': 'digital-marketing',
  'seo': 'seo-optimization',
  'seo optimization': 'seo-optimization',
  'social media': 'social-media',
};

export function resolveLeadServiceMeta(
  serviceId?: string | null,
  serviceName?: string | null
): { id: string; title: string; category: string } {
  const rawId = (serviceId || '').trim();
  const normalizedIdKey = rawId.toLowerCase();
  const normalizedNameKey = (serviceName || '').trim().toLowerCase();

  const mappedId =
    SERVICE_ALIAS_MAP[normalizedIdKey] ||
    SERVICE_ALIAS_MAP[normalizedNameKey] ||
    rawId;

  const matched =
    SERVICES_DATA.find((s) => s.id === mappedId) ||
    SERVICES_DATA.find((s) => s.title.toLowerCase() === normalizedNameKey) ||
    (normalizedIdKey.includes('erp') || normalizedNameKey.includes('erp')
      ? SERVICES_DATA.find((s) => s.id === 'college-erp')
      : undefined);

  if (matched) {
    return {
      id: matched.id,
      title: (serviceName || '').trim() || matched.title,
      category: matched.category,
    };
  }

  return {
    id: mappedId || 'general',
    title: (serviceName || '').trim() || 'General Consultation',
    category: 'Custom Solution',
  };
}

export function getStatusBucket(status: string): ActivityStatusBucket {
  const normalized = (status || '').trim().toLowerCase();
  if (
    normalized === 'closed' ||
    normalized === 'partnered' ||
    normalized === 'archived' ||
    normalized === 'completed'
  ) {
    return 'completed';
  }
  if (
    normalized === 'contacted' ||
    normalized === 'demo_scheduled' ||
    normalized === 'in_discussion' ||
    normalized === 'reviewed' ||
    normalized === 'shortlisted' ||
    normalized === 'in_progress'
  ) {
    return 'in_progress';
  }
  return 'pending';
}

export function mergeRecordsById<T extends { id: string; createdAt: string }>(
  primary: T[],
  secondary: T[]
): T[] {
  const byId = new Map<string, T>();
  for (const item of secondary) {
    if (item?.id) byId.set(item.id, item);
  }
  for (const item of primary) {
    if (item?.id) byId.set(item.id, item);
  }
  return Array.from(byId.values()).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

function belongsToUser(
  record: {
    id: string;
    email?: string;
    userId?: string;
    userEmail?: string;
    deletedAt?: string | null;
  },
  user?: ActiveUserIdentity | null
): boolean {
  if (record.deletedAt) {
    return false;
  }

  // Strictly require an authenticated user session; logged-out visitors must never see history
  const activeUid = user?.uid?.trim();
  if (!activeUid) {
    return false;
  }

  if (SAMPLE_SEEDED_IDS.has(record.id) && !record.userId) {
    return false;
  }

  if (record.userId === activeUid) {
    return true;
  }

  // Never attribute records owned by another UID to the active user
  if (record.userId && record.userId !== 'guest' && record.userId !== activeUid) {
    return false;
  }

  // Only match unowned/guest records when email explicitly matches the signed-in account
  const normalizedUserEmail = user?.email?.trim().toLowerCase();
  if (normalizedUserEmail) {
    if (record.userEmail?.trim().toLowerCase() === normalizedUserEmail) {
      return true;
    }
    if (record.email?.trim().toLowerCase() === normalizedUserEmail) {
      return true;
    }
  }

  return false;
}

export function filterUserLeads(
  leads: EnquirySubmission[],
  user?: ActiveUserIdentity | null
): EnquirySubmission[] {
  return leads.filter((lead) => belongsToUser(lead, user));
}

export function filterUserPartners(
  partners: PartnerSubmission[],
  user?: ActiveUserIdentity | null
): PartnerSubmission[] {
  return partners.filter((partner) => belongsToUser(partner, user));
}

const PARTNER_CATEGORY_LABELS: Record<string, string> = {
  academic_college: 'Academic ERP Partner Application',
  enterprise_solution: 'Enterprise Partner Application',
  ai_nlp_researcher: 'AI & NLP Research Collaboration',
  engineering_talent: 'Core Engineering Team Application',
  investor_ecosystem: 'Investor & Ecosystem Application',
  channel_distributor: 'Hardware & Channel Partner Application',
};

export function buildUserActivityFeed(
  leads: EnquirySubmission[],
  partners: PartnerSubmission[]
): UserActivityItem[] {
  const leadItems: UserActivityItem[] = leads
    .filter((lead) => !lead.deletedAt)
    .map((lead) => {
      const rawType = String(lead.type || '').trim().toLowerCase();
      const isDemo =
        rawType === 'demo_request' ||
        rawType === 'demo' ||
        Boolean(lead.preferredDate && lead.preferredDate.trim().length > 0);
      const serviceMeta = resolveLeadServiceMeta(lead.serviceId, lead.serviceName);
      const scopeParts = [lead.institutionType, lead.projectScale].filter(Boolean);
      return {
        id: lead.id,
        createdAt: lead.createdAt,
        kind: isDemo ? 'demo' : 'enquiry',
        kindLabel: lead.caseStudyTitle
          ? 'Case Consultation'
          : isDemo
          ? 'Demo Request'
          : 'Project Enquiry',
        title: serviceMeta.title,
        subtitle: lead.caseStudyTitle,
        serviceId: serviceMeta.id,
        serviceCategory: serviceMeta.category,
        organization: lead.organization,
        phone: lead.phone,
        email: lead.email,
        message: lead.message,
        status: lead.status,
        statusBucket: getStatusBucket(lead.status),
        preferredDate: lead.preferredDate,
        preferredTime: lead.preferredTime,
        scope: scopeParts.length > 0 ? scopeParts.join(' · ') : undefined,
        syncStatus: lead.syncStatus,
        syncError: lead.syncError,
      };
    });

  const partnerItems: UserActivityItem[] = partners
    .filter((partner) => !partner.deletedAt)
    .map((partner) => ({
      id: partner.id,
      createdAt: partner.createdAt,
      kind: 'partner',
      kindLabel: 'Applied Form',
      title: PARTNER_CATEGORY_LABELS[partner.category] || 'Partner / Team Application',
      subtitle: partner.designation
        ? `${partner.fullName} · ${partner.designation}`
        : partner.fullName,
      serviceId: 'partnership',
      serviceCategory: 'Strategic Partnership',
      organization: partner.organization,
      phone: partner.phone,
      email: partner.email,
      message: partner.collaborationProposal,
      status: partner.status,
      statusBucket: getStatusBucket(partner.status),
      scope: [partner.city, partner.timeline?.replace('_', ' ')].filter(Boolean).join(' · '),
      syncStatus: partner.syncStatus,
      syncError: partner.syncError,
    }));

  return [...leadItems, ...partnerItems].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

export function filterActivityFeed(
  items: UserActivityItem[],
  filter: ActivityFilterType
): UserActivityItem[] {
  if (filter === 'all') return items;
  return items.filter((item) => item.kind === filter);
}

export function getStatusCounts(
  items: UserActivityItem[]
): Record<ActivityStatusFilter, number> {
  const counts: Record<ActivityStatusFilter, number> = {
    all: items.length,
    pending: 0,
    in_progress: 0,
    completed: 0,
  };
  for (const item of items) {
    counts[item.statusBucket] += 1;
  }
  return counts;
}

export function getServiceFilterOptions(
  items: UserActivityItem[]
): Array<{ id: string; label: string; category: string; count: number }> {
  const counts = new Map<string, number>();
  for (const item of items) {
    const key = item.serviceId || 'general';
    counts.set(key, (counts.get(key) || 0) + 1);
  }

  const options: Array<{ id: string; label: string; category: string; count: number }> = [];
  for (const svc of SERVICES_DATA) {
    const count = counts.get(svc.id) || 0;
    if (count > 0) {
      options.push({
        id: svc.id,
        label: svc.title,
        category: svc.category,
        count,
      });
      counts.delete(svc.id);
    }
  }

  const partnerCount = counts.get('partnership') || 0;
  if (partnerCount > 0) {
    options.push({
      id: 'partnership',
      label: 'Partnership & Team Applications',
      category: 'Strategic Partnership',
      count: partnerCount,
    });
    counts.delete('partnership');
  }

  for (const [id, count] of counts.entries()) {
    const sample = items.find((i) => i.serviceId === id);
    options.push({
      id,
      label: sample?.title || id,
      category: sample?.serviceCategory || 'Custom Solution',
      count,
    });
  }

  return options;
}

function matchesServiceFilter(item: UserActivityItem, serviceFilter: string): boolean {
  const raw = serviceFilter.trim().toLowerCase();
  if (!raw || raw === 'all') return true;
  if ((item.serviceId || '').toLowerCase() === raw) return true;
  if ((item.serviceCategory || '').toLowerCase() === raw) return true;
  if (
    (raw === 'college erp' || raw === 'college_erp' || raw === 'college-erp') &&
    (item.serviceId === 'college-erp' ||
      item.title.toLowerCase().includes('college erp') ||
      (item.serviceCategory || '').toLowerCase() === 'educational technology')
  ) {
    return true;
  }
  return item.title.toLowerCase().includes(raw);
}

export function queryUserActivityFeed(
  items: UserActivityItem[],
  options: {
    statusFilter?: ActivityStatusFilter;
    typeFilter?: ActivityFilterType;
    serviceFilter?: string;
    searchQuery?: string;
  } = {}
): UserActivityItem[] {
  const {
    statusFilter = 'all',
    typeFilter = 'all',
    serviceFilter = 'all',
    searchQuery = '',
  } = options;
  const q = searchQuery.trim().toLowerCase();

  return items.filter((item) => {
    if (statusFilter !== 'all' && item.statusBucket !== statusFilter) {
      return false;
    }
    if (typeFilter !== 'all' && item.kind !== typeFilter) {
      return false;
    }
    if (serviceFilter !== 'all' && !matchesServiceFilter(item, serviceFilter)) {
      return false;
    }
    if (q) {
      const haystack = [
        item.id,
        item.title,
        item.subtitle,
        item.kindLabel,
        item.serviceId,
        item.serviceCategory,
        item.organization,
        item.email,
        item.phone,
        item.scope,
        item.message,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) {
        return false;
      }
    }
    return true;
  });
}

export function formatActivityReceipt(item: UserActivityItem): string {
  const stageLabel =
    item.statusBucket === 'completed'
      ? 'Completed'
      : item.statusBucket === 'in_progress'
      ? 'In Progress'
      : 'Pending Review';

  const lines = [
    '=====================================================',
    'DHANEXA TECHNOLOGIES PVT. LTD. - ACTIVITY RECEIPT',
    '=====================================================',
    `Reference ID     : ${item.id}`,
    `Request Type     : ${item.kindLabel}`,
    `Title            : ${item.title}`,
    item.subtitle ? `Detail           : ${item.subtitle}` : '',
    item.scope ? `Scope            : ${item.scope}` : '',
    `Organization     : ${item.organization || 'N/A'}`,
    `Contact Email    : ${item.email || 'N/A'}`,
    `Phone / WhatsApp : ${item.phone || 'N/A'}`,
    item.preferredDate
      ? `Preferred Slot   : ${item.preferredDate}${item.preferredTime ? ` (${item.preferredTime})` : ''}`
      : '',
    `Submitted On     : ${new Date(item.createdAt).toLocaleString()}`,
    `Current Stage    : ${stageLabel} (${item.status})`,
    '',
    'NOTES / PROPOSAL:',
    item.message || 'No additional notes provided.',
    '=====================================================',
    'HQ: 3rd Floor, O-Hub, Chandaka Industrial Estate, SEZ, Patia, Bhubaneswar, Odisha - 751024',
    'Helpline: +91 82801 16812 | Email: info@dhanexatechnologies.site',
    '=====================================================',
  ];

  return lines.filter((line, idx, arr) => !(line === '' && arr[idx - 1] === '')).join('\n');
}

export function formatHistoryExportText(items: UserActivityItem[]): string {
  if (items.length === 0) return '';
  return items.map((item) => formatActivityReceipt(item)).join('\n\n');
}

export function createLeadToast(submission: EnquirySubmission): ToastItem {
  const isDemo = submission.type === 'demo_request';
  const title = submission.caseStudyTitle
    ? 'Case Consultation Scheduled!'
    : isDemo
    ? 'Demo Request Confirmed!'
    : 'Enquiry Submitted Successfully!';

  const description = submission.caseStudyTitle
    ? `${submission.serviceName} (${submission.caseStudyTitle}) has been saved to your activity history.`
    : `${submission.serviceName} for ${submission.organization} has been logged to your activity history.`;

  return {
    id: `toast-${submission.id}-${Date.now()}`,
    title,
    description,
    referenceId: submission.id,
    variant: 'success',
  };
}

export function createPartnerToast(submission: PartnerSubmission): ToastItem {
  return {
    id: `toast-${submission.id}-${Date.now()}`,
    title: 'Application Submitted Successfully!',
    description: `${PARTNER_CATEGORY_LABELS[submission.category] || 'Partnership Application'} for ${submission.organization} is now saved in your activity history.`,
    referenceId: submission.id,
    variant: 'success',
  };
}
