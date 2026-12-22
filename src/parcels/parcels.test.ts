import { describe, expect, it } from 'vitest';
import { DAY_MS, arrivedText, checkParcel, residentsOfFlat, sortParcels, visibleParcels, type Parcel } from './types';

const P = (o: Partial<Parcel>): Parcel => ({ id: 'p', flat: 'A-1', ownerUid: 'u', ownerName: 'Asha', courier: 'Amazon', note: '', shelf: '', photo: '', status: 'waiting', createdBy: 'g', createdByName: 'Gita', createdAt: 1000, receivedAt: 1000, collectedAt: null, collectedBy: '', ...o });

describe('parcels', () => {
  it('checks the courier, note and shelf', () => {
    expect(checkParcel('Amazon', '', '')).toBe('');
    expect(checkParcel('  ', '', '')).not.toBe('');
    expect(checkParcel('x'.repeat(61), '', '')).not.toBe('');
    expect(checkParcel('x', 'n'.repeat(201), '')).not.toBe('');
    expect(checkParcel('x', '', 's'.repeat(21))).not.toBe('');
  });
  it('hides parcels collected more than 30 days ago, never waiting or expected ones', () => {
    const now = 100 * DAY_MS;
    const list = [P({ id: 'old', status: 'collected', collectedAt: now - 31 * DAY_MS }), P({ id: 'new', status: 'collected', collectedAt: now - 29 * DAY_MS }), P({ id: 'w', createdAt: 1, receivedAt: 1 }), P({ id: 'e', status: 'expected', receivedAt: null, createdAt: 1 })];
    expect(visibleParcels(list, now).map((p) => p.id)).toEqual(['new', 'w', 'e']);
  });
  it('lists waiting first, then expected, then collected, newest first', () => {
    const l = sortParcels([P({ id: 'c', status: 'collected', collectedAt: 9 }), P({ id: 'e', status: 'expected', receivedAt: null, createdAt: 5 }), P({ id: 'w1', receivedAt: 2 }), P({ id: 'w2', receivedAt: 8 })]);
    expect(l.map((p) => p.id)).toEqual(['w2', 'w1', 'e', 'c']);
  });
  it('finds the residents of a flat, ignoring case, spaces and dashes, and never other roles', () => {
    const dir = [{ flat: 'A-1', role: 'resident', n: 1 }, { flat: 'a 1', role: 'resident', n: 2 }, { flat: 'A-1', role: 'guard', n: 3 }, { flat: 'B-2', role: 'resident', n: 4 }];
    expect(residentsOfFlat(dir, ' A1 ').map((d) => d.n)).toEqual([1, 2]);
    expect(residentsOfFlat(dir, '')).toEqual([]);
    expect(residentsOfFlat(dir, 'Z-9')).toEqual([]);
  });
  it('the alert text names the flat, courier and shelf and fits the limits', () => {
    const t = arrivedText({ flat: 'A-1', courier: 'Amazon', shelf: 'S3' });
    expect(t.title).toBe('Parcel for flat A-1');
    expect(t.body).toContain('Amazon'); expect(t.body).toContain('S3');
    expect(arrivedText({ flat: 'A-1', courier: 'x'.repeat(60), shelf: '' }).body.length).toBeLessThanOrEqual(300);
    expect(arrivedText({ flat: 'A-1', courier: 'X', shelf: '' }).body).not.toContain('Kept at');
  });
});
