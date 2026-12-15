import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addDaysToDateKey,
  analyzeResignationsForMigration,
  canEditClearanceInStatus,
  canEmployeeWithdrawStatus,
  canUploadLettersInStatus,
  computeActionNeededResignationCount,
  computeClearanceProgress,
  filterAndSortAdminResignations,
  getValidNextStatuses,
  isLwdNoticeOverrideMismatch,
  normalizeResignationStatus,
  validateArchiveAction,
  validateOptimisticConcurrency,
  validateResignationSubmission,
  validateStatusTransition,
} from './resignationWorkflowLogic.ts';
import { ResignationRequest } from '../types/index.ts';

function makeResignation(overrides: Partial<ResignationRequest> = {}): ResignationRequest {
  return {
    id: 'resign_1',
    employeeUid: 'emp_uid_1',
    employeeId: '0007',
    employeeName: 'Kashish Agarwal',
    department: 'Engineering',
    designation: 'Software Developer',
    reasonCategory: 'better_opportunity',
    submittedDate: '2026-12-05',
    proposedLastWorkingDay: '2027-01-04',
    noticePeriodDays: 30,
    reason: 'Accepted a senior engineering role with a new company.',
    status: 'submitted',
    exitChecklist: {
      laptopReturned: false,
      idCardReturned: false,
      accessRevoked: false,
      handoverDone: false,
      noDuesCleared: false,
    },
    archived: false,
    createdAt: '2026-12-05T10:00:00.000Z',
    updatedAt: '2026-12-05T10:00:00.000Z',
    ...overrides,
  };
}

test('1 & 2. Submission validation enforces category, 10-char details, non-past LWD, and one-active rule', () => {
  const valid = validateResignationSubmission({
    reasonCategory: 'better_opportunity',
    reason: 'Moving to a different role for career growth.',
    proposedLastWorkingDay: '2027-01-04',
    existingResignations: [makeResignation({ status: 'withdrawn' })],
    todayDateKey: '2026-12-05',
  });
  assert.equal(valid.isValid, true);

  const duplicateBlocked = validateResignationSubmission({
    reasonCategory: 'personal',
    reason: 'Personal reasons requiring time off.',
    proposedLastWorkingDay: '2027-01-04',
    existingResignations: [makeResignation({ status: 'notice_period' })],
    todayDateKey: '2026-12-05',
  });
  assert.equal(duplicateBlocked.isValid, false);
  assert.ok(duplicateBlocked.errors.active);

  const pastDateAndShortReason = validateResignationSubmission({
    reasonCategory: 'personal',
    reason: 'short',
    proposedLastWorkingDay: '2026-12-01',
    existingResignations: [],
    todayDateKey: '2026-12-05',
  });
  assert.equal(pastDateAndShortReason.isValid, false);
  assert.ok(pastDateAndShortReason.errors.reason);
  assert.ok(pastDateAndShortReason.errors.proposedLastWorkingDay);
});

