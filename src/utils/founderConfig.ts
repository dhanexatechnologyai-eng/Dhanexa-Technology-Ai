import { AdminRole, EmployeeInviteRecord, EmployeeRecord } from '../types/index.ts';
import { EmployeeFormInput, normalizeEmployeeId } from './hrLogic.ts';

export const FOUNDER_EXECUTIVE_PROFILE: Readonly<EmployeeFormInput> = Object.freeze({
  employeeId: '0008',
  fullName: 'Subhashish Dash',
  email: 'subhasishdash922@gmail.com',
  phone: '8280116812',
  department: 'Executive',
  designation: 'CEO & Founder',
  joiningDate: '2026-11-22',
});

export function isFounderExecutiveEmail(email?: string | null): boolean {
  return (email || '').trim().toLowerCase() === FOUNDER_EXECUTIVE_PROFILE.email;
}

export function isFounderExecutiveEmployee(
  record?: Pick<EmployeeRecord, 'email' | 'employeeId'> | null
): boolean {
  if (!record) return false;
  if (isFounderExecutiveEmail(record.email)) return true;
  return normalizeEmployeeId(record.employeeId) === normalizeEmployeeId(FOUNDER_EXECUTIVE_PROFILE.employeeId);
}

/**
 * Super Admins see all employees including the CEO & Founder (0008) inside HR management.
 * Non-Super-Admin roles (e.g. hr_admin or employee_staff) never see the Founder/CEO executive entry.
 */
export function filterEmployeesVisibleToRole<T extends Pick<EmployeeRecord, 'email' | 'employeeId'>>(
  employees: readonly T[],
  viewerRole: AdminRole | null | undefined
): T[] {
  if (viewerRole === 'super_admin') {
    return [...employees];
  }
  return employees.filter((emp) => !isFounderExecutiveEmployee(emp));
}

export function filterInvitesVisibleToRole<T extends Pick<EmployeeInviteRecord, 'email' | 'employeeId'>>(
  invites: readonly T[],
  viewerRole: AdminRole | null | undefined
): T[] {
  if (viewerRole === 'super_admin') {
    return [...invites];
  }
  return invites.filter((inv) => !isFounderExecutiveEmployee(inv));
}
