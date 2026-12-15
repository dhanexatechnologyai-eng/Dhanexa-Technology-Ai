import {
  DataPrivacyRequest,
  EnquirySubmission,
  PartnerSubmission,
  UserProfile,
} from '../types/index.ts';

function normalizeEmail(email?: string | null): string {
  return (email || '').trim().toLowerCase();
}

function toTimestampMs(iso?: string): number {
  if (!iso) return 0;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : 0;
}

/**
 * Finds all active leads/demo bookings submitted by a specific user (matched by UID or email).
 */
export function findUserLinkedLeads(
  identity: { uid?: string; email?: string | null },
  leads: EnquirySubmission[]
): EnquirySubmission[] {
  const uid = (identity.uid || '').trim();
  const email = normalizeEmail(identity.email);
  return leads
    .filter((lead) => {
      if (lead.deletedAt) return false;
      if (uid && lead.userId && lead.userId === uid) return true;
      if (email) {
        if (normalizeEmail(lead.email) === email) return true;
        if (normalizeEmail(lead.userEmail) === email) return true;
      }
      return false;
    })
    .sort((a, b) => toTimestampMs(b.createdAt) - toTimestampMs(a.createdAt));
}

/**
 * Finds all active partner applications submitted by a specific user (matched by UID or email).
 */
export function findUserLinkedPartners(
  identity: { uid?: string; email?: string | null },
  partners: PartnerSubmission[]
): PartnerSubmission[] {
  const uid = (identity.uid || '').trim();
  const email = normalizeEmail(identity.email);
  return partners
    .filter((partner) => {
      if (partner.deletedAt) return false;
      if (uid && partner.userId && partner.userId === uid) return true;
      if (email) {
        if (normalizeEmail(partner.email) === email) return true;
        if (normalizeEmail(partner.userEmail) === email) return true;
      }
      return false;
    })
    .sort((a, b) => toTimestampMs(b.createdAt) - toTimestampMs(a.createdAt));
}

/**
 * Finds all DPDP privacy/erasure tickets associated with a specific user.
 */
export function findUserPrivacyRequests(
  identity: { uid?: string; email?: string | null },
  requests: DataPrivacyRequest[]
): DataPrivacyRequest[] {
  const uid = (identity.uid || '').trim();
  const email = normalizeEmail(identity.email);
  return requests
    .filter((req) => {
      if (uid && req.userId === uid) return true;
      if (email && normalizeEmail(req.userEmail) === email) return true;
      return false;
    })
    .sort((a, b) => toTimestampMs(b.createdAt) - toTimestampMs(a.createdAt));
}

/**
 * Determines whether a privacy request corresponds to a customer who self-deleted their account.
 */
export function isSelfDeletedAccountRequest(
  req: DataPrivacyRequest,
  activeUserUids: Set<string>
): boolean {
  if (req.requestType !== 'erasure') return false;
  const detailsLower = (req.details || '').toLowerCase();
  if (
    detailsLower.includes('self-service') ||
    detailsLower.includes('profile deleted immediately') ||
    detailsLower.includes('account erasure completed by user')
  ) {
    return true;
  }
  return Boolean(req.userId && !activeUserUids.has(req.userId));
}

export type PrivacyRequestFilterTab = 'all' | 'open' | 'self_deleted' | 'completed';
export type PrivacyRequestStage = 'new' | 'open_pending' | 'resolved';

/**
 * Classifies a DPDP privacy/erasure request into its exclusive workflow stage:
 * - 'resolved': status is 'completed' or 'rejected'
 * - 'open_pending': status is 'in_progress', OR status is 'open' and already updated by an admin
 * - 'new': brand-new incoming request (status === 'open') that has not been updated yet
 */
export function classifyPrivacyRequestStage(req: DataPrivacyRequest): PrivacyRequestStage {
  if (req.status === 'completed' || req.status === 'rejected') {
    return 'resolved';
  }
  if (req.status === 'in_progress') {
    return 'open_pending';
  }
  const hasAdminNote = Boolean((req.resolutionNote || '').trim());
  const wasUpdatedAfterCreation =
    Boolean(req.updatedAt && req.createdAt) &&
    req.updatedAt !== req.createdAt &&
    toTimestampMs(req.updatedAt) > toTimestampMs(req.createdAt);

  if (hasAdminNote || wasUpdatedAfterCreation) {
    return 'open_pending';
  }
  return 'new';
}

/**
 * Evaluates whether a DPDP privacy/erasure ticket belongs in the given admin filter tab.
 * - 'all' (All Requests): ONLY new / unreviewed incoming requests not yet updated by an admin
 * - 'open' (Open / Pending): requests triaged/updated as Open or In Progress
 * - 'self_deleted' (Self-Deleted Accounts): requests where the user self-deleted their account
 * - 'completed' (Resolved): requests marked Completed or Rejected
 */
export function matchesPrivacyFilterTab(
  req: DataPrivacyRequest,
  tab: PrivacyRequestFilterTab,
  activeUserUids: Set<string>
): boolean {
  const stage = classifyPrivacyRequestStage(req);
  if (tab === 'all') {
    return stage === 'new';
  }
  if (tab === 'open') {
    return stage === 'open_pending';
  }
  if (tab === 'self_deleted') {
    return isSelfDeletedAccountRequest(req, activeUserUids);
  }
  return stage === 'resolved';
}

export function countOpenPrivacyRequests(requests: DataPrivacyRequest[]): number {
  return requests.filter((r) => r.status === 'open' || r.status === 'in_progress').length;
}

export interface UserDirectorySummary {
  activeRegisteredUsers: number;
  openPrivacyRequests: number;
  selfDeletedCount: number;
}

export function summarizeUserDirectoryCounts(
  users: UserProfile[],
  privacyRequests: DataPrivacyRequest[]
): UserDirectorySummary {
  const activeUsers = users.filter((u) => !u.deletedAt);
  const activeUidSet = new Set(activeUsers.map((u) => u.uid));
  const openPrivacyRequests = countOpenPrivacyRequests(privacyRequests);
  const selfDeletedCount = privacyRequests.filter((r) =>
    isSelfDeletedAccountRequest(r, activeUidSet)
  ).length;

  return {
    activeRegisteredUsers: activeUsers.length,
    openPrivacyRequests,
    selfDeletedCount,
  };
}
