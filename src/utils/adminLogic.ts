import {
  AdminMember,
  AdminModuleId,
  AdminRole,
  CaseStudy,
  EmployeeRecord,
  EnquirySubmission,
  LEAD_STATUS_LIST,
  LeadPriority,
  LeadStatus,
  PartnerSubmission,
  ServiceDetail,
  UserProfile,
} from '../types/index.ts';
import { normalizeLeadPriority } from './adminDrawerUtils.ts';
import { sanitizeCsvCell } from './securityUtils.ts';

export const ROLE_PERMISSIONS: Record<AdminRole, AdminModuleId[]> = {
  super_admin: [
    'dashboard',
    'leads',
    'demos',
    'partners',
    'services',
    'portfolio',
    'users',
    'visitors',
    'admins',
    'reports',
    'activity-logs',
    'hr-overview',
    'hr-employees',
    'hr-attendance',
    'hr-leaves',
    'hr-approvals',
    'hr-payroll',
    'hr-notices',
  ],
  sales_admin: [
    'dashboard',
    'leads',
    'demos',
    'partners',
    'users',
    'visitors',
    'reports',
    'activity-logs',
  ],
  content_admin: [
    'dashboard',
    'services',
    'portfolio',
    'visitors',
    'activity-logs',
  ],
  hr_admin: [
    'hr-overview',
    'hr-employees',
    'hr-attendance',
    'hr-leaves',
    'hr-approvals',
    'hr-payroll',
    'hr-notices',
  ],
  // Active Dhanexa employees can work on operational modules (Leads, Demos, Partners, Services, Portfolio, Visitors, Reports)
  // but are strictly excluded from HR management, Customer User Accounts PII, and Admin Users controls.
  employee_staff: [
    'dashboard',
    'leads',
    'demos',
    'partners',
    'services',
    'portfolio',
    'visitors',
    'reports',
    'activity-logs',
  ],
};

export interface EffectiveAuthRoleResult {
  isAdmin: boolean;
  adminRole: AdminRole | null;
  isEmployee: boolean;
}

export function resolveEffectiveAuthRole(params: {
  adminMember?: Pick<AdminMember, 'role' | 'active'> | null;
  employeeProfile?: Pick<EmployeeRecord, 'active'> | null;
}): EffectiveAuthRoleResult {
  const activeAdmin =
    params.adminMember && params.adminMember.active ? params.adminMember : null;
  const isEmployee = Boolean(params.employeeProfile && params.employeeProfile.active);

  if (activeAdmin) {
    return {
      isAdmin: true,
      adminRole: activeAdmin.role,
      isEmployee,
    };
  }

  if (isEmployee) {
    return {
      isAdmin: true,
      adminRole: 'employee_staff',
      isEmployee: true,
    };
  }

  return {
    isAdmin: false,
    adminRole: null,
    isEmployee: false,
  };
}

export function canAccessAdminModule(
  role: AdminRole | null | undefined,
  moduleId: AdminModuleId
): boolean {
  if (!role) return false;
  return ROLE_PERMISSIONS[role]?.includes(moduleId) ?? false;
}

export function canAccessHr(role: AdminRole | null | undefined): boolean {
  return role === 'super_admin' || role === 'hr_admin';
}

export function canManageCrm(role: AdminRole | null | undefined): boolean {
  return role === 'super_admin' || role === 'sales_admin' || role === 'employee_staff';
}

export function canPurgeCollections(role: AdminRole | null | undefined): boolean {
  return role === 'super_admin';
}

export function canEditCatalog(role: AdminRole | null | undefined): boolean {
  return role === 'super_admin' || role === 'content_admin';
}

export function canManageCatalogDestructive(role: AdminRole | null | undefined): boolean {
  return role === 'super_admin' || role === 'content_admin';
}

export function getDefaultAdminModule(role: AdminRole | null | undefined): AdminModuleId {
  if (role === 'hr_admin') return 'hr-overview';
  return 'dashboard';
}

export function canEditUsers(role: AdminRole | null | undefined): boolean {
  return role === 'super_admin';
}

export function canManageAdmins(role: AdminRole | null | undefined): boolean {
  return role === 'super_admin';
}

export function canManageBackups(role: AdminRole | null | undefined): boolean {
  return role === 'super_admin';
}

export function isValidLeadStatus(status: string): status is LeadStatus {
  return (LEAD_STATUS_LIST as string[]).includes(status);
}

