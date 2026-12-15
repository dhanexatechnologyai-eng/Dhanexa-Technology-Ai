export type NavbarPrimaryActionKind =
  | 'admin_portal'
  | 'bootstrap_admin'
  | 'employee_admin_panel'
  | 'employee_portal'
  | 'request_demo'
  | 'none';

export interface NavbarRoleInput {
  isAuthenticated: boolean;
  isAdmin: boolean;
  adminRole: string | null | undefined;
  isEmployee: boolean;
  bootstrapNeeded: boolean;
}

export interface NavbarRoleLayout {
  isEmployeeStaffOnly: boolean;
  isStaffOrAdmin: boolean;
  showLoginRegister: boolean;
  showMyHistory: boolean;
  showSettingsAndAccount: boolean;
  showAdminCommand: false;
  primaryAction: NavbarPrimaryActionKind;
  primaryLabel: string;
  mobilePrimaryLabel: string;
}

/**
 * Pure role-to-navbar action resolver for Visitor, Customer, Employee, and Admin states.
 * Guarantees Admin Command is never rendered and every role gets a single clear primary CTA.
 */
export function resolveNavbarRoleLayout(input: NavbarRoleInput): NavbarRoleLayout {
  const isEmployeeStaffOnly = Boolean(input.isAdmin && input.adminRole === 'employee_staff');
  const isStaffOrAdmin = Boolean(input.isAdmin || input.isEmployee);

  if (!input.isAuthenticated) {
    return {
      isEmployeeStaffOnly: false,
      isStaffOrAdmin: false,
      showLoginRegister: true,
      showMyHistory: false,
      showSettingsAndAccount: false,
      showAdminCommand: false,
      primaryAction: 'request_demo',
      primaryLabel: 'Request a Demo',
      mobilePrimaryLabel: 'Demo',
    };
  }

  if (isEmployeeStaffOnly) {
    return {
      isEmployeeStaffOnly: true,
      isStaffOrAdmin: true,
      showLoginRegister: false,
      showMyHistory: false,
      showSettingsAndAccount: true,
      showAdminCommand: false,
      primaryAction: 'employee_admin_panel',
      primaryLabel: 'Admin Panel',
      mobilePrimaryLabel: 'Admin',
    };
  }

  if (input.isAdmin) {
    return {
      isEmployeeStaffOnly: false,
      isStaffOrAdmin: true,
      showLoginRegister: false,
      showMyHistory: false,
      showSettingsAndAccount: true,
      showAdminCommand: false,
      primaryAction: 'admin_portal',
      primaryLabel: 'Admin Portal',
      mobilePrimaryLabel: 'Admin',
    };
  }

  if (input.bootstrapNeeded) {
    return {
      isEmployeeStaffOnly: false,
      isStaffOrAdmin: false,
      showLoginRegister: false,
      showMyHistory: true,
      showSettingsAndAccount: true,
      showAdminCommand: false,
      primaryAction: 'bootstrap_admin',
      primaryLabel: 'Setup Super Admin',
      mobilePrimaryLabel: 'Setup',
    };
  }

  if (input.isEmployee) {
    return {
      isEmployeeStaffOnly: false,
      isStaffOrAdmin: true,
      showLoginRegister: false,
      showMyHistory: false,
      showSettingsAndAccount: true,
      showAdminCommand: false,
      primaryAction: 'employee_portal',
      primaryLabel: 'Employee Portal',
      mobilePrimaryLabel: 'Portal',
    };
  }

  return {
    isEmployeeStaffOnly: false,
    isStaffOrAdmin: false,
    showLoginRegister: false,
    showMyHistory: true,
    showSettingsAndAccount: true,
    showAdminCommand: false,
    primaryAction: 'request_demo',
    primaryLabel: 'Request a Demo',
    mobilePrimaryLabel: 'Demo',
  };
}
