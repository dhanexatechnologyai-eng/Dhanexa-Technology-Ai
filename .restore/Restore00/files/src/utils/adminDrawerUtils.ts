import {
  EnquirySubmission,
  LEAD_PRIORITY_LIST,
  LeadPriority,
  PartnerSubmission,
} from '../types/index.ts';

export interface StatusBadgeStyle {
  key: string;
  label: string;
  badgeClass: string;
  dotClass: string;
}

export interface PriorityTagStyle {
  value: LeadPriority;
  label: string;
  shortLabel: string;
  badgeClass: string;
  activeButtonClass: string;
  dotClass: string;
  cardAccentClass: string;
}

export const DEFAULT_LEAD_PRIORITY: LeadPriority = 'medium';

const PRIORITY_TAG_MAP: Record<LeadPriority, PriorityTagStyle> = {
  high: {
    value: 'high',
    label: 'High',
    shortLabel: 'High',
    badgeClass: 'bg-rose-500/15 text-rose-400 border-rose-500/40',
    activeButtonClass:
      'bg-rose-500/20 text-rose-300 border-rose-500/60 shadow-sm font-bold',
    dotClass: 'bg-rose-400',
    cardAccentClass: 'ring-1 ring-rose-500/25',
  },
  medium: {
    value: 'medium',
    label: 'Medium',
    shortLabel: 'Med',
    badgeClass: 'bg-amber-500/15 text-amber-400 border-amber-500/40',
    activeButtonClass:
      'bg-amber-500/20 text-amber-300 border-amber-500/60 shadow-sm font-bold',
    dotClass: 'bg-amber-400',
    cardAccentClass: '',
  },
  low: {
    value: 'low',
    label: 'Low',
    shortLabel: 'Low',
    badgeClass: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/40',
    activeButtonClass:
      'bg-cyan-500/20 text-cyan-300 border-cyan-500/60 shadow-sm font-bold',
    dotClass: 'bg-cyan-400',
    cardAccentClass: '',
  },
};

export function isValidLeadPriority(value: unknown): value is LeadPriority {
  return (
    typeof value === 'string' &&
    (LEAD_PRIORITY_LIST as readonly string[]).includes(value.toLowerCase().trim())
  );
}

export function normalizeLeadPriority(value: unknown): LeadPriority {
  if (typeof value === 'string') {
    const normalized = value.toLowerCase().trim();
    if (normalized === 'high' || normalized === 'medium' || normalized === 'low') {
      return normalized;
    }
  }
  return DEFAULT_LEAD_PRIORITY;
}

export function getLeadPriorityConfig(priority?: LeadPriority | string | null): PriorityTagStyle {
  return PRIORITY_TAG_MAP[normalizeLeadPriority(priority)];
}

export function cycleLeadPriority(current?: LeadPriority | string | null): LeadPriority {
  const normalized = normalizeLeadPriority(current);
  const idx = LEAD_PRIORITY_LIST.indexOf(normalized);
  return LEAD_PRIORITY_LIST[(idx + 1) % LEAD_PRIORITY_LIST.length];
}

export function computeLeadPriorityCounts(
  leads: ReadonlyArray<Pick<EnquirySubmission, 'priority' | 'deletedAt'>>
): Record<LeadPriority, number> {
  const counts: Record<LeadPriority, number> = {
    high: 0,
    medium: 0,
    low: 0,
  };
  for (const lead of leads) {
    if (lead.deletedAt) continue;
    counts[normalizeLeadPriority(lead.priority)] += 1;
  }
  return counts;
}

