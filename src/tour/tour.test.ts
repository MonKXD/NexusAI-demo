import { describe, expect, it } from 'vitest';
import { tourFor, tourKey } from './tour';

const ROLES = ['resident', 'societyAdmin', 'superAdmin', 'guard', 'facility', 'accountant', 'maintenance', 'visitor'] as const;

describe('first-run tour', () => {
  it('has role-specific points and the shared honesty notes for every role', () => {
    for (const r of ROLES) {
      const t = tourFor(r);
      expect(t.points.length, r).toBeGreaterThanOrEqual(3);
      expect(t.points.join(' '), r).toMatch(/DEMO/);
      expect(t.points.join(' '), r).toMatch(/only while the app is open/);
    }
  });
  it('does not promise features a role does not have', () => {
    expect(tourFor('superAdmin').points.join(' ')).not.toMatch(/Gate|Invoices|3D view\./);
    expect(tourFor('guard').points.join(' ')).not.toMatch(/Invoices|Audit/);
    expect(tourFor('resident').points.join(' ')).not.toMatch(/Audit|Manage/);
  });
  it('keeps one mark per person', () => { expect(tourKey('u1')).not.toBe(tourKey('u2')); });
});
