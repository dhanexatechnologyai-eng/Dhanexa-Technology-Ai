export interface LeadFormInput {
  name: string;
  phone: string;
  email: string;
  organization: string;
  serviceId?: string;
  serviceName?: string;
  message?: string;
  consent: boolean;
  type?: 'general_enquiry' | 'demo_request';
  preferredDate?: string;
  preferredTime?: string;
  institutionType?: string;
  projectScale?: string;
  caseStudyTitle?: string;
}

export interface ValidationResult {
  isValid: boolean;
  errors: Record<string, string>;
}

export interface LeadPayloadValidationResult extends ValidationResult {
  sanitized?: Record<string, unknown>;
}

/**
 * Synchronized verbatim with firebase-blueprint.json & firestore.rules.
 */
export const LEAD_FIELD_LIMITS = {
  id: 128,
  nameMin: 2,
  nameMax: 160,
  emailMin: 5,
  emailMax: 200,
  organizationMin: 2,
  organizationMax: 200,
  serviceIdMin: 1,
  serviceIdMax: 80,
  serviceNameMin: 1,
  serviceNameMax: 160,
  messageMax: 3000,
  preferredDateLen: 10,
  preferredTimeMax: 60,
  institutionTypeMax: 120,
  caseStudyIdMax: 120,
  caseStudyTitleMax: 200,
  projectScaleMax: 120,
  consentPurposeMax: 200,
  privacyNoticeVersionMax: 40,
  quantityMin: 1,
  quantityMax: 100000,
} as const;

const STRICT_EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const DANGEROUS_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const ALLOWED_LEAD_PAYLOAD_KEYS = new Set([
  'id',
  'name',
  'phone',
  'email',
  'organization',
  'serviceId',
  'serviceName',
  'message',
  'type',
  'priority',
  'preferredDate',
  'preferredTime',
  'institutionType',
  'caseStudyId',
  'caseStudyTitle',
  'projectScale',
  'userEmail',
  'consent',
  'consentGiven',
  'consentTimestamp',
  'privacyNoticeVersion',
  'consentPurpose',
  'quantity',
  'seatCount',
  'studentCount',
  'estimatedUsers',
]);

const POSITIVE_INT_QUANTITY_KEYS = [
  'quantity',
  'seatCount',
  'studentCount',
  'estimatedUsers',
] as const;

/**
 * Strips non-numeric characters and enforces a strict 10-digit cap for mobile input fields.
 * If the user pastes a number prefixed with "+91", strips the country code first before capping at 10 digits.
 */
export function sanitizePhoneInput(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('+91')) {
    return trimmed.slice(3).replace(/\D/g, '').slice(0, 10);
  }
  return raw.replace(/\D/g, '').slice(0, 10);
}

/**
 * Extracts a strict 10-digit Indian mobile number (accepts 10 digits or 12 digits with leading 91 country code).
 * Returns null if the number has fewer or more digits.
 */
export function extractTenDigitPhone(phone: string): string | null {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length === 10) {
    return digits;
  }
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  return null;
}

export function cleanPhoneNumber(phone: string): string {
  const tenDigits = extractTenDigitPhone(phone);
  if (tenDigits) {
    return `+91 ${tenDigits.slice(0, 5)} ${tenDigits.slice(5)}`;
  }
  const fallback = sanitizePhoneInput(phone);
  if (fallback.length === 10) {
    return `+91 ${fallback.slice(0, 5)} ${fallback.slice(5)}`;
  }
  return phone.trim();
}

export function isValidEmail(email: string): boolean {
  if (typeof email !== 'string') return false;
  const trimmed = email.trim();
  if (
    trimmed.length < LEAD_FIELD_LIMITS.emailMin ||
    trimmed.length > LEAD_FIELD_LIMITS.emailMax
  ) {
    return false;
  }
  if (trimmed.includes('..')) return false;
  return STRICT_EMAIL_REGEX.test(trimmed);
}

