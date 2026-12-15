import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeEmployeeDocumentForCleanup,
  formatEmployeeIdBadge,
  formatJoiningCalendarDate,
  formatUsersExportCsv,
  omitRedundantUid,
  resolveMemberSinceInfo,
  shouldHideRawTargetId,
} from './accountProfileLogic.ts';

test('formatEmployeeIdBadge replaces Employee Staff with Employee ID cleanly', () => {
  assert.equal(formatEmployeeIdBadge('0005'), 'Employee ID · 0005');
  assert.equal(formatEmployeeIdBadge(' 0008 '), 'Employee ID · 0008');
  assert.equal(formatEmployeeIdBadge(''), 'Employee ID');
  assert.equal(formatEmployeeIdBadge(null), 'Employee ID');
  assert.equal(formatEmployeeIdBadge('0005').includes('Staff'), false);
});

test('formatJoiningCalendarDate computes exact weekday and date for every employee joiningDate', () => {
  // Annada (0004) & Anil (0005): 2026-11-03 is Tuesday
  assert.match(formatJoiningCalendarDate('2026-11-03'), /^Tue,\s*03 Nov,?\s*2026$/);
  // Nihar (0006): 2026-11-06 is Friday
  assert.match(formatJoiningCalendarDate('2026-11-06'), /^Fri,\s*06 Nov,?\s*2026$/);
  // Kashish (0007): 2026-11-11 is Wednesday
  assert.match(formatJoiningCalendarDate('2026-11-11'), /^Wed,\s*11 Nov,?\s*2026$/);
  // Subhashish (0008): 2026-11-22 is Sunday
  assert.match(formatJoiningCalendarDate('2026-11-22'), /^Sun,\s*22 Nov,?\s*2026$/);
});

test('resolveMemberSinceInfo always prefers employee joiningDate over first-login createdAt', () => {
  // Anil (0005): joined 2026-11-03, but first logged in on 2026-11-21
  const anil = resolveMemberSinceInfo({
    isAdmin: true,
    isEmployee: true,
    isEmployeeStaffOnly: true,
    employeeProfile: { joiningDate: '2026-11-03', createdAt: '2026-11-21T10:00:00.000Z' },
    adminMember: null,
    userProfile: { createdAt: '2026-11-21T10:00:00.000Z' },
  });
  assert.equal(anil.label, 'Member Since');
  assert.equal(anil.source, 'joining_date');
  assert.match(anil.displayDate, /^Tue,\s*03 Nov,?\s*2026$/);

  // Founder & CEO (0008, Super Admin + Employee) also shows joiningDate
  const founder = resolveMemberSinceInfo({
    isAdmin: true,
    isEmployee: true,
    isEmployeeStaffOnly: false,
    employeeProfile: { joiningDate: '2026-11-22', createdAt: '2026-11-22T05:00:00.000Z' },
    adminMember: { createdAt: '2026-11-22T05:00:00.000Z' },
    userProfile: { createdAt: '2026-11-22T05:00:00.000Z' },
  });
  assert.equal(founder.label, 'Member Since');
  assert.equal(founder.source, 'joining_date');
  assert.match(founder.displayDate, /^Sun,\s*22 Nov,?\s*2026$/);

  // Regular non-employee portal member uses userProfile.createdAt
  const customer = resolveMemberSinceInfo({
    isAdmin: false,
    isEmployee: false,
    isEmployeeStaffOnly: false,
    employeeProfile: null,
    adminMember: null,
    userProfile: { createdAt: '2026-11-20T12:00:00.000Z' },
  });
  assert.equal(customer.label, 'Member Since');
  assert.equal(customer.source, 'user_created');
  assert.ok(customer.displayDate.includes('2026'));
});

test('omitRedundantUid, shouldHideRawTargetId, and formatUsersExportCsv remove unnecessary UIDs', () => {
  const cleaned = omitRedundantUid({
    uid: 'nbBDtAWnWtaonyuJJ38eopp8AE62',
    email: 'anilkumarnayak8765@gmail.com',
    displayName: 'Anil Kumar Nayak',
  });
  assert.equal('uid' in cleaned, false);
  assert.equal(cleaned.email, 'anilkumarnayak8765@gmail.com');

  assert.equal(shouldHideRawTargetId('users', 'nbBDtAWnWtaonyuJJ38eopp8AE62'), true);
  assert.equal(shouldHideRawTargetId('admins', 'nbBDtAWnWtaonyuJJ38eopp8AE62'), true);
  assert.equal(shouldHideRawTargetId('leads', 'LEAD-1763800000'), false);
  assert.equal(shouldHideRawTargetId('leads', 'nbBDtAWnWtaonyuJJ38eopp8AE62'), true);

  const csv = formatUsersExportCsv([
    {
      uid: 'nbBDtAWnWtaonyuJJ38eopp8AE62',
      email: 'anilkumarnayak8765@gmail.com',
      displayName: 'Anil Kumar Nayak',
      role: 'user',
      active: true,
      createdAt: '2026-11-21T10:00:00.000Z',
    },
  ]);
  assert.equal(csv.includes('UID'), false);
  assert.equal(csv.includes('nbBDtAWnWtaonyuJJ38eopp8AE62'), false);
  assert.equal(csv.includes('anilkumarnayak8765@gmail.com'), true);
});

test('analyzeEmployeeDocumentForCleanup flags redundant uid and unnormalized fields', () => {
  const dirty = analyzeEmployeeDocumentForCleanup({
    uid: 'nbBDtAWnWtaonyuJJ38eopp8AE62',
    fullName: '  Anil Kumar Nayak ',
    email: 'AnilKumarNayak8765@gmail.com',
    phone: '8596905530',
    department: 'Engineering',
    designation: 'Software Developer',
    joiningDate: '2026-11-03T00:00:00.000Z',
  });
  assert.equal(dirty.needsUpdate, true);
  assert.equal(dirty.hasRedundantUid, true);
  assert.equal(dirty.fieldsPatch.fullName, 'Anil Kumar Nayak');
  assert.equal(dirty.fieldsPatch.email, 'anilkumarnayak8765@gmail.com');
  assert.equal(dirty.fieldsPatch.joiningDate, '2026-11-03');

  const clean = analyzeEmployeeDocumentForCleanup({
    fullName: 'Anil Kumar Nayak',
    email: 'anilkumarnayak8765@gmail.com',
    phone: '+91 85969 05530',
    department: 'Engineering',
    designation: 'Software Developer',
    joiningDate: '2026-11-03',
  });
  assert.equal(clean.needsUpdate, false);
  assert.equal(clean.hasRedundantUid, false);
});
