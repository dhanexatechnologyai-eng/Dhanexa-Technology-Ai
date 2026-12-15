import test from 'node:test';
import assert from 'node:assert/strict';
import { EnquirySubmission } from '../types/index.ts';
import {
  applyOptimisticLeadStageMove,
  computeKanbanStageCounts,
  filterKanbanLeads,
  formatLeadSubStatus,
  getKanbanStageLabel,
  groupLeadsByKanbanStage,
  mapKanbanStageToLeadStatus,
  mapLeadStatusToKanbanStage,
} from './kanbanLogic.ts';

function makeLead(overrides: Partial<EnquirySubmission> = {}): EnquirySubmission {
  return {
    id: 'LEAD-101',
    createdAt: '2026-11-20T09:00:00.000Z',
    name: 'Suresh Mohanty',
    phone: '9876543210',
    email: 'suresh@utkalcollege.edu.in',
    organization: 'Utkal Degree College',
    serviceId: 'college-erp',
    serviceName: 'College ERP Suite',
    message: 'Need biometric attendance and parent SMS alerts.',
    status: 'new',
    priority: 'medium',
    type: 'general_enquiry',
    ...overrides,
  };
}

test('mapLeadStatusToKanbanStage maps all canonical Firestore statuses accurately', () => {
  assert.equal(mapLeadStatusToKanbanStage('new'), 'new');
  assert.equal(mapLeadStatusToKanbanStage('contacted'), 'in_progress');
  assert.equal(mapLeadStatusToKanbanStage('demo_scheduled'), 'in_progress');
  assert.equal(mapLeadStatusToKanbanStage('in_discussion'), 'in_progress');
  assert.equal(mapLeadStatusToKanbanStage('closed'), 'closed');
  assert.equal(mapLeadStatusToKanbanStage('unknown_value'), 'new');
});

test('mapKanbanStageToLeadStatus produces Firestore-validated LeadStatus values', () => {
  assert.equal(mapKanbanStageToLeadStatus('new'), 'new');
  assert.equal(mapKanbanStageToLeadStatus('in_progress'), 'in_discussion');
  assert.equal(mapKanbanStageToLeadStatus('closed'), 'closed');
  assert.equal(getKanbanStageLabel('in_progress'), 'In Progress');
  assert.equal(formatLeadSubStatus('demo_scheduled'), 'Demo Scheduled');
});

test('filterKanbanLeads excludes soft-deleted leads and filters by query, priority, and type', () => {
  const leads: EnquirySubmission[] = [
    makeLead({
      id: 'L1',
      name: 'Anita Das',
      organization: 'Kalinga Tech',
      priority: 'high',
      type: 'demo_request',
      status: 'new',
    }),
    makeLead({
      id: 'L2',
      name: 'Ramesh Swain',
      organization: 'Bhubaneswar Logistics',
      priority: 'low',
      type: 'general_enquiry',
      status: 'contacted',
    }),
    makeLead({
      id: 'L3',
      name: 'Deleted Lead',
      deletedAt: '2026-11-21T00:00:00.000Z',
      priority: 'high',
      type: 'demo_request',
    }),
  ];

  assert.equal(filterKanbanLeads(leads).length, 2);
  assert.deepEqual(
    filterKanbanLeads(leads, { searchQuery: 'kalinga' }).map((l) => l.id),
    ['L1']
  );
  assert.deepEqual(
    filterKanbanLeads(leads, { priorityFilter: 'low' }).map((l) => l.id),
    ['L2']
  );
  assert.deepEqual(
    filterKanbanLeads(leads, { typeFilter: 'demo_request' }).map((l) => l.id),
    ['L1']
  );
});

test('groupLeadsByKanbanStage groups leads by stage and sorts newest first', () => {
  const leads: EnquirySubmission[] = [
    makeLead({ id: 'OLD-NEW', status: 'new', createdAt: '2026-11-18T08:00:00.000Z' }),
    makeLead({ id: 'RECENT-NEW', status: 'new', createdAt: '2026-11-21T08:00:00.000Z' }),
    makeLead({ id: 'PROG-1', status: 'contacted', createdAt: '2026-11-19T08:00:00.000Z' }),
    makeLead({ id: 'PROG-2', status: 'demo_scheduled', createdAt: '2026-11-20T08:00:00.000Z' }),
    makeLead({ id: 'DONE-1', status: 'closed', createdAt: '2026-11-17T08:00:00.000Z' }),
    makeLead({ id: 'SOFT-DEL', status: 'closed', deletedAt: '2026-11-21T10:00:00.000Z' }),
  ];

  const grouped = groupLeadsByKanbanStage(leads);
  assert.deepEqual(
    grouped.new.map((l) => l.id),
    ['RECENT-NEW', 'OLD-NEW']
  );
  assert.deepEqual(
    grouped.in_progress.map((l) => l.id),
    ['PROG-2', 'PROG-1']
  );
  assert.deepEqual(
    grouped.closed.map((l) => l.id),
    ['DONE-1']
  );

  const counts = computeKanbanStageCounts(leads);
  assert.deepEqual(counts, { new: 2, in_progress: 2, closed: 1, total: 5 });
});

test('applyOptimisticLeadStageMove transitions stages and avoids redundant writes on same column', () => {
  const leads: EnquirySubmission[] = [
    makeLead({ id: 'L-NEW', status: 'new' }),
    makeLead({ id: 'L-DEMO', status: 'demo_scheduled' }),
  ];

  // Move 'new' -> 'in_progress' persists canonical 'in_discussion'
  const move1 = applyOptimisticLeadStageMove(
    leads,
    'L-NEW',
    'in_progress',
    '2026-11-21T12:00:00.000Z'
  );
  assert.equal(move1.changed, true);
  assert.equal(move1.nextStatus, 'in_discussion');
  assert.equal(move1.movedLead?.status, 'in_discussion');
  assert.equal(move1.movedLead?.updatedAt, '2026-11-21T12:00:00.000Z');
  assert.equal(move1.nextLeads[0].status, 'in_discussion');

  // Dropping a 'demo_scheduled' card back into 'in_progress' is a no-op (preserves sub-status)
  const noOp = applyOptimisticLeadStageMove(leads, 'L-DEMO', 'in_progress');
  assert.equal(noOp.changed, false);
  assert.equal(noOp.nextStatus, 'demo_scheduled');

  // Moving 'demo_scheduled' -> 'closed'
  const move2 = applyOptimisticLeadStageMove(
    leads,
    'L-DEMO',
    'closed',
    '2026-11-21T12:05:00.000Z'
  );
  assert.equal(move2.changed, true);
  assert.equal(move2.nextStatus, 'closed');
  assert.equal(move2.nextLeads[1].status, 'closed');

  // Unknown lead ID returns changed: false
  const missing = applyOptimisticLeadStageMove(leads, 'DOES-NOT-EXIST', 'closed');
  assert.equal(missing.changed, false);
  assert.equal(missing.movedLead, null);
});