export function isValidPhone(phone: string): boolean {
  return extractTenDigitPhone(phone) !== null;
}

export function isValidIsoDate(val: string): boolean {
  if (typeof val !== 'string' || !ISO_DATE_REGEX.test(val.trim())) return false;
  const [y, m, d] = val.trim().split('-').map(Number);
  if (y < 2020 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const parsed = new Date(Date.UTC(y, m - 1, d));
  return (
    parsed.getUTCFullYear() === y &&
    parsed.getUTCMonth() === m - 1 &&
    parsed.getUTCDate() === d
  );
}

/**
 * Recursively detects prototype-pollution keys and MongoDB/NoSQL `$`-operator keys.
 */
export function hasUnsafeObjectKeys(value: unknown, depth = 0): boolean {
  if (depth > 8 || value === null || typeof value !== 'object') return false;
  if (Array.isArray(value)) {
    return value.some((item) => hasUnsafeObjectKeys(item, depth + 1));
  }
  const record = value as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    if (DANGEROUS_OBJECT_KEYS.has(key) || key.startsWith('$') || key.includes('\0')) {
      return true;
    }
    if (hasUnsafeObjectKeys(record[key], depth + 1)) {
      return true;
    }
  }
  return false;
}

/**
 * Recursively locates any negative numeric value in a request payload.
 */
export function findNegativeNumberPath(
  value: unknown,
  path = '',
  depth = 0
): string | null {
  if (depth > 8 || value === null || value === undefined) return null;
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value < 0) {
      return path || 'value';
    }
    return null;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      const found = findNegativeNumberPath(value[i], `${path}[${i}]`, depth + 1);
      if (found) return found;
    }
    return null;
  }
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    for (const key of Object.keys(record)) {
      const nextPath = path ? `${path}.${key}` : key;
      const found = findNegativeNumberPath(record[key], nextPath, depth + 1);
      if (found) return found;
    }
  }
  return null;
}

