import type { RoleId } from '../roles';

export type AccountRole =
  | 'superAdmin'
  | 'societyAdmin'
  | 'resident'
  | 'guard'
  | 'facility'
  | 'accountant'
  | 'maintenance'
  | 'visitor'
  | 'device'; // an ESP32's own login; created by hand in the Firebase console, never in the app
export type AccountStatus = 'pending' | 'active' | 'rejected';

export interface Profile {
  uid: string;
  name: string;
  email: string;
  phone: string;
  societyId: string;
  flat: string;
  status: AccountStatus;
  role: AccountRole;
  /** What the person asked for at sign-up. The admin decides; this is only a suggestion. */
  requestedRole?: AccountRole;
}

export interface Society {
  id: string;
  name: string;
  address?: string;
}

/** Roles a society admin may give. The super admin may also give societyAdmin. */
export const STAFF_ROLES: { id: AccountRole; label: string }[] = [
  { id: 'resident', label: 'Resident' },
  { id: 'guard', label: 'Security guard' },
  { id: 'facility', label: 'Facility manager' },
  { id: 'accountant', label: 'Accountant' },
  { id: 'maintenance', label: 'Maintenance staff' },
  { id: 'visitor', label: 'Visitor' },
];

export const ROLE_LABEL: Record<AccountRole, string> = {
  superAdmin: 'Super admin',
  societyAdmin: 'Society admin',
  device: 'Sensor device',
  ...Object.fromEntries(STAFF_ROLES.map((r) => [r.id, r.label])),
} as Record<AccountRole, string>;

/** Which dashboard (set of tabs) a real role opens. One role per person. */
export function dashboardFor(role: AccountRole): RoleId {
  switch (role) {
    case 'superAdmin':
      return 'super';
    case 'societyAdmin':
      return 'admin';
    case 'guard':
      return 'guard';
    case 'facility':
    case 'maintenance': // same Tasks-style dashboard until a maintenance-only home is designed
      return 'facility';
    case 'accountant':
      return 'accountant';
    default:
      return 'resident'; // resident, visitor
  }
}

export const canApprove = (role: AccountRole) => role === 'superAdmin' || role === 'societyAdmin';