test('3. Status transition matrix and Accept/Reject rules are strictly enforced', () => {
  assert.deepEqual(getValidNextStatuses('submitted'), ['under_review', 'rejected', 'withdrawn']);
  assert.deepEqual(getValidNextStatuses('under_review'), ['notice_period', 'rejected', 'withdrawn']);
  assert.deepEqual(getValidNextStatuses('notice_period'), ['completed', 'withdrawn']);
  assert.deepEqual(getValidNextStatuses('completed'), []);
  assert.deepEqual(getValidNextStatuses('rejected'), []);
  assert.deepEqual(getValidNextStatuses('withdrawn'), []);

  // Skipping under_review -> notice_period from submitted is blocked
  const skipStep = validateStatusTransition({
    currentStatus: 'submitted',
    targetStatus: 'notice_period',
    actorRole: 'hr_admin',
    approvedLastWorkingDay: '2027-01-04',
    noticePeriodDays: 30,
    todayDateKey: '2026-12-05',
  });
  assert.equal(skipStep.valid, false);

  // Accepting without LWD is blocked
  const acceptNoLwd = validateStatusTransition({
    currentStatus: 'under_review',
    targetStatus: 'notice_period',
    actorRole: 'hr_admin',
    approvedLastWorkingDay: '',
    noticePeriodDays: 30,
    todayDateKey: '2026-12-05',
  });
  assert.equal(acceptNoLwd.valid, false);

  // Accepting with overridden LWD requires override note
  assert.equal(
    isLwdNoticeOverrideMismatch({
      baseDateKey: '2026-12-05',
      approvedLastWorkingDay: '2026-12-20',
      noticePeriodDays: 30,
    }),
    true
  );
  const acceptOverrideNoNote = validateStatusTransition({
    currentStatus: 'under_review',
    targetStatus: 'notice_period',
    actorRole: 'hr_admin',
    baseDateKey: '2026-12-05',
    approvedLastWorkingDay: '2026-12-20',
    noticePeriodDays: 30,
    note: '',
    todayDateKey: '2026-12-05',
  });
  assert.equal(acceptOverrideNoNote.valid, false);

  const acceptConsistent = validateStatusTransition({
    currentStatus: 'under_review',
    targetStatus: 'notice_period',
    actorRole: 'hr_admin',
    baseDateKey: '2026-12-05',
    approvedLastWorkingDay: addDaysToDateKey('2026-12-05', 30),
    noticePeriodDays: 30,
    todayDateKey: '2026-12-05',
  });
  assert.equal(acceptConsistent.valid, true);

  // Rejecting without 5-char reason is blocked
  const rejectShort = validateStatusTransition({
    currentStatus: 'under_review',
    targetStatus: 'rejected',
    actorRole: 'hr_admin',
    rejectionReason: 'no',
  });
  assert.equal(rejectShort.valid, false);

  const rejectOk = validateStatusTransition({
    currentStatus: 'under_review',
    targetStatus: 'rejected',
    actorRole: 'hr_admin',
    rejectionReason: 'Employee agreed to continue after retention discussion.',
  });
  assert.equal(rejectOk.valid, true);
});

test('4. Completion blocks when checklist items are pending or approved LWD is in the future', () => {
  const blocked = validateStatusTransition({
    currentStatus: 'notice_period',
    targetStatus: 'completed',
    actorRole: 'hr_admin',
    approvedLastWorkingDay: '2027-01-04',
    todayDateKey: '2026-12-05',
    clearance: {
      laptopReturned: true,
      idCardReturned: true,
      accessRevoked: false,
      handoverDone: true,
      noDuesCleared: false,
    },
  });
  assert.equal(blocked.valid, false);
  assert.equal(blocked.blockers?.length, 3);

  const allowed = validateStatusTransition({
    currentStatus: 'notice_period',
    targetStatus: 'completed',
    actorRole: 'hr_admin',
    approvedLastWorkingDay: '2026-12-05',
    todayDateKey: '2026-12-05',
    clearance: {
      laptopReturned: true,
      idCardReturned: true,
      accessRevoked: true,
      handoverDone: true,
      noDuesCleared: true,
    },
  });
  assert.equal(allowed.valid, true);
});

test('5 & 7. Final statuses lock edits unless Super Admin Reopen; employee withdraw allowed in all 3 active statuses only', () => {
  // HR cannot modify completed
  const hrModifyFinal = validateStatusTransition({
    currentStatus: 'completed',
    targetStatus: 'under_review',
    actorRole: 'hr_admin',
  });
  assert.equal(hrModifyFinal.valid, false);

  // HR cannot reopen
  const hrReopen = validateStatusTransition({
    currentStatus: 'rejected',
    targetStatus: 'under_review',
    actorRole: 'hr_admin',
    isReopen: true,
    note: 'Reopening for second review',
  });
  assert.equal(hrReopen.valid, false);

  // Super Admin reopen without reason blocked
  const superReopenNoReason = validateStatusTransition({
    currentStatus: 'withdrawn',
    targetStatus: 'under_review',
    actorRole: 'super_admin',
    isReopen: true,
    note: 'no',
  });
  assert.equal(superReopenNoReason.valid, false);

  // Super Admin reopen with reason succeeds
  const superReopenOk = validateStatusTransition({
    currentStatus: 'rejected',
    targetStatus: 'under_review',
    actorRole: 'super_admin',
    isReopen: true,
    note: 'Employee escalated request for formal HR reconsideration.',
  });
  assert.equal(superReopenOk.valid, true);

  // Employee withdraw works in submitted, under_review, notice_period; blocked in completed/rejected/withdrawn
  assert.equal(canEmployeeWithdrawStatus('submitted'), true);
  assert.equal(canEmployeeWithdrawStatus('under_review'), true);
  assert.equal(canEmployeeWithdrawStatus('notice_period'), true);
  assert.equal(canEmployeeWithdrawStatus('completed'), false);
  assert.equal(canEmployeeWithdrawStatus('rejected'), false);
  assert.equal(canEmployeeWithdrawStatus('withdrawn'), false);

  const empWithdrawNotice = validateStatusTransition({
    currentStatus: 'notice_period',
    targetStatus: 'withdrawn',
    actorRole: 'employee',
  });
  assert.equal(empWithdrawNotice.valid, true);

  const empWithdrawCompleted = validateStatusTransition({
    currentStatus: 'completed',
    targetStatus: 'withdrawn',
    actorRole: 'employee',
  });
  assert.equal(empWithdrawCompleted.valid, false);
});

