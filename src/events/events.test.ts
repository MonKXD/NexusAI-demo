import { describe, expect, it } from 'vitest';
import { alertText, byStart, checkEvent, icsFor, isFull, isOver, monthGrid, placesLeft, type SocietyEvent } from './types';

const E = (o: Partial<SocietyEvent> = {}): SocietyEvent => ({ id: 'e1', title: 'Diwali', description: '', place: 'Clubhouse', type: 'festival', day: '2026-12-25', start: '18:00', end: '20:00', limit: 0, goingCount: 0, createdByName: 'A', ...o });
const ok = { title: 'T', description: '', place: '', day: '2026-12-25', start: '18:00', end: '20:00', limit: 0 };

describe('events', () => {
  it('checks the form', () => {
    expect(checkEvent(ok)).toBe('');
    expect(checkEvent({ ...ok, title: ' ' })).not.toBe('');
    expect(checkEvent({ ...ok, day: '25/12/2026' })).not.toBe('');
    expect(checkEvent({ ...ok, start: '' })).not.toBe('');
    expect(checkEvent({ ...ok, end: '18:00' })).not.toBe('');
    expect(checkEvent({ ...ok, limit: -1 })).not.toBe('');
    expect(checkEvent({ ...ok, limit: 1.5 })).not.toBe('');
    expect(checkEvent({ ...ok, description: 'x'.repeat(601) })).not.toBe('');
  });
  it('an event is over after its end time', () => {
    const at = (h: number, m: number) => new Date(2026, 11, 25, h, m).getTime();
    expect(isOver(E(), at(19, 59))).toBe(false);
    expect(isOver(E(), at(20, 0))).toBe(true);
    expect(isOver(E(), new Date(2026, 11, 24, 23, 0).getTime())).toBe(false);
    expect(isOver(E(), new Date(2026, 11, 26, 0, 1).getTime())).toBe(true);
  });
  it('places', () => {
    expect(placesLeft(E())).toBeNull();
    expect(isFull(E())).toBe(false);
    expect(placesLeft(E({ limit: 10, goingCount: 4 }))).toBe(6);
    expect(isFull(E({ limit: 10, goingCount: 10 }))).toBe(true);
    expect(placesLeft(E({ limit: 2, goingCount: 5 }))).toBe(0);
  });
  it('sorts by date then time', () => {
    const l = [E({ id: 'c', day: '2026-12-26' }), E({ id: 'b', start: '19:00', end: '20:00' }), E({ id: 'a' })].sort(byStart);
    expect(l.map((e) => e.id)).toEqual(['a', 'b', 'c']);
  });
  it('month grid starts on Monday and counts events', () => {
    const g = monthGrid(2026, 11, [{ day: '2026-12-25' }, { day: '2026-12-25' }, { day: '2026-12-01' }]); // 1 Dec 2026 is a Tuesday
    expect(g[0][0]).toBeNull();
    expect(g[0][1]?.n).toBe(1);
    expect(g.every((w) => w.length === 7)).toBe(true);
    expect(g.flat().filter(Boolean).length).toBe(31);
    expect(g.flat().find((c) => c?.day === '2026-12-25')?.count).toBe(2);
  });
  it('makes a calendar file', () => {
    const ics = icsFor(E({ title: 'Meet, greet; eat', description: 'line1\nline2' }), Date.UTC(2026, 11, 1, 10, 0, 0));
    expect(ics).toContain('BEGIN:VCALENDAR\r\n');
    expect(ics).toContain('DTSTART:20261225T180000\r\n');
    expect(ics).toContain('DTEND:20261225T200000\r\n');
    expect(ics).toContain('SUMMARY:Meet\\, greet\\; eat\r\n');
    expect(ics).toContain('DESCRIPTION:line1\\nline2\r\n');
    expect(ics).toContain('LOCATION:Clubhouse');
    expect(ics).toContain('DTSTAMP:20261201T100000Z');
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
  });
  it('the alert fits the limits', () => {
    const a = alertText({ title: 'T'.repeat(200), day: '2026-12-25', start: '18:00', place: 'P'.repeat(400) });
    expect(a.title.length).toBeLessThanOrEqual(120);
    expect(a.body.length).toBeLessThanOrEqual(300);
  });
});