export function validateLeadForm(input: LeadFormInput): ValidationResult {
  const errors: Record<string, string> = {};

  const trimmedName = (input.name || '').trim();
  if (trimmedName.length < LEAD_FIELD_LIMITS.nameMin) {
    errors.name = 'Please provide your full name (minimum 2 characters).';
  } else if (trimmedName.length > LEAD_FIELD_LIMITS.nameMax) {
    errors.name = `Full name must be at most ${LEAD_FIELD_LIMITS.nameMax} characters.`;
  }

  if (!input.phone || !isValidPhone(input.phone)) {
    errors.phone = 'Please provide a valid 10-digit mobile / WhatsApp number.';
  }

  if (!input.email || !isValidEmail(input.email)) {
    errors.email = 'Please provide a valid work or personal email address.';
  }

  const trimmedOrg = (input.organization || '').trim();
  if (trimmedOrg.length < LEAD_FIELD_LIMITS.organizationMin) {
    errors.organization = 'Please provide your college, institution, or company name.';
  } else if (trimmedOrg.length > LEAD_FIELD_LIMITS.organizationMax) {
    errors.organization = `Organization name must be at most ${LEAD_FIELD_LIMITS.organizationMax} characters.`;
  }

  if (input.message && input.message.trim().length > LEAD_FIELD_LIMITS.messageMax) {
    errors.message = `Message must be at most ${LEAD_FIELD_LIMITS.messageMax} characters.`;
  }

  if (!input.consent) {
    errors.consent = 'Please confirm consent to receive consultation and follow-up communications.';
  }

  if (input.type === 'demo_request') {
    if (!input.preferredDate) {
      errors.preferredDate = 'Please select a preferred date for the live demo.';
    } else if (!isValidIsoDate(input.preferredDate)) {
      errors.preferredDate = 'Preferred demo date must be a valid date (YYYY-MM-DD).';
    }
  } else if (input.preferredDate && !isValidIsoDate(input.preferredDate)) {
    errors.preferredDate = 'Preferred date must be a valid date (YYYY-MM-DD).';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

/**
 * Strict server-side & client-side schema validator for lead submission payloads.
 * Rejects unknown fields, prototype/NoSQL operator keys, negative or fractional quantities,
 * invalid email/phone formats, excessive string lengths, and missing DPDP consent.
 */
export function validateLeadSubmissionPayload(rawBody: unknown): LeadPayloadValidationResult {
  const errors: Record<string, string> = {};

  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    return {
      isValid: false,
      errors: { body: 'Lead submission payload must be a JSON object.' },
    };
  }

  if (hasUnsafeObjectKeys(rawBody)) {
    return {
      isValid: false,
      errors: { body: 'Payload contains prohibited or unsafe keys.' },
    };
  }

  const body = rawBody as Record<string, unknown>;

  for (const key of Object.keys(body)) {
    if (!ALLOWED_LEAD_PAYLOAD_KEYS.has(key)) {
      errors[key] = `Field "${key}" is not allowed on lead submissions.`;
    }
  }

  const negativePath = findNegativeNumberPath(body);
  if (negativePath) {
    errors[negativePath] = `Numeric field "${negativePath}" must not be negative or non-finite.`;
  }

  for (const qtyKey of POSITIVE_INT_QUANTITY_KEYS) {
    if (qtyKey in body && body[qtyKey] !== undefined && body[qtyKey] !== null) {
      const val = body[qtyKey];
      if (
        typeof val !== 'number' ||
        !Number.isInteger(val) ||
        val < LEAD_FIELD_LIMITS.quantityMin ||
        val > LEAD_FIELD_LIMITS.quantityMax
      ) {
        errors[qtyKey] = `${qtyKey} must be a positive whole number between ${LEAD_FIELD_LIMITS.quantityMin} and ${LEAD_FIELD_LIMITS.quantityMax}.`;
      }
    }
  }

  const checkRequiredString = (
    field: string,
    minLen: number,
    maxLen: number,
    label: string
  ): string => {
    const val = body[field];
    if (typeof val !== 'string') {
      errors[field] = `${label} is required and must be a string.`;
      return '';
    }
    const trimmed = val.trim();
    if (trimmed.length < minLen) {
      errors[field] = `${label} must be at least ${minLen} characters.`;
    } else if (trimmed.length > maxLen) {
      errors[field] = `${label} must not exceed ${maxLen} characters.`;
    }
    return trimmed;
  };

  const checkOptionalString = (
    field: string,
    maxLen: number,
    label: string
  ): string | undefined => {
    if (!(field in body) || body[field] === undefined || body[field] === null) {
      return undefined;
    }
    const val = body[field];
    if (typeof val !== 'string') {
      errors[field] = `${label} must be a string.`;
      return undefined;
    }
    const trimmed = val.trim();
    if (trimmed.length > maxLen) {
      errors[field] = `${label} must not exceed ${maxLen} characters.`;
    }
    return trimmed;
  };

  const name = checkRequiredString('name', LEAD_FIELD_LIMITS.nameMin, LEAD_FIELD_LIMITS.nameMax, 'Full name');
  const organization = checkRequiredString(
    'organization',
    LEAD_FIELD_LIMITS.organizationMin,
    LEAD_FIELD_LIMITS.organizationMax,
    'Organization'
  );

  const rawEmail = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!rawEmail || !isValidEmail(rawEmail)) {
    errors.email = 'A valid email address (max 200 characters) is required.';
  }

  const rawPhone = typeof body.phone === 'string' ? body.phone.trim() : '';
  if (!rawPhone || !isValidPhone(rawPhone)) {
    errors.phone = 'A valid 10-digit Indian mobile number is required.';
  }

  const serviceId = checkOptionalString('serviceId', LEAD_FIELD_LIMITS.serviceIdMax, 'Service ID');
  const serviceName = checkOptionalString('serviceName', LEAD_FIELD_LIMITS.serviceNameMax, 'Service name');
  const message = checkOptionalString('message', LEAD_FIELD_LIMITS.messageMax, 'Message');
  const preferredTime = checkOptionalString('preferredTime', LEAD_FIELD_LIMITS.preferredTimeMax, 'Preferred time');
  const institutionType = checkOptionalString('institutionType', LEAD_FIELD_LIMITS.institutionTypeMax, 'Institution type');
  const caseStudyId = checkOptionalString('caseStudyId', LEAD_FIELD_LIMITS.caseStudyIdMax, 'Case study ID');
  const caseStudyTitle = checkOptionalString('caseStudyTitle', LEAD_FIELD_LIMITS.caseStudyTitleMax, 'Case study title');
  const projectScale = checkOptionalString('projectScale', LEAD_FIELD_LIMITS.projectScaleMax, 'Project scale');
  const consentPurpose = checkOptionalString('consentPurpose', LEAD_FIELD_LIMITS.consentPurposeMax, 'Consent purpose');
  const privacyNoticeVersion = checkOptionalString(
    'privacyNoticeVersion',
    LEAD_FIELD_LIMITS.privacyNoticeVersionMax,
    'Privacy notice version'
  );

  if ('userEmail' in body && body.userEmail !== undefined && body.userEmail !== null && body.userEmail !== '') {
    if (typeof body.userEmail !== 'string' || !isValidEmail(body.userEmail)) {
      errors.userEmail = 'User email must be a valid email address.';
    }
  }

  const leadType =
    body.type === undefined ? 'general_enquiry' : body.type;
  if (leadType !== 'general_enquiry' && leadType !== 'demo_request') {
    errors.type = 'Lead type must be either "general_enquiry" or "demo_request".';
  }

  if (body.priority !== undefined && body.priority !== 'high' && body.priority !== 'medium' && body.priority !== 'low') {
    errors.priority = 'Priority must be "high", "medium", or "low".';
  }

  const preferredDate = checkOptionalString('preferredDate', LEAD_FIELD_LIMITS.preferredDateLen, 'Preferred date');
  if (leadType === 'demo_request' && !preferredDate) {
    errors.preferredDate = 'Preferred demo date (YYYY-MM-DD) is required for demo requests.';
  } else if (preferredDate && !isValidIsoDate(preferredDate)) {
    errors.preferredDate = 'Preferred date must be a valid YYYY-MM-DD calendar date.';
  }

  const hasConsent = body.consent === true || body.consentGiven === true;
  if (!hasConsent) {
    errors.consentGiven = 'Explicit DPDP privacy consent is required before submitting a lead.';
  }

  if (Object.keys(errors).length > 0) {
    return { isValid: false, errors };
  }

  const sanitized: Record<string, unknown> = {
    name,
    phone: cleanPhoneNumber(rawPhone),
    email: rawEmail,
    organization,
    type: leadType,
    consentGiven: true,
  };
  if (serviceId) sanitized.serviceId = serviceId;
  if (serviceName) sanitized.serviceName = serviceName;
  if (message) sanitized.message = message;
  if (preferredDate) sanitized.preferredDate = preferredDate;
  if (preferredTime) sanitized.preferredTime = preferredTime;
  if (institutionType) sanitized.institutionType = institutionType;
  if (caseStudyId) sanitized.caseStudyId = caseStudyId;
  if (caseStudyTitle) sanitized.caseStudyTitle = caseStudyTitle;
  if (projectScale) sanitized.projectScale = projectScale;
  if (consentPurpose) sanitized.consentPurpose = consentPurpose;
  if (privacyNoticeVersion) sanitized.privacyNoticeVersion = privacyNoticeVersion;
  for (const qtyKey of POSITIVE_INT_QUANTITY_KEYS) {
    if (typeof body[qtyKey] === 'number') {
      sanitized[qtyKey] = body[qtyKey];
    }
  }

  return { isValid: true, errors: {}, sanitized };
}

