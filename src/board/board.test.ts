import { describe, expect, it } from 'vitest';
import { alertText, checkNotice, dayStr, isLive, isPast, isUpcoming, seenBy, sortBoard, type BoardNotice } from './types';

const N = (o: Partial<BoardNotice>): BoardNotice => ({ id: 'x', title: 'T', body: 'B', audience: 'all', startDay: '2026-12-20', endDay: '2026-12-25', pinned: false, urgent: false, createdByName: 'A', createdAtMs: 0, ...o });
describe('notice board', () => {
  it('shows from the first day to the last day, both included', () => {
    const n = N({});
    expect(isLive(n, '2026-12-19')).toBe(false);
    expect(isLive(n, '2026-12-20')).toBe(true);
    expect(isLive(n, '2026-12-25')).toBe(true);
    expect(isLive(n, '2026-12-26')).toBe(false);
    expect(isUpcoming(n, '2026-12-19')).toBe(true);
    expect(isPast(n, '2026-12-26')).toBe(true);
    expect(isPast(n, '2026-12-25')).toBe(false);
  });
  it('audience', () => {
    expect(seenBy(N({}), 'visitor')).toBe(true);
    expect(seenBy(N({ audience: 'guard' }), 'guard')).toBe(true);
    expect(seenBy(N({ audience: 'guard' }), 'resident')).toBe(false);
  });
  it('sorts pinned, then urgent, then newest', () => {
    const l = sortBoard([N({ id: 'a', createdAtMs: 1 }), N({ id: 'b', createdAtMs: 5 }), N({ id: 'c', urgent: true, createdAtMs: 2 }), N({ id: 'd', pinned: true, createdAtMs: 0 })]);
    expect(l.map((n) => n.id)).toEqual(['d', 'c', 'b', 'a']);
  });
  it('checks the form', () => {
    const ok = { title: 'Water cut', body: 'Tomorrow 9-11', startDay: '2026-12-20', endDay: '2026-12-20' };
    expect(checkNotice(ok)).toBe('');
    expect(checkNotice({ ...ok, title: ' ' })).not.toBe('');
    expect(checkNotice({ ...ok, title: 'x'.repeat(81) })).not.toBe('');
    expect(checkNotice({ ...ok, body: '' })).not.toBe('');
    expect(checkNotice({ ...ok, body: 'x'.repeat(601) })).not.toBe('');
    expect(checkNotice({ ...ok, startDay: '' })).not.toBe('');
    expect(checkNotice({ ...ok, endDay: '2026-12-19' })).not.toBe('');
  });
  it('the phone alert fits limits and says urgent', () => {
    const a = alertText({ title: 'T'.repeat(200), body: 'line\n\nline  '.repeat(80), urgent: true });
    expect(a.title.startsWith('URGENT: ')).toBe(true);
    expect(a.title.length).toBeLessThanOrEqual(120);
    expect(a.body.length).toBeLessThanOrEqual(300);
    expect(a.body).not.toContain('\n');
  });
  it('formats the local day', () => { expect(dayStr(new Date(2026, 0, 5, 23, 59).getTime())).toBe('2026-01-05'); });
});