test('Clearance editability, letter upload gating, archiving, concurrency, filtering, sorting, and migration', () => {
  assert.equal(canEditClearanceInStatus('notice_period'), true);
  assert.equal(canEditClearanceInStatus('under_review'), false);
  assert.equal(canEditClearanceInStatus('completed'), false);

  assert.equal(canUploadLettersInStatus('completed'), true);
  assert.equal(canUploadLettersInStatus('notice_period'), false);

  const progress = computeClearanceProgress({
    laptopReturned: true,
    idCardReturned: true,
    accessRevoked: true,
    handoverDone: false,
    noDuesCleared: false,
  });
  assert.equal(progress.completedCount, 3);
  assert.equal(progress.totalCount, 5);
  assert.equal(progress.percent, 60);

  // Archive Super Admin only + mandatory reason
  assert.equal(validateArchiveAction({ actorRole: 'hr_admin', archiveReason: 'Old test' }).valid, false);
  assert.equal(validateArchiveAction({ actorRole: 'super_admin', archiveReason: 'abc' }).valid, false);
  assert.equal(
    validateArchiveAction({ actorRole: 'super_admin', archiveReason: 'Duplicate test submission' }).valid,
    true
  );

  // Optimistic concurrency
  assert.equal(validateOptimisticConcurrency('2026-12-05T10:00:00Z', '2026-12-05T10:00:00Z').ok, true);
  assert.equal(validateOptimisticConcurrency('2026-12-05T10:05:00Z', '2026-12-05T10:00:00Z').ok, false);

  // Badge count = submitted + under_review (excluding notice_period & archived)
  const list = [
    makeResignation({ id: 'r1', status: 'submitted', proposedLastWorkingDay: '2027-01-10' }),
    makeResignation({ id: 'r2', status: 'under_review', proposedLastWorkingDay: '2027-01-02' }),
    makeResignation({ id: 'r3', status: 'notice_period', approvedLastWorkingDay: '2026-12-20' }),
    makeResignation({ id: 'r4', status: 'submitted', archived: true }),
    makeResignation({ id: 'r5', status: 'completed', approvedLastWorkingDay: '2026-11-30' }),
  ];
  assert.equal(computeActionNeededResignationCount(list), 2);

  // Nearest LWD first sorting & active/closed filtering
  const activeSorted = filterAndSortAdminResignations(list, { group: 'active', showArchived: false });
  assert.deepEqual(
    activeSorted.map((r) => r.id),
    ['r3', 'r2', 'r1']
  );
  const closedSorted = filterAndSortAdminResignations(list, { group: 'closed', showArchived: false });
  assert.deepEqual(
    closedSorted.map((r) => r.id),
    ['r5']
  );

  // Legacy migration & audit (maps Accepted -> notice_period, flags duplicates & junk text without deleting)
  assert.equal(normalizeResignationStatus('Accepted'), 'notice_period');
  assert.equal(normalizeResignationStatus('Notice Period'), 'notice_period');
  assert.equal(normalizeResignationStatus('Under Review'), 'under_review');

  const audit = analyzeResignationsForMigration([
    makeResignation({
      id: 'leg1',
      status: 'accepted',
      reasonCategory: undefined,
      reason: 'hihiihihiihii',
      exitChecklist: {
        laptopReturned: true,
        idCardReturned: true,
        noDuesCleared: true,
        experienceLetterIssued: true,
      },
    }),
    makeResignation({
      id: 'leg2',
      status: 'submitted',
      reason: 'Another active resignation for same employee.',
    }),
  ]);
  assert.equal(audit.recordsNeedingMigration.length, 2);
  assert.equal(audit.recordsNeedingMigration[0].patch.status, 'notice_period');
  assert.equal(audit.duplicateActiveEmployees.length, 1);
  assert.equal(audit.junkTestRecords.length, 1);
});