export function formatAdminRoleLabel(
  role: AdminRole | null | undefined,
  employeeId?: string | null
): string {
  switch (role) {
    case 'super_admin':
      return 'Super Admin';
    case 'sales_admin':
      return 'Sales Admin';
    case 'content_admin':
      return 'Content Admin';
    case 'hr_admin':
      return 'HR Admin';
    case 'employee_staff': {
      const cleanId = String(employeeId || '').trim();
      return cleanId ? `Employee ID · ${cleanId}` : 'Employee ID';
    }
    default:
      return 'Member';
  }
}

export function formatAdminAccessScope(role: AdminRole | null | undefined): string {
  switch (role) {
    case 'super_admin':
      return 'Full System, RBAC & Data Control';
    case 'sales_admin':
      return 'Leads, Demos, Partners & Users';
    case 'content_admin':
      return 'Services, Portfolio & Visitors';
    case 'hr_admin':
      return 'Employees, Attendance & Leave Management';
    case 'employee_staff':
      return 'Leads, Demos, Partners, Services & Reports (No HR)';
    default:
      return 'Standard Portal Access';
  }
}

export interface PortalAccountUiVisibility {
  showNavbarSignOut: boolean;
  showMyHistory: boolean;
  showRequestDemo: boolean;
  showCustomerFieldsInAccountModal: boolean;
  canOpenUserHistoryModal: boolean;
}

export function getPortalAccountUiVisibility(params: {
  isSignedIn: boolean;
  isAdmin: boolean;
  isEmployee?: boolean;
  userActivityCount: number;
}): PortalAccountUiVisibility {
  const { isSignedIn, isAdmin, isEmployee = false, userActivityCount } = params;
  const isStaffOrAdmin = isAdmin || isEmployee;
  return {
    showNavbarSignOut: false,
    showMyHistory: isStaffOrAdmin ? false : isSignedIn || userActivityCount > 0,
    showRequestDemo: !isStaffOrAdmin,
    showCustomerFieldsInAccountModal: !isStaffOrAdmin,
    canOpenUserHistoryModal: !isStaffOrAdmin,
  };
}

export type LeadSearchField = 'all' | 'name' | 'email';

export function filterDrawerLeads(
  leads: EnquirySubmission[],
  options: {
    searchQuery?: string;
    searchField?: LeadSearchField;
    typeFilter?: 'all' | 'demo_request' | 'general_enquiry';
    priorityFilter?: 'all' | LeadPriority;
  } = {}
): EnquirySubmission[] {
  const query = (options.searchQuery || '').trim().toLowerCase();
  const searchField = options.searchField || 'all';
  const typeFilter = options.typeFilter || 'all';
  const priorityFilter = options.priorityFilter || 'all';

  return leads.filter((lead) => {
    if (typeFilter !== 'all' && lead.type !== typeFilter) {
      return false;
    }
    if (priorityFilter !== 'all' && normalizeLeadPriority(lead.priority) !== priorityFilter) {
      return false;
    }
    if (!query) return true;
    const nameMatch = (lead.name || '').toLowerCase().includes(query);
    const emailMatch = (lead.email || '').toLowerCase().includes(query);
    if (searchField === 'name') return nameMatch;
    if (searchField === 'email') return emailMatch;
    return nameMatch || emailMatch || (lead.organization || '').toLowerCase().includes(query);
  });
}

export function filterDrawerPartners(
  partners: PartnerSubmission[],
  options: {
    searchQuery?: string;
    categoryFilter?: 'all' | PartnerSubmission['category'];
  } = {}
): PartnerSubmission[] {
  const query = (options.searchQuery || '').trim().toLowerCase();
  const categoryFilter = options.categoryFilter || 'all';

  return partners.filter((partner) => {
    if (categoryFilter !== 'all' && partner.category !== categoryFilter) {
      return false;
    }
    if (!query) return true;
    return (
      (partner.fullName || '').toLowerCase().includes(query) ||
      (partner.email || '').toLowerCase().includes(query) ||
      (partner.organization || '').toLowerCase().includes(query)
    );
  });
}

export interface DrawerStatusSummaryEntry {
  key: string;
  label: string;
  count: number;
  leadCount: number;
  partnerCount: number;
}

const DRAWER_STATUS_ORDER: Array<{ key: string; label: string }> = [
  { key: 'new', label: 'New' },
  { key: 'contacted', label: 'Contacted' },
  { key: 'reviewed', label: 'Reviewed' },
  { key: 'demo_scheduled', label: 'Scheduled' },
  { key: 'in_discussion', label: 'In Discussion' },
  { key: 'shortlisted', label: 'Shortlisted' },
  { key: 'partnered', label: 'Partnered' },
  { key: 'closed', label: 'Closed' },
  { key: 'archived', label: 'Archived' },
];

