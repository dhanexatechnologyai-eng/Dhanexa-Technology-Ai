import { EnquirySubmission, PartnerSubmission, UserProfile } from '../types/index.ts';

/**
 * India Digital Personal Data Protection Act, 2023 (DPDP Act, 2023)
 * & DPDP Rules, 2025 (MeitY phased rollout 2025-2026) compliance constants and pure helpers.
 */

export const DPDP_NOTICE_VERSION = '2025.1';

export const DPDP_GRIEVANCE_OFFICER = {
  role: 'Data Protection & Grievance Officer',
  organization: 'Dhanexa Technologies Pvt. Ltd.',
  email: 'info@dhanexatechnologies.site',
  fallbackEmail: 'info@dhanexatechnologies.site',
  phone: '+91 82801 16812',
  address:
    '3rd Floor, O-Hub, Chandaka Industrial Estate, SEZ, Patia, Bhubaneswar, Odisha 751024, India',
  acknowledgmentSla: 'Within 48 business hours',
  resolutionSla: 'Within 15 working days (statutory ceiling: 90 days under DPDP Rules, 2025)',
} as const;

export const DPDP_DATA_CATEGORIES = [
  {
    category: 'Identity & Contact Information',
    fields: 'Full name, email address, 10-digit mobile/WhatsApp number, organization, designation',
    purpose: 'Responding to demo bookings, consultation enquiries, and partner proposals',
    retention: 'Up to 36 months from last active interaction, or earlier upon erasure request',
  },
  {
    category: 'Account & Authentication Metadata',
    fields: 'Firebase UID, display name, sign-in timestamps, communication preferences',
    purpose: 'Providing portal access, submission tracking, and security audit trails',
    retention: 'Active duration of account; erased upon account deletion or 3 years of inactivity (with 48-hour advance notice per Rule 8)',
  },
  {
    category: 'Employee & HR Records (Internal Portal Only)',
    fields: 'Employee code, attendance punches, leave history, payslips, bank account details, HR letters',
    purpose: 'Employment administration, statutory payroll, and legal compliance (Sec. 7(i) certain legitimate uses)',
    retention: 'Duration of employment plus statutory payroll/tax retention period under Indian labour laws',
  },
] as const;

export const DPDP_SUB_PROCESSORS = [
  {
    name: 'Google Cloud / Firebase (Authentication, Firestore, Storage)',
    purpose: 'Secure cloud hosting, authentication, database persistence, and encrypted file storage',
  },
  {
    name: 'Google Maps Platform',
    purpose: 'Interactive office location display on the public website (no user location stored)',
  },
] as const;

export const DPDP_CONSENT_STORAGE_KEY = 'dhanexa_dpdp_consent_v1';

export interface SiteConsentPreferences {
  essential: true;
  analytics: boolean;
  communications: boolean;
  noticeVersion: string;
  updatedAt: string | null;
  decided: boolean;
}

/**
 * India DPDP Act 2023 Sec. 6 requires free, specific, informed, unconditional, and unambiguous
 * affirmative consent. All non-essential processing toggles MUST default to false (OFF).
 */
export const DEFAULT_SITE_CONSENT_PREFERENCES: SiteConsentPreferences = {
  essential: true,
  analytics: false,
  communications: false,
  noticeVersion: DPDP_NOTICE_VERSION,
  updatedAt: null,
  decided: false,
};

export function normalizeSiteConsentPreferences(raw: unknown): SiteConsentPreferences {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...DEFAULT_SITE_CONSENT_PREFERENCES };
  }
  const obj = raw as Record<string, unknown>;
  return {
    essential: true,
    analytics: obj.analytics === true,
    communications: obj.communications === true,
    noticeVersion:
      typeof obj.noticeVersion === 'string' && obj.noticeVersion.trim()
        ? obj.noticeVersion.trim().slice(0, 40)
        : DPDP_NOTICE_VERSION,
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt.slice(0, 40) : null,
    decided: obj.decided === true,
  };
}

