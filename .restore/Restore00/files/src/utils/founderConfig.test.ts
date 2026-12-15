import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FOUNDER_EXECUTIVE_PROFILE,
  filterEmployeesVisibleToRole,
  filterInvitesVisibleToRole,
  isFounderExecutiveEmail,
  isFounderExecutiveEmployee,
} from './founderConfig.ts';

test('FOUNDER_EXECUTIVE_PROFILE stores exact CEO & Founder details for Subhashish Dash (0008)', () => {
  assert.equal(FOUNDER_EXECUTIVE_PROFILE.fullName, 'Subhashish Dash');
  assert.equal(FOUNDER_EXECUTIVE_PROFILE.email, 'subhasishdash922@gmail.com');
  assert.equal(FOUNDER_EXECUTIVE_PROFILE.phone, '9124904845');
  assert.equal(FOUNDER_EXECUTIVE_PROFILE.designation, 'CEO & Founder');
  assert.equal(FOUNDER_EXECUTIVE_PROFILE.employeeId, '0008');
});

test('isFounderExecutiveEmail and isFounderExecutiveEmployee match case-insensitively', () => {
  assert.equal(isFounderExecutiveEmail('SubhasishDash922@gmail.com'), true);
  assert.equal(isFounderExecutiveEmail('annadapr.nayak@gmail.com'), false);
  assert.equal(
    isFounderExecutiveEmployee({ email: 'other@example.com', employeeId: '0008' }),
    true
  );
  assert.equal(
    isFounderExecutiveEmployee({ email: 'annadapr.nayak@gmail.com', employeeId: '0004' }),
    false
  );
});

test('filterEmployeesVisibleToRole shows CEO (0008) to super_admin and hides him from non-super-admins', () => {
  const staff = [
    { employeeId: '0004', email: 'annadapr.nayak@gmail.com', fullName: 'Annada Prasad Nayak' },
    { employeeId: '0007', email: 'kashishagl557@gmail.com', fullName: 'Kashish Agarwal' },
    { employeeId: '0008', email: 'subhasishdash922@gmail.com', fullName: 'Subhashish Dash' },
  ];

  const forSuperAdmin = filterEmployeesVisibleToRole(staff, 'super_admin');
  assert.deepEqual(
    forSuperAdmin.map((e) => e.employeeId),
    ['0004', '0007', '0008']
  );

  const forHrAdmin = filterEmployeesVisibleToRole(staff, 'hr_admin');
  assert.deepEqual(
    forHrAdmin.map((e) => e.employeeId),
    ['0004', '0007']
  );

  const forEmployeeStaff = filterEmployeesVisibleToRole(staff, 'employee_staff');
  assert.deepEqual(
    forEmployeeStaff.map((e) => e.employeeId),
    ['0004', '0007']
  );

  const invites = [
    { employeeId: '0008', email: 'subhasishdash922@gmail.com' },
    { employeeId: '0009', email: 'newdev@dhanexa.site' },
  ];
  assert.equal(filterInvitesVisibleToRole(invites, 'super_admin').length, 2);
  assert.equal(filterInvitesVisibleToRole(invites, 'hr_admin').length, 1);
});