function formatFallbackStatusLabel(rawStatus: string): string {
  return rawStatus
    .split('_')
    .filter(Boolean)
    .map((part) => part[0].toUpperCase() + part.slice(1).toLowerCase())
    .join(' ');
}

export function computeDrawerStatusSummary(
  leads: EnquirySubmission[],
  partners: PartnerSubmission[]
): DrawerStatusSummaryEntry[] {
  const counts = new Map<string, { leadCount: number; partnerCount: number }>();

  for (const lead of leads) {
    const key = String(lead.status || 'new').trim().toLowerCase() || 'new';
    const current = counts.get(key) || { leadCount: 0, partnerCount: 0 };
    current.leadCount += 1;
    counts.set(key, current);
  }

  for (const partner of partners) {
    const key = String(partner.status || 'new').trim().toLowerCase() || 'new';
    const current = counts.get(key) || { leadCount: 0, partnerCount: 0 };
    current.partnerCount += 1;
    counts.set(key, current);
  }

  const orderedKeys = new Set(DRAWER_STATUS_ORDER.map((item) => item.key));
  const summary: DrawerStatusSummaryEntry[] = [];

  for (const item of DRAWER_STATUS_ORDER) {
    const entry = counts.get(item.key);
    if (!entry) continue;
    const total = entry.leadCount + entry.partnerCount;
    if (total > 0) {
      summary.push({
        key: item.key,
        label: item.label,
        count: total,
        leadCount: entry.leadCount,
        partnerCount: entry.partnerCount,
      });
    }
  }

  for (const [key, entry] of counts.entries()) {
    if (orderedKeys.has(key)) continue;
    const total = entry.leadCount + entry.partnerCount;
    if (total > 0) {
      summary.push({
        key,
        label: formatFallbackStatusLabel(key),
        count: total,
        leadCount: entry.leadCount,
        partnerCount: entry.partnerCount,
      });
    }
  }

  return summary;
}

export function formatDrawerStatusSummaryText(
  entries: DrawerStatusSummaryEntry[]
): string {
  if (entries.length === 0) return 'No matching records';
  return entries.map((entry) => `${entry.label}: ${entry.count}`).join(', ');
}

export interface DashboardMetrics {
  totalLeads: number;
  newLeads: number;
  demoRequests: number;
  partnerApplications: number;
  totalUsers: number;
  activeUsers: number;
  conversionRate: number;
}

export function isDemoBookingLead(
  lead: Pick<EnquirySubmission, 'type' | 'preferredDate' | 'deletedAt'>
): boolean {
  if (lead.deletedAt) return false;
  return (
    lead.type === 'demo_request' ||
    (lead.type as string) === 'demo' ||
    Boolean(lead.preferredDate && lead.preferredDate.trim().length > 0)
  );
}

export function isOpenDemoBookingLead(
  lead: Pick<EnquirySubmission, 'type' | 'preferredDate' | 'deletedAt' | 'status'>
): boolean {
  if (!isDemoBookingLead(lead)) return false;
  return String(lead.status || 'new').trim().toLowerCase() !== 'closed';
}

export function filterOpenDemoBookings(leads: EnquirySubmission[]): EnquirySubmission[] {
  return leads.filter((lead) => isOpenDemoBookingLead(lead));
}

export function computeDashboardMetrics(
  leads: EnquirySubmission[],
  partners: PartnerSubmission[],
  users: UserProfile[]
): DashboardMetrics {
  const activeLeads = leads.filter((l) => !l.deletedAt);
  const activePartners = partners.filter((p) => !p.deletedAt);
  const activeUsersList = users.filter((u) => !u.deletedAt);

  const totalLeads = activeLeads.length;
  const newLeads = activeLeads.filter((l) => l.status === 'new').length;
  const demoRequests = activeLeads.filter((l) => isOpenDemoBookingLead(l)).length;
  const closedLeads = activeLeads.filter((l) => l.status === 'closed').length;

  return {
    totalLeads,
    newLeads,
    demoRequests,
    partnerApplications: activePartners.length,
    totalUsers: activeUsersList.length,
    activeUsers: activeUsersList.filter((u) => u.active !== false).length,
    conversionRate: totalLeads > 0 ? Math.round((closedLeads / totalLeads) * 100) : 0,
  };
}

export interface CountEntry {
  key: string;
  label: string;
  count: number;
  percentage: number;
}

const STATUS_LABELS: Record<LeadStatus, string> = {
  new: 'New',
  contacted: 'Contacted',
  demo_scheduled: 'Demo Scheduled',
  in_discussion: 'In Discussion',
  closed: 'Closed',
};

