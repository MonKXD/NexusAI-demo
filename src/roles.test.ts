import { describe, expect, it } from 'vitest';
import { ROLES, ROLE_IDS, isRoleId } from './roles';

describe('roles', () => {
  it('every role has five tabs, starts with Home and ends with More', () => {
    for (const id of ROLE_IDS) {
      const { tabs } = ROLES[id];
      expect(tabs).toHaveLength(5);
      expect(tabs[0].label).toBe('Home');
      expect(tabs[4].label).toBe('More');
    }
  });
  it('tab paths are unique inside a role and role ids match their keys', () => {
    for (const id of ROLE_IDS) {
      expect(ROLES[id].id).toBe(id);
      const paths = ROLES[id].tabs.map((t) => t.path);
      expect(new Set(paths).size).toBe(paths.length);
    }
  });
  it('isRoleId rejects unknown values', () => {
    expect(isRoleId('admin')).toBe(true);
    expect(isRoleId('superuser')).toBe(false);
    expect(isRoleId(null)).toBe(false);
  });
});
