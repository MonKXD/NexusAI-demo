// One role per person (decided in Phase 0). In Phase 1 the role is chosen with a
// clearly labelled DEMO switcher. Real roles come from sign-in in Phase 2.
export type RoleId = 'resident' | 'super' | 'admin' | 'guard' | 'facility' | 'accountant';
export type IconName = 'home' | 'pulse' | 'clipboard' | 'bell' | 'grid';

export interface Tab {
  path: string;
  label: string;
  icon: IconName;
  phase: number; // the PLAN.md phase that builds the real screen
}

export interface Role {
  id: RoleId;
  label: string;
  tabs: [Tab, Tab, Tab, Tab, Tab];
}

const more: Tab = { path: 'more', label: 'More', icon: 'grid', phase: 1 };

export const ROLES: Record<RoleId, Role> = {
  resident: {
    id: 'resident',
    label: 'Resident',
    tabs: [
      { path: 'home', label: 'Home', icon: 'home', phase: 3 },
      { path: 'sensors', label: 'Sensors', icon: 'pulse', phase: 5 },
      { path: 'complaints', label: 'Complaints', icon: 'clipboard', phase: 3 },
      { path: 'alerts', label: 'Alerts', icon: 'bell', phase: 3 },
      more,
    ],
  },
  super: {
    id: 'super',
    label: 'Super admin',
    tabs: [
      { path: 'home', label: 'Home', icon: 'home', phase: 3 },
      { path: 'societies', label: 'Societies', icon: 'grid', phase: 2 },
      { path: 'requests', label: 'Requests', icon: 'clipboard', phase: 2 },
      { path: 'alerts', label: 'Alerts', icon: 'bell', phase: 3 },
      more,
    ],
  },
  admin: {
    id: 'admin',
    label: 'Society admin',
    tabs: [
      { path: 'home', label: 'Home', icon: 'home', phase: 3 },
      { path: 'monitor', label: 'Monitor', icon: 'pulse', phase: 5 },
      { path: 'requests', label: 'Requests', icon: 'clipboard', phase: 2 },
      { path: 'alerts', label: 'Alerts', icon: 'bell', phase: 3 },
      more,
    ],
  },
  guard: {
    id: 'guard',
    label: 'Security guard',
    tabs: [
      { path: 'home', label: 'Home', icon: 'home', phase: 10 },
      { path: 'gate', label: 'Gate', icon: 'pulse', phase: 10 },
      { path: 'visitors', label: 'Visitors', icon: 'clipboard', phase: 8 },
      { path: 'alerts', label: 'Alerts', icon: 'bell', phase: 3 },
      more,
    ],
  },
  facility: {
    id: 'facility',
    label: 'Facility manager',
    tabs: [
      { path: 'home', label: 'Home', icon: 'home', phase: 9 },
      { path: 'plant', label: 'Plant', icon: 'pulse', phase: 9 },
      { path: 'tasks', label: 'Tasks', icon: 'clipboard', phase: 9 },
      { path: 'alerts', label: 'Alerts', icon: 'bell', phase: 3 },
      more,
    ],
  },
  accountant: {
    id: 'accountant',
    label: 'Accountant',
    tabs: [
      { path: 'home', label: 'Home', icon: 'home', phase: 8 },
      { path: 'dues', label: 'Dues', icon: 'pulse', phase: 8 },
      { path: 'invoices', label: 'Invoices', icon: 'clipboard', phase: 8 },
      { path: 'reminders', label: 'Reminders', icon: 'bell', phase: 11 },
      more,
    ],
  },
};

export const ROLE_IDS = Object.keys(ROLES) as RoleId[];

export function isRoleId(v: unknown): v is RoleId {
  return typeof v === 'string' && v in ROLES;
}