const STATUS_BADGE_MAP: Record<string, StatusBadgeStyle> = {
  new: {
    key: 'new',
    label: 'New',
    badgeClass:
      'bg-emerald-500/15 text-emerald-400 border-emerald-500/40',
    dotClass: 'bg-emerald-400',
  },
  reviewed: {
    key: 'reviewed',
    label: 'Reviewed',
    badgeClass:
      'bg-cyan-500/15 text-cyan-400 border-cyan-500/40',
    dotClass: 'bg-cyan-400',
  },
  demo_scheduled: {
    key: 'scheduled',
    label: 'Scheduled',
    badgeClass:
      'bg-amber-500/15 text-amber-400 border-amber-500/40',
    dotClass: 'bg-amber-400',
  },
  scheduled: {
    key: 'scheduled',
    label: 'Scheduled',
    badgeClass:
      'bg-amber-500/15 text-amber-400 border-amber-500/40',
    dotClass: 'bg-amber-400',
  },
  shortlisted: {
    key: 'shortlisted',
    label: 'Shortlisted',
    badgeClass:
      'bg-purple-500/15 text-purple-400 border-purple-500/40',
    dotClass: 'bg-purple-400',
  },
  contacted: {
    key: 'contacted',
    label: 'Contacted',
    badgeClass:
      'bg-indigo-500/15 text-indigo-400 border-indigo-500/40',
    dotClass: 'bg-indigo-400',
  },
  in_discussion: {
    key: 'in_discussion',
    label: 'In Discussion',
    badgeClass:
      'bg-blue-500/15 text-blue-400 border-blue-500/40',
    dotClass: 'bg-blue-400',
  },
  closed: {
    key: 'closed',
    label: 'Closed',
    badgeClass:
      'bg-teal-500/15 text-teal-400 border-teal-500/40',
    dotClass: 'bg-teal-400',
  },
  partnered: {
    key: 'partnered',
    label: 'Partnered',
    badgeClass:
      'bg-teal-500/15 text-teal-400 border-teal-500/40',
    dotClass: 'bg-teal-400',
  },
  archived: {
    key: 'archived',
    label: 'Archived',
    badgeClass:
      'bg-slate-700/40 text-slate-400 border-slate-600/50',
    dotClass: 'bg-slate-400',
  },
};

export function getDrawerStatusBadgeConfig(status: string): StatusBadgeStyle {
  const normalized = (status || 'new').toLowerCase().trim();
  if (STATUS_BADGE_MAP[normalized]) {
    return STATUS_BADGE_MAP[normalized];
  }
  return {
    key: normalized,
    label: normalized.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
    badgeClass: 'bg-slate-800 text-slate-300 border-slate-700',
    dotClass: 'bg-slate-400',
  };
}

/**
 * Identifies newly arrived record IDs compared to previously observed IDs.
 * Call only after initial hydration so first-load records are not flagged as new arrivals.
 */
export function detectNewIncomingIds(
  previousKnownIds: ReadonlySet<string>,
  currentIds: string[]
): string[] {
  const incoming: string[] = [];
  for (const id of currentIds) {
    if (id && !previousKnownIds.has(id)) {
      incoming.push(id);
    }
  }
  return incoming;
}

/**
 * Merges parent-provided records with live Firestore records, giving precedence
 * to live Firestore documents, filtering out soft-deleted entries, and sorting newest-first.
 */
export function mergeLiveDrawerRecords<
  T extends { id: string; createdAt?: string; deletedAt?: string | null }
>(propRecords: T[], liveRecords: T[] | null): T[] {
  const byId = new Map<string, T>();

  for (const rec of propRecords) {
    if (rec && rec.id && !rec.deletedAt) {
      byId.set(rec.id, rec);
    }
  }

  if (liveRecords) {
    // When Firestore live data is active, prefer live snapshot values for matching IDs
    for (const rec of liveRecords) {
      if (rec && rec.id) {
        if (rec.deletedAt) {
          byId.delete(rec.id);
        } else {
          byId.set(rec.id, rec);
        }
      }
    }
  }

  return Array.from(byId.values()).sort((a, b) => {
    const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    return timeB - timeA;
  });
}

export function sortLeadsNewestFirst(leads: EnquirySubmission[]): EnquirySubmission[] {
  return [...leads].sort(
    (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
  );
}

export function sortPartnersNewestFirst(partners: PartnerSubmission[]): PartnerSubmission[] {
  return [...partners].sort(
    (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
  );
}

export interface HighlightSegment {
  text: string;
  match: boolean;
}

/**
 * Splits text into plain and matched segments for safe, XSS-free real-time search highlighting.
 */
export function splitHighlightSegments(text: string, query: string): HighlightSegment[] {
  const source = text || '';
  const trimmed = (query || '').trim();
  if (!source || !trimmed) {
    return source ? [{ text: source, match: false }] : [];
  }

  const lowerSource = source.toLowerCase();
  const lowerQuery = trimmed.toLowerCase();
  const segments: HighlightSegment[] = [];
  let cursor = 0;

  while (cursor < source.length) {
    const idx = lowerSource.indexOf(lowerQuery, cursor);
    if (idx === -1) {
      segments.push({ text: source.slice(cursor), match: false });
      break;
    }
    if (idx > cursor) {
      segments.push({ text: source.slice(cursor, idx), match: false });
    }
    segments.push({ text: source.slice(idx, idx + trimmed.length), match: true });
    cursor = idx + trimmed.length;
  }

  return segments;
}