export const PARTNER_FIELD_LIMITS = {
  id: 128,
  fullNameMin: 2,
  fullNameMax: 160,
  designationMax: 120,
  organizationMin: 2,
  organizationMax: 200,
  cityMax: 120,
  websiteMax: 300,
  proposalMin: 15,
  proposalMax: 3000,
  consentPurposeMax: 200,
  privacyNoticeVersionMax: 40,
} as const;

const ALLOWED_PARTNER_CATEGORIES = new Set([
  'academic_college',
  'enterprise_solution',
  'ai_nlp_researcher',
  'engineering_talent',
  'investor_ecosystem',
  'channel_distributor',
]);

const ALLOWED_PARTNER_TIMELINES = new Set(['immediate', '1_month', 'exploring']);

const ALLOWED_PARTNER_PAYLOAD_KEYS = new Set([
  'id',
  'fullName',
  'designation',
  'organization',
  'email',
  'phone',
  'category',
  'city',
  'website',
  'timeline',
  'collaborationProposal',
  'userEmail',
  'consent',
  'consentGiven',
  'consentTimestamp',
  'privacyNoticeVersion',
  'consentPurpose',
]);

/**
 * Strict server-side & client-side schema validator for partner application payloads.
 */
export function validatePartnerSubmissionPayload(rawBody: unknown): LeadPayloadValidationResult {
  const errors: Record<string, string> = {};

  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    return {
      isValid: false,
      errors: { body: 'Partner submission payload must be a JSON object.' },
    };
  }

  if (hasUnsafeObjectKeys(rawBody)) {
    return {
      isValid: false,
      errors: { body: 'Payload contains prohibited or unsafe keys.' },
    };
  }

  const body = rawBody as Record<string, unknown>;
  for (const key of Object.keys(body)) {
    if (!ALLOWED_PARTNER_PAYLOAD_KEYS.has(key)) {
      errors[key] = `Field "${key}" is not allowed on partner submissions.`;
    }
  }

  const negativePath = findNegativeNumberPath(body);
  if (negativePath) {
    errors[negativePath] = `Numeric field "${negativePath}" must not be negative or non-finite.`;
  }

  const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
  if (fullName.length < PARTNER_FIELD_LIMITS.fullNameMin || fullName.length > PARTNER_FIELD_LIMITS.fullNameMax) {
    errors.fullName = `Full name must be between ${PARTNER_FIELD_LIMITS.fullNameMin} and ${PARTNER_FIELD_LIMITS.fullNameMax} characters.`;
  }

  const organization = typeof body.organization === 'string' ? body.organization.trim() : '';
  if (organization.length < PARTNER_FIELD_LIMITS.organizationMin || organization.length > PARTNER_FIELD_LIMITS.organizationMax) {
    errors.organization = `Organization must be between ${PARTNER_FIELD_LIMITS.organizationMin} and ${PARTNER_FIELD_LIMITS.organizationMax} characters.`;
  }

  const rawEmail = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!rawEmail || !isValidEmail(rawEmail)) {
    errors.email = 'A valid email address (max 200 characters) is required.';
  }

  const rawPhone = typeof body.phone === 'string' ? body.phone.trim() : '';
  if (!rawPhone || !isValidPhone(rawPhone)) {
    errors.phone = 'A valid 10-digit Indian mobile number is required.';
  }

  const category = typeof body.category === 'string' ? body.category : '';
  if (!ALLOWED_PARTNER_CATEGORIES.has(category)) {
    errors.category = 'Invalid partner category.';
  }

  const timeline = typeof body.timeline === 'string' ? body.timeline : '';
  if (!ALLOWED_PARTNER_TIMELINES.has(timeline)) {
    errors.timeline = 'Invalid engagement timeline.';
  }

  const proposal = typeof body.collaborationProposal === 'string' ? body.collaborationProposal.trim() : '';
  if (proposal.length < PARTNER_FIELD_LIMITS.proposalMin || proposal.length > PARTNER_FIELD_LIMITS.proposalMax) {
    errors.collaborationProposal = `Collaboration proposal must be between ${PARTNER_FIELD_LIMITS.proposalMin} and ${PARTNER_FIELD_LIMITS.proposalMax} characters.`;
  }

  const designation =
    typeof body.designation === 'string' ? body.designation.trim() : undefined;
  if (designation && designation.length > PARTNER_FIELD_LIMITS.designationMax) {
    errors.designation = `Designation must not exceed ${PARTNER_FIELD_LIMITS.designationMax} characters.`;
  }

  const city = typeof body.city === 'string' ? body.city.trim() : undefined;
  if (city && city.length > PARTNER_FIELD_LIMITS.cityMax) {
    errors.city = `City must not exceed ${PARTNER_FIELD_LIMITS.cityMax} characters.`;
  }

  let safeWebsite: string | undefined;
  if (typeof body.website === 'string' && body.website.trim()) {
    const rawSite = body.website.trim();
    if (rawSite.length > PARTNER_FIELD_LIMITS.websiteMax) {
      errors.website = `Website URL must not exceed ${PARTNER_FIELD_LIMITS.websiteMax} characters.`;
    } else {
      try {
        const parsed = new URL(/^https?:\/\//i.test(rawSite) ? rawSite : `https://${rawSite}`);
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
          errors.website = 'Website URL must use http or https.';
        } else {
          safeWebsite = parsed.toString();
        }
      } catch {
        errors.website = 'Website URL is malformed.';
      }
    }
  }

  const hasConsent = body.consent === true || body.consentGiven === true;
  if (!hasConsent) {
    errors.consentGiven = 'Explicit DPDP privacy consent is required before submitting a partner application.';
  }

  if (Object.keys(errors).length > 0) {
    return { isValid: false, errors };
  }

  const sanitized: Record<string, unknown> = {
    fullName,
    organization,
    email: rawEmail,
    phone: cleanPhoneNumber(rawPhone),
    category,
    timeline,
    collaborationProposal: proposal,
    consentGiven: true,
  };
  if (designation) sanitized.designation = designation;
  if (city) sanitized.city = city;
  if (safeWebsite) sanitized.website = safeWebsite;

  return { isValid: true, errors: {}, sanitized };
}

