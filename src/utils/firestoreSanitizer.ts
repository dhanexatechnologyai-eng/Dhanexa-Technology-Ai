import { EnquirySubmission, LeadPriority, PartnerSubmission } from '../types/index.ts';
import { extractTenDigitPhone, sanitizePhoneInput } from './leadValidation.ts';
import { toSafeHttpUrl } from './securityUtils.ts';

function normalizeLeadPriorityForFirestore(value: unknown): LeadPriority {
  if (typeof value === 'string') {
    const clean = value.toLowerCase().trim();
    if (clean === 'high' || clean === 'medium' || clean === 'low') {
      return clean;
    }
  }
  return 'medium';
}

function normalizePhoneForFirestore(rawPhone: unknown): string {
  const raw = String(rawPhone || '').trim();
  const tenDigits = extractTenDigitPhone(raw) || sanitizePhoneInput(raw);
  if (tenDigits.length === 10) {
    return `+91 ${tenDigits.slice(0, 5)} ${tenDigits.slice(5)}`;
  }
  return '0000000000';
}

function sanitizeOptionalString(value: unknown, maxLen: number): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  return trimmed.slice(0, maxLen);
}

function normalizeLeadType(type: unknown, preferredDate?: string): 'demo_request' | 'general_enquiry' {
  if (type === 'demo_request' || type === 'demo') return 'demo_request';
  if (preferredDate && preferredDate.trim().length > 0) return 'demo_request';
  return 'general_enquiry';
}

/**
 * Strips undefined/transient UI values and enforces Firestore security rule bounds for leads.
 */
export function sanitizeLeadForFirestore(
  submission: EnquirySubmission,
  authUid?: string | null,
  authEmail?: string | null
): Record<string, unknown> {
  const now = new Date().toISOString();
  const preferredDate = sanitizeOptionalString(submission.preferredDate, 40);
  const cleanName = String(submission.name || '').trim().slice(0, 160);
  const cleanPhone = normalizePhoneForFirestore(submission.phone);
  const cleanEmail = String(submission.email || authEmail || '').trim().slice(0, 200);
  const cleanOrg = String(submission.organization || '').trim().slice(0, 200);
  const cleanServiceId = String(submission.serviceId || 'college-erp').trim().slice(0, 80) || 'college-erp';
  const cleanServiceName = String(submission.serviceName || 'General Consultation').trim().slice(0, 160) || 'General Consultation';

  const payload: Record<string, unknown> = {
    id: String(submission.id || '').trim().slice(0, 128),
    createdAt: String(submission.createdAt || now).slice(0, 40),
    updatedAt: now.slice(0, 40),
    name: cleanName.length >= 2 ? cleanName : 'Guest Visitor',
    phone: cleanPhone,
    email: cleanEmail.length >= 3 ? cleanEmail : 'guest@dhanexatechnologies.site',
    organization: cleanOrg.length >= 2 ? cleanOrg : 'Organization',
    serviceId: cleanServiceId,
    serviceName: cleanServiceName,
    message: typeof submission.message === 'string' ? submission.message.trim().slice(0, 3000) : '',
    status: 'new', // Enforced by Firestore security rules on create
    priority: normalizeLeadPriorityForFirestore(submission.priority),
    type: normalizeLeadType(submission.type, preferredDate),
    userId: authUid ? authUid.slice(0, 128) : '',
    userEmail: String(authEmail || submission.email || '').trim().slice(0, 200),
    deletedAt: null,
  };

  if (preferredDate) payload.preferredDate = preferredDate;

  const preferredTime = sanitizeOptionalString(submission.preferredTime, 60);
  if (preferredTime) payload.preferredTime = preferredTime;

  const institutionType = sanitizeOptionalString(submission.institutionType, 120);
  if (institutionType) payload.institutionType = institutionType;

  const caseStudyId = sanitizeOptionalString(submission.caseStudyId, 120);
  if (caseStudyId) payload.caseStudyId = caseStudyId;

  const caseStudyTitle = sanitizeOptionalString(submission.caseStudyTitle, 200);
  if (caseStudyTitle) payload.caseStudyTitle = caseStudyTitle;

  const projectScale = sanitizeOptionalString(submission.projectScale, 120);
  if (projectScale) payload.projectScale = projectScale;

  if (typeof submission.consentGiven === 'boolean') {
    payload.consentGiven = submission.consentGiven;
  }
  const consentTimestamp = sanitizeOptionalString(submission.consentTimestamp, 40);
  if (consentTimestamp) payload.consentTimestamp = consentTimestamp;

  const privacyNoticeVersion = sanitizeOptionalString(submission.privacyNoticeVersion, 40);
  if (privacyNoticeVersion) payload.privacyNoticeVersion = privacyNoticeVersion;

  const consentPurpose = sanitizeOptionalString(submission.consentPurpose, 200);
  if (consentPurpose) payload.consentPurpose = consentPurpose;

  return payload;
}

