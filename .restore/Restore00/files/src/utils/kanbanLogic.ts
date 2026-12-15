import { EnquirySubmission, LeadPriority, LeadStatus } from '../types/index.ts';

export type KanbanStageId = 'new' | 'in_progress' | 'closed';

export interface KanbanStageDefinition {
  id: KanbanStageId;
  label: string;
  targetStatus: LeadStatus;
  description: string;
  emptyHint: string;
}

export const KANBAN_STAGES: readonly KanbanStageDefinition[] = [
  {
    id: 'new',
    label: 'New',
    targetStatus: 'new',
    description: 'Incoming enquiries and demo bookings awaiting initial response',
    emptyHint: 'No new leads right now. Drop a card here to reopen it as New.',
  },
  {
    id: 'in_progress',
    label: 'In Progress',
    targetStatus: 'in_discussion',
    description: 'Contacted, scheduled for demo, or actively in discussion',
    emptyHint: 'No leads in progress. Drag a lead here once outreach begins.',
  },
  {
    id: 'closed',
    label: 'Closed',
    targetStatus: 'closed',
    description: 'Completed, converted, or resolved enquiries',
    emptyHint: 'No closed leads yet. Drop finished leads here to archive them.',
  },
] as const;

export interface KanbanFilterOptions {
  searchQuery?: string;
  priorityFilter?: 'all' | LeadPriority;
  typeFilter?: 'all' | 'general_enquiry' | 'demo_request';
}

export interface KanbanStageCounts {
  new: number;
  in_progress: number;
  closed: number;
  total: number;
}

export interface OptimisticStageMoveResult {
  nextLeads: EnquirySubmission[];
  movedLead: EnquirySubmission | null;
  nextStatus: LeadStatus | null;
  changed: boolean;
}

/**
 * Maps canonical Firestore LeadStatus values into the 3 Employee Portal Kanban columns:
 * - 'new' -> 'new'
 * - 'contacted' | 'demo_scheduled' | 'in_discussion' -> 'in_progress'
 * - 'closed' -> 'closed'
 */
export function mapLeadStatusToKanbanStage(status: LeadStatus | string | undefined): KanbanStageId {
  switch (status) {
    case 'new':
      return 'new';
    case 'contacted':
    case 'demo_scheduled':
    case 'in_discussion':
    case 'in_progress':
      return 'in_progress';
    case 'closed':
      return 'closed';
    default:
      return 'new';
  }
}

/**
 * Maps an Employee Portal Kanban column to the canonical Firestore LeadStatus value
 * accepted by firestore.rules (`['new', 'contacted', 'demo_scheduled', 'in_discussion', 'closed']`).
 */
export function mapKanbanStageToLeadStatus(stage: KanbanStageId): LeadStatus {
  switch (stage) {
    case 'new':
      return 'new';
    case 'in_progress':
      return 'in_discussion';
    case 'closed':
      return 'closed';
  }
}

export function getKanbanStageLabel(stage: KanbanStageId): string {
  const found = KANBAN_STAGES.find((s) => s.id === stage);
  return found ? found.label : 'New';
}

export function formatLeadSubStatus(status: LeadStatus | string | undefined): string {
  switch (status) {
    case 'new':
      return 'New';
    case 'contacted':
      return 'Contacted';
    case 'demo_scheduled':
      return 'Demo Scheduled';
    case 'in_discussion':
      return 'In Discussion';
    case 'closed':
      return 'Closed';
    default:
      return 'New';
  }
}

export function normalizeKanbanPriority(priority: LeadPriority | string | undefined): LeadPriority {
  if (priority === 'high' || priority === 'medium' || priority === 'low') {
    return priority;
  }
  return 'medium';
}

/**
 * Filters active (non-soft-deleted) leads by search text, priority, and request type.
 */
export function filterKanbanLeads(
  leads: readonly EnquirySubmission[],
  options: KanbanFilterOptions = {}
): EnquirySubmission[] {
  const query = (options.searchQuery || '').trim().toLowerCase();
  const priorityFilter = options.priorityFilter || 'all';
  const typeFilter = options.typeFilter || 'all';

  return leads.filter((lead) => {
    if (lead.deletedAt) return false;

    if (priorityFilter !== 'all') {
      const normalizedPriority = normalizeKanbanPriority(lead.priority);
      if (normalizedPriority !== priorityFilter) return false;
    }

    if (typeFilter !== 'all' && lead.type !== typeFilter) {
      return false;
    }

    if (query) {
      const haystack = [
        lead.name,
        lead.organization,
        lead.email,
        lead.phone,
        lead.serviceName,
        lead.id,
        lead.message,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      if (!haystack.includes(query)) return false;
    }

    return true;
  });
}

function getLeadSortTime(lead: EnquirySubmission): number {
  const primary = Date.parse(lead.createdAt || '');
  if (!Number.isNaN(primary)) return primary;
  const fallback = Date.parse(lead.updatedAt || '');
  return Number.isNaN(fallback) ? 0 : fallback;
}

/**
 * Groups active leads into the 3 Kanban columns, ordered newest-first in each column.
 */
export function groupLeadsByKanbanStage(
  leads: readonly EnquirySubmission[]
): Record<KanbanStageId, EnquirySubmission[]> {
  const grouped: Record<KanbanStageId, EnquirySubmission[]> = {
    new: [],
    in_progress: [],
    closed: [],
  };

  for (const lead of leads) {
    if (lead.deletedAt) continue;
    const stage = mapLeadStatusToKanbanStage(lead.status);
    grouped[stage].push(lead);
  }

  for (const stage of ['new', 'in_progress', 'closed'] as const) {
    grouped[stage].sort((a, b) => getLeadSortTime(b) - getLeadSortTime(a));
  }

  return grouped;
}

export function computeKanbanStageCounts(leads: readonly EnquirySubmission[]): KanbanStageCounts {
  const counts: KanbanStageCounts = {
    new: 0,
    in_progress: 0,
    closed: 0,
    total: 0,
  };

  for (const lead of leads) {
    if (lead.deletedAt) continue;
    const stage = mapLeadStatusToKanbanStage(lead.status);
    counts[stage] += 1;
    counts.total += 1;
  }

  return counts;
}

/**
 * Applies an optimistic Kanban stage move for a single lead.
 * Returns `changed: false` if the lead does not exist or already belongs to `targetStage`.
 */
export function applyOptimisticLeadStageMove(
  leads: readonly EnquirySubmission[],
  leadId: string,
  targetStage: KanbanStageId,
  nowIso: string = new Date().toISOString()
): OptimisticStageMoveResult {
  const existing = leads.find((item) => item.id === leadId && !item.deletedAt);
  if (!existing) {
    return {
      nextLeads: [...leads],
      movedLead: null,
      nextStatus: null,
      changed: false,
    };
  }

  const currentStage = mapLeadStatusToKanbanStage(existing.status);
  if (currentStage === targetStage) {
    return {
      nextLeads: [...leads],
      movedLead: existing,
      nextStatus: existing.status,
      changed: false,
    };
  }

  const nextStatus = mapKanbanStageToLeadStatus(targetStage);
  let movedLead: EnquirySubmission | null = null;

  const nextLeads = leads.map((item) => {
    if (item.id !== leadId) return item;
    movedLead = {
      ...item,
      status: nextStatus,
      updatedAt: nowIso,
    };
    return movedLead;
  });

  return {
    nextLeads,
    movedLead,
    nextStatus,
    changed: true,
  };
}