export function formatExportText(input: LeadFormInput, submissionId: string): string {
  const timestamp = new Date().toISOString();
  return `=== DHANEXA TECHNOLOGIES LEAD DISCOVERY BRIEF ===
Reference ID: ${submissionId}
Timestamp: ${timestamp}
Type: ${input.type === 'demo_request' ? 'College ERP Demo Request' : 'Service Consultation Enquiry'}

CONTACT INFORMATION:
- Name: ${input.name.trim()}
- Phone: ${cleanPhoneNumber(input.phone)}
- Email: ${input.email.trim()}
- Institution/Company: ${input.organization.trim()}

PROJECT / SERVICE SCOPE:
- Target Service: ${input.serviceName || input.serviceId || 'General Technology Consultation'}
${input.institutionType ? `- Institution Type: ${input.institutionType}\n` : ''}${input.preferredDate ? `- Preferred Demo Date: ${input.preferredDate}\n` : ''}${input.preferredTime ? `- Preferred Demo Slot: ${input.preferredTime}\n` : ''}- Requirements & Message:
${input.message?.trim() || 'No additional note provided.'}

OFFICIAL DHANEXA HEADQUARTERS:
Dhanexa Technologies Pvt. Ltd., 3rd Floor, O-Hub, Chandaka Industrial Estate, SEZ, Patia, Bhubaneswar, Odisha 751024
Direct Helpline: +91 82801 16812 | Email: info@dhanexatechnologies.site
==================================================`;
}