const VALID_ADMIN_LEAD_STATUSES = new Set([
  'new',
  'contacted',
  'demo_scheduled',
  'in_discussion',
  'closed',
]);

/**
 * Sanitizes a manual lead/demo created directly by an Admin, preserving valid initial status,
 * admin notes, and assignee fields while enforcing all Firestore security rule bounds.
 */
export function sanitizeAdminLeadForFirestore(
  submission: EnquirySubmission,
  actorUid: string,
  actorEmail: string
): Record<string, unknown> {
  const payload = sanitizeLeadForFirestore(submission, actorUid, actorEmail);
  payload.status = VALID_ADMIN_LEAD_STATUSES.has(submission.status)
    ? submission.status
    : 'new';

  const adminNotes = sanitizeOptionalString(submission.adminNotes, 2000);
  if (adminNotes) payload.adminNotes = adminNotes;

  const assignedToUid = sanitizeOptionalString(submission.assignedToUid || actorUid, 128);
  if (assignedToUid) payload.assignedToUid = assignedToUid;

  const assignedToEmail = sanitizeOptionalString(submission.assignedToEmail || actorEmail, 200);
  if (assignedToEmail) payload.assignedToEmail = assignedToEmail;

  const followUpDate = sanitizeOptionalString(submission.followUpDate, 40);
  if (followUpDate) payload.followUpDate = followUpDate;

  return payload;
}

/**
 * Strips undefined/transient UI values and enforces Firestore security rule bounds for partner applications.
 */
export function sanitizePartnerForFirestore(
  submission: PartnerSubmission,
  authUid?: string | null,
  authEmail?: string | null
): Record<string, unknown> {
  const now = new Date().toISOString();
  const cleanFullName = String(submission.fullName || '').trim().slice(0, 160);
  const cleanOrg = String(submission.organization || '').trim().slice(0, 200);
  const cleanEmail = String(submission.email || authEmail || '').trim().slice(0, 200);
  const cleanPhone = normalizePhoneForFirestore(submission.phone);

  const payload: Record<string, unknown> = {
    id: String(submission.id || '').trim().slice(0, 128),
    createdAt: String(submission.createdAt || now).slice(0, 40),
    updatedAt: now.slice(0, 40),
    fullName: cleanFullName.length >= 2 ? cleanFullName : 'Partner Applicant',
    organization: cleanOrg.length >= 2 ? cleanOrg : 'Partner Organization',
    email: cleanEmail.length >= 3 ? cleanEmail : 'partner@dhanexatechnologies.site',
    phone: cleanPhone,
    category: submission.category,
    timeline: submission.timeline,
    collaborationProposal: String(submission.collaborationProposal || '').trim().slice(0, 3000),
    status: 'new', // Enforced by Firestore security rules on create
    userId: authUid ? authUid.slice(0, 128) : '',
    userEmail: String(authEmail || submission.email || '').trim().slice(0, 200),
    deletedAt: null,
  };

  const designation = sanitizeOptionalString(submission.designation, 120);
  if (designation) payload.designation = designation;

  const city = sanitizeOptionalString(submission.city, 120);
  if (city) payload.city = city;

  const rawWebsite = sanitizeOptionalString(submission.website, 300);
  const safeWebsite = rawWebsite ? toSafeHttpUrl(rawWebsite) : null;
  if (safeWebsite) payload.website = safeWebsite.slice(0, 300);

  if (typeof submission.consentGiven === 'boolean') {
    payload.consentGiven = submission.consentGiven;
  }
  const consentTimestamp = sanitizeOptionalString(submission.consentTimestamp, 40);
  if (consentTimestamp) payload.consentTimestamp = consentTimestamp;

  const privacyNoticeVersion = sanitizeOptionalString(submission.privacyNoticeVersion, 40);
  if (privacyNoticeVersion) payload.privacyNoticeVersion = privacyNoticeVersion;

  const consentPurpose = sanitizeOptionalString(submission.consentPurpose, 200);
  if (consentPurpose) payload.consentPurpose = consentPurpose;

  return payload;
}

/**
 * Removes any undefined properties shallowly before writing to Firestore.
 */
export function stripUndefinedFields<T extends Record<string, unknown>>(obj: T): Partial<T> {
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined) {
      clean[key] = value;
    }
  }
  return clean as Partial<T>;
}