export function computeLeadsByStatus(leads: EnquirySubmission[]): CountEntry[] {
  const activeLeads = leads.filter((l) => !l.deletedAt);
  const total = activeLeads.length;
  return LEAD_STATUS_LIST.map((status) => {
    const count = activeLeads.filter((l) => l.status === status).length;
    return {
      key: status,
      label: STATUS_LABELS[status],
      count,
      percentage: total > 0 ? Math.round((count / total) * 100) : 0,
    };
  });
}

export function computeLeadsByService(
  leads: EnquirySubmission[],
  services: ServiceDetail[]
): CountEntry[] {
  const activeLeads = leads.filter((l) => !l.deletedAt);
  const total = activeLeads.length;
  const titleMap = new Map<string, string>();
  for (const s of services) {
    titleMap.set(s.id, s.title);
  }

  const counts = new Map<string, number>();
  for (const lead of activeLeads) {
    const key = lead.serviceId || 'general';
    counts.set(key, (counts.get(key) || 0) + 1);
  }

  return Array.from(counts.entries())
    .map(([key, count]) => ({
      key,
      label: titleMap.get(key) || activeLeads.find((l) => l.serviceId === key)?.serviceName || key,
      count,
      percentage: total > 0 ? Math.round((count / total) * 100) : 0,
    }))
    .sort((a, b) => b.count - a.count);
}

export interface MonthlyTrendPoint {
  monthKey: string;
  label: string;
  leads: number;
  demos: number;
  partners: number;
}

export function computeMonthlyTrends(
  leads: EnquirySubmission[],
  partners: PartnerSubmission[],
  monthsCount = 6,
  referenceDate = new Date()
): MonthlyTrendPoint[] {
  const points: MonthlyTrendPoint[] = [];
  const baseYear = referenceDate.getUTCFullYear();
  const baseMonth = referenceDate.getUTCMonth();

  for (let i = monthsCount - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(baseYear, baseMonth - i, 1));
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    const monthKey = `${y}-${m}`;
    const label = d.toLocaleDateString('en-US', { month: 'short', year: '2-digit', timeZone: 'UTC' });
    points.push({ monthKey, label, leads: 0, demos: 0, partners: 0 });
  }

  const byKey = new Map(points.map((p) => [p.monthKey, p]));

  for (const lead of leads) {
    if (lead.deletedAt || !lead.createdAt) continue;
    const key = lead.createdAt.slice(0, 7);
    const bucket = byKey.get(key);
    if (bucket) {
      bucket.leads += 1;
      if (lead.type === 'demo_request') {
        bucket.demos += 1;
      }
    }
  }

  for (const partner of partners) {
    if (partner.deletedAt || !partner.createdAt) continue;
    const key = partner.createdAt.slice(0, 7);
    const bucket = byKey.get(key);
    if (bucket) {
      bucket.partners += 1;
    }
  }

  return points;
}

export function formatLeadsCsv(leads: EnquirySubmission[]): string {
  const headers = [
    'ID',
    'CreatedAt',
    'Type',
    'Status',
    'Priority',
    'Name',
    'Organization',
    'Phone',
    'Email',
    'Service',
    'PreferredDate',
    'PreferredTime',
    'AssignedTo',
    'FollowUpDate',
    'AdminNotes',
    'Message',
  ].join(',');

  const escape = (val?: string | null) => sanitizeCsvCell(val);

  const rows = leads.map((l) =>
    [
      escape(l.id),
      escape(l.createdAt),
      escape(l.type),
      escape(l.status),
      escape(normalizeLeadPriority(l.priority)),
      escape(l.name),
      escape(l.organization),
      escape(l.phone),
      escape(l.email),
      escape(l.serviceName),
      escape(l.preferredDate),
      escape(l.preferredTime),
      escape(l.assignedToEmail),
      escape(l.followUpDate),
      escape(l.adminNotes),
      escape(l.message),
    ].join(',')
  );

  return '\uFEFF' + [headers, ...rows].join('\n');
}

function escapeCsvField(val?: string | null): string {
  return sanitizeCsvCell(val);
}

