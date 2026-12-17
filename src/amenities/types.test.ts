import { describe, expect, it } from 'vitest';
import { bookingId, checkAmenity, generateSlots, localDate, nextDays, slotId, slotViews, type Amenity } from './types';

const gym: Amenity = { id: 'gym', name: 'Gym', openTime: '06:00', closeTime: '08:00', slotMinutes: 30, capacity: 2, active: true, cover: '' };

describe('generateSlots', () => {
  it('splits opening hours into slots', () => {
    expect(generateSlots('06:00', '08:00', 30).map((s) => s.start)).toEqual(['06:00', '06:30', '07:00', '07:30']);
    expect(generateSlots('06:00', '08:00', 60)).toEqual([{ start: '06:00', end: '07:00' }, { start: '07:00', end: '08:00' }]);
  });
  it('leaves out a last slot that would run past closing', () => { expect(generateSlots('06:00', '07:45', 60)).toEqual([{ start: '06:00', end: '07:00' }]); });
  it('gives nothing for a bad slot length', () => { expect(generateSlots('06:00', '08:00', 0)).toEqual([]); });
});

describe('ids and dates', () => {
  it('builds the same ids the security rules expect', () => {
    expect(slotId('gym', '2030-01-15', '10:00')).toBe('gym_2030-01-15_10:00');
    expect(bookingId('gym', '2030-01-15', '10:00', 'u1')).toBe('gym_2030-01-15_10:00_u1');
  });
  it('lists consecutive days across a month end', () => {
    expect(nextDays(new Date(2030, 0, 30), 4)).toEqual(['2030-01-30', '2030-01-31', '2030-02-01', '2030-02-02']);
    expect(localDate(new Date(2030, 4, 7))).toBe('2030-05-07');
  });
});

describe('slotViews', () => {
  const counts = new Map([['gym_2030-01-15_06:00', 2], ['gym_2030-01-15_06:30', 1]]);
  it('marks full, mine and past slots', () => {
    const v = slotViews(gym, '2030-01-15', counts, new Set(['gym_2030-01-15_06:30']), new Date(2030, 0, 15, 6, 40));
    expect(v[0]).toMatchObject({ taken: 2, full: true, mine: false, past: true });
    expect(v[1]).toMatchObject({ taken: 1, full: false, mine: true, past: true });
    expect(v[2]).toMatchObject({ taken: 0, full: false, past: false });
  });
});

describe('checkAmenity', () => {
  const ok = { name: 'Pool', openTime: '06:00', closeTime: '21:00', slotMinutes: 30, capacity: 5 };
  it('accepts good settings', () => { expect(checkAmenity(ok)).toBe(''); });
  it('explains bad ones', () => {
    expect(checkAmenity({ ...ok, name: '' })).toMatch(/name/);
    expect(checkAmenity({ ...ok, openTime: '6am' })).toMatch(/times/);
    expect(checkAmenity({ ...ok, closeTime: '05:00' })).toMatch(/after/);
    expect(checkAmenity({ ...ok, slotMinutes: 5 })).toMatch(/Slot length/);
    expect(checkAmenity({ ...ok, capacity: 0 })).toMatch(/Capacity/);
    expect(checkAmenity({ ...ok, openTime: '06:00', closeTime: '06:20', slotMinutes: 30 })).toMatch(/does not fit/);
  });
});

describe('slotTone and monthGrid', () => {
  const v = (o: Partial<import('./types').SlotView>) => ({ slot: { start: '10:00', end: '11:00' }, taken: 0, mine: false, past: false, full: false, ...o });
  it('colours slots', async () => {
    const { slotTone } = await import('./types');
    expect(slotTone(v({}), 4)).toBe('free');
    expect(slotTone(v({ taken: 2 }), 4)).toBe('busy');
    expect(slotTone(v({ taken: 4, full: true }), 4)).toBe('full');
    expect(slotTone(v({ mine: true, taken: 4, full: true }), 4)).toBe('mine');
    expect(slotTone(v({ past: true }), 4)).toBe('past');
    expect(slotTone(v({ taken: 1 }), 1)).toBe('free'); // single-person slot is free or full, never busy
  });
  it('builds a Monday-first month with only the next days selectable', async () => {
    const { monthGrid } = await import('./types');
    const cells = monthGrid(2026, 11, new Date(2026, 11, 11), 7); // December 2026 starts on a Tuesday
    expect(cells.length % 7).toBe(0);
    expect(cells[0].date).toBe('2026-11-30');
    expect(cells[0].inMonth).toBe(false);
    expect(cells.find((c) => c.date === '2026-12-10')!.selectable).toBe(false);
    expect(cells.find((c) => c.date === '2026-12-11')!.selectable).toBe(true);
    expect(cells.find((c) => c.date === '2026-12-18')!.selectable).toBe(true);
    expect(cells.find((c) => c.date === '2026-12-19')!.selectable).toBe(false);
  });
});

describe('cover photos', () => {
  it('fitSize keeps the shape and never enlarges', async () => {
    const { fitSize } = await import('./types');
    expect(fitSize(1600, 900, 800)).toEqual({ w: 800, h: 450 });
    expect(fitSize(400, 300, 800)).toEqual({ w: 400, h: 300 });
    expect(fitSize(0, 10, 800)).toEqual({ w: 0, h: 0 });
  });
  it('only a small JPEG data link is a cover, and checkAmenity says so', async () => {
    const { isCover, checkAmenity } = await import('./types');
    expect(isCover('data:image/jpeg;base64,AAAA')).toBe(true);
    expect(isCover('https://example.com/a.jpg')).toBe(false);
    expect(isCover('data:image/jpeg;base64,' + 'A'.repeat(150_000))).toBe(false);
    const base = { name: 'Pool', openTime: '06:00', closeTime: '21:00', slotMinutes: 30, capacity: 5 };
    expect(checkAmenity({ ...base, cover: 'data:image/jpeg;base64,AAAA' })).toBe('');
    expect(checkAmenity({ ...base, cover: 'nope' })).toMatch(/cover photo/);
  });
});
