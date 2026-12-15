import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveNavbarRoleLayout } from './navbarRoleLogic';

test('logged-out visitor sees Login/Register and Request a Demo with no Admin Command', () => {
  const layout = resolveNavbarRoleLayout({
    isAuthenticated: false,
    isAdmin: false,
    adminRole: null,
    isEmployee: false,
    bootstrapNeeded: false,
  });

  assert.equal(layout.showLoginRegister, true);
  assert.equal(layout.showMyHistory, false);
  assert.equal(layout.showSettingsAndAccount, false);
  assert.equal(layout.showAdminCommand, false);
  assert.equal(layout.primaryAction, 'request_demo');
  assert.equal(layout.primaryLabel, 'Request a Demo');
});

test('signed-in customer sees My History, account controls, and Request a Demo', () => {
  const layout = resolveNavbarRoleLayout({
    isAuthenticated: true,
    isAdmin: false,
    adminRole: null,
    isEmployee: false,
    bootstrapNeeded: false,
  });

  assert.equal(layout.showLoginRegister, false);
  assert.equal(layout.showMyHistory, true);
  assert.equal(layout.showSettingsAndAccount, true);
  assert.equal(layout.showAdminCommand, false);
  assert.equal(layout.primaryAction, 'request_demo');
});

test('signed-in super admin sees single Admin Portal primary CTA and never Admin Command', () => {
  const layout = resolveNavbarRoleLayout({
    isAuthenticated: true,
    isAdmin: true,
    adminRole: 'super_admin',
    isEmployee: false,
    bootstrapNeeded: false,
  });

  assert.equal(layout.showMyHistory, false);
  assert.equal(layout.showSettingsAndAccount, true);
  assert.equal(layout.showAdminCommand, false);
  assert.equal(layout.primaryAction, 'admin_portal');
  assert.equal(layout.primaryLabel, 'Admin Portal');
  assert.equal(layout.mobilePrimaryLabel, 'Admin');
});

test('signed-in employee with staff access sees Admin Panel primary CTA and no Admin Command', () => {
  const layout = resolveNavbarRoleLayout({
    isAuthenticated: true,
    isAdmin: true,
    adminRole: 'employee_staff',
    isEmployee: true,
    bootstrapNeeded: false,
  });

  assert.equal(layout.isEmployeeStaffOnly, true);
  assert.equal(layout.showMyHistory, false);
  assert.equal(layout.showAdminCommand, false);
  assert.equal(layout.primaryAction, 'employee_admin_panel');
  assert.equal(layout.primaryLabel, 'Admin Panel');
});

test('signed-in standard employee sees Employee Portal primary CTA without customer history or demo CTA', () => {
  const layout = resolveNavbarRoleLayout({
    isAuthenticated: true,
    isAdmin: false,
    adminRole: null,
    isEmployee: true,
    bootstrapNeeded: false,
  });

  assert.equal(layout.isStaffOrAdmin, true);
  assert.equal(layout.showMyHistory, false);
  assert.equal(layout.showAdminCommand, false);
  assert.equal(layout.primaryAction, 'employee_portal');
  assert.equal(layout.primaryLabel, 'Employee Portal');
  assert.equal(layout.mobilePrimaryLabel, 'Portal');
});