export function formatFilteredDrawerCsv(
  leads: EnquirySubmission[],
  partners: PartnerSubmission[]
): string {
  const headers = [
    'Record Type',
    'ID',
    'Created At',
    'Name',
    'Organization',
    'Email',
    'Phone',
    'Category / Service',
    'Status',
    'Preferred Slot / Timeline',
    'Details / Notes',
    'Priority',
  ].join(',');

  const leadRows = leads.map((lead) =>
    [
      escapeCsvField('Lead'),
      escapeCsvField(lead.id),
      escapeCsvField(lead.createdAt),
      escapeCsvField(lead.name),
      escapeCsvField(lead.organization),
      escapeCsvField(lead.email),
      escapeCsvField(lead.phone),
      escapeCsvField(lead.serviceName || lead.type),
      escapeCsvField(lead.status),
      escapeCsvField([lead.preferredDate, lead.preferredTime].filter(Boolean).join(' ')),
      escapeCsvField(lead.message),
      escapeCsvField(normalizeLeadPriority(lead.priority)),
    ].join(',')
  );

  const partnerRows = partners.map((partner) =>
    [
      escapeCsvField('Partner'),
      escapeCsvField(partner.id),
      escapeCsvField(partner.createdAt),
      escapeCsvField(partner.fullName),
      escapeCsvField(partner.organization),
      escapeCsvField(partner.email),
      escapeCsvField(partner.phone),
      escapeCsvField((partner.category || '').replace(/_/g, ' ')),
      escapeCsvField(partner.status),
      escapeCsvField((partner.timeline || '').replace(/_/g, ' ')),
      escapeCsvField(partner.collaborationProposal),
      escapeCsvField(''),
    ].join(',')
  );

  return '\uFEFF' + [headers, ...leadRows, ...partnerRows].join('\n');
}

export function toggleSelectionId(selectedIds: string[], id: string): string[] {
  if (selectedIds.includes(id)) {
    return selectedIds.filter((item) => item !== id);
  }
  return [...selectedIds, id];
}

export function toggleSelectAllIds(selectedIds: string[], visibleIds: string[]): string[] {
  const uniqueVisible = Array.from(new Set(visibleIds));
  if (uniqueVisible.length === 0) return [];
  const selectedSet = new Set(selectedIds);
  const allVisibleSelected = uniqueVisible.every((id) => selectedSet.has(id));
  if (allVisibleSelected) {
    return selectedIds.filter((id) => !uniqueVisible.includes(id));
  }
  return uniqueVisible;
}

export function pruneSelectionIds(selectedIds: string[], validIds: string[]): string[] {
  if (selectedIds.length === 0 || validIds.length === 0) return [];
  const validSet = new Set(validIds);
  return selectedIds.filter((id) => validSet.has(id));
}

export function applyBulkStatusUpdate<T extends { id: string; status: string }>(
  records: T[],
  selectedIds: string[],
  nextStatus: T['status']
): { updated: T[]; updatedCount: number } {
  const selectedSet = new Set(selectedIds);
  let updatedCount = 0;
  const updated = records.map((record) => {
    if (!selectedSet.has(record.id)) return record;
    updatedCount += 1;
    return { ...record, status: nextStatus };
  });
  return { updated, updatedCount };
}

export function validateBackupPayload(input: unknown): {
  valid: boolean;
  error?: string;
  servicesCount: number;
  portfolioCount: number;
  leadsCount: number;
  partnersCount: number;
} {
  if (!input || typeof input !== 'object') {
    return {
      valid: false,
      error: 'Backup payload must be a JSON object.',
      servicesCount: 0,
      portfolioCount: 0,
      leadsCount: 0,
      partnersCount: 0,
    };
  }

  const obj = input as Record<string, unknown>;
  const collections = obj.collections as Record<string, unknown> | undefined;
  if (!collections || typeof collections !== 'object') {
    return {
      valid: false,
      error: 'Missing collections container in backup JSON.',
      servicesCount: 0,
      portfolioCount: 0,
      leadsCount: 0,
      partnersCount: 0,
    };
  }

  const services = Array.isArray(collections.services) ? (collections.services as ServiceDetail[]) : [];
  const portfolio = Array.isArray(collections.portfolio) ? (collections.portfolio as CaseStudy[]) : [];
  const leads = Array.isArray(collections.leads) ? (collections.leads as EnquirySubmission[]) : [];
  const partners = Array.isArray(collections.partners) ? (collections.partners as PartnerSubmission[]) : [];

  return {
    valid: true,
    servicesCount: services.length,
    portfolioCount: portfolio.length,
    leadsCount: leads.length,
    partnersCount: partners.length,
  };
}

export function chunkArray<T>(items: readonly T[], chunkSize = 450): T[][] {
  if (!Array.isArray(items) || items.length === 0) return [];
  const safeSize = Math.max(1, Math.floor(chunkSize));
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += safeSize) {
    chunks.push(items.slice(i, i + safeSize));
  }
  return chunks;
}