export function loadSiteConsentPreferences(): SiteConsentPreferences {
  if (typeof window === 'undefined') {
    return { ...DEFAULT_SITE_CONSENT_PREFERENCES };
  }
  try {
    const raw = window.localStorage.getItem(DPDP_CONSENT_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SITE_CONSENT_PREFERENCES };
    return normalizeSiteConsentPreferences(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_SITE_CONSENT_PREFERENCES };
  }
}

export function saveSiteConsentPreferences(
  prefs: Pick<SiteConsentPreferences, 'analytics' | 'communications'>,
  nowIso = new Date().toISOString()
): SiteConsentPreferences {
  const next: SiteConsentPreferences = {
    essential: true,
    analytics: prefs.analytics === true,
    communications: prefs.communications === true,
    noticeVersion: DPDP_NOTICE_VERSION,
    updatedAt: nowIso.slice(0, 40),
    decided: true,
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(DPDP_CONSENT_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota / private mode failures
    }
  }
  return next;
}

export interface ConsentAuditMetadata {
  consentGiven: true;
  consentTimestamp: string;
  privacyNoticeVersion: string;
  consentPurpose: string;
}

export function buildConsentMetadata(
  purpose: string,
  nowIso = new Date().toISOString()
): ConsentAuditMetadata {
  return {
    consentGiven: true,
    consentTimestamp: nowIso.slice(0, 40),
    privacyNoticeVersion: DPDP_NOTICE_VERSION,
    consentPurpose: purpose.trim().slice(0, 200),
  };
}

export interface DataPrincipalExportBundle {
  exportedAt: string;
  legalFramework: string;
  privacyNoticeVersion: string;
  grievanceContact: string;
  accountProfile: Partial<UserProfile> | null;
  leadsAndDemoRequests: Array<{
    id: string;
    type: string;
    serviceName: string;
    organization: string;
    status: string;
    createdAt: string;
    consentGiven?: boolean;
    consentTimestamp?: string;
    privacyNoticeVersion?: string;
  }>;
  partnerApplications: Array<{
    id: string;
    organization: string;
    category: string;
    status: string;
    createdAt: string;
    consentGiven?: boolean;
    consentTimestamp?: string;
    privacyNoticeVersion?: string;
  }>;
}

/**
 * Builds a clean, portable JSON summary of a Data Principal's personal data (DPDP Act 2023 Sec. 11).
 */
export function buildDataPrincipalExportPayload(params: {
  userProfile: UserProfile | null;
  leads: EnquirySubmission[];
  partners: PartnerSubmission[];
  exportedAt?: string;
}): DataPrincipalExportBundle {
  const exportedAt = params.exportedAt || new Date().toISOString();
  return {
    exportedAt,
    legalFramework: 'Digital Personal Data Protection Act, 2023 & DPDP Rules, 2025 (India)',
    privacyNoticeVersion: DPDP_NOTICE_VERSION,
    grievanceContact: DPDP_GRIEVANCE_OFFICER.email,
    accountProfile: params.userProfile
      ? {
          uid: params.userProfile.uid,
          email: params.userProfile.email,
          displayName: params.userProfile.displayName,
          phone: params.userProfile.phone,
          organization: params.userProfile.organization,
          designation: params.userProfile.designation,
          createdAt: params.userProfile.createdAt,
          lastLoginAt: params.userProfile.lastLoginAt,
          settings: params.userProfile.settings,
          consentWithdrawnAt: params.userProfile.consentWithdrawnAt,
        }
      : null,
    leadsAndDemoRequests: params.leads.map((l) => ({
      id: l.id,
      type: l.type,
      serviceName: l.serviceName,
      organization: l.organization,
      status: l.status,
      createdAt: l.createdAt,
      consentGiven: l.consentGiven,
      consentTimestamp: l.consentTimestamp,
      privacyNoticeVersion: l.privacyNoticeVersion,
    })),
    partnerApplications: params.partners.map((p) => ({
      id: p.id,
      organization: p.organization,
      category: p.category,
      status: p.status,
      createdAt: p.createdAt,
      consentGiven: p.consentGiven,
      consentTimestamp: p.consentTimestamp,
      privacyNoticeVersion: p.privacyNoticeVersion,
    })),
  };
}
