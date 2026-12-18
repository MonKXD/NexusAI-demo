import { describe, expect, it } from 'vitest';
import { calendarUrl, calendarUrlMs } from './calendar';

const parse = (u: string | null) => new URL(u as string).searchParams;

describe('calendarUrl', () => {
  it('makes a timed event', () => {
    const q = parse(calendarUrl({ title: 'Clubhouse', date: '2026-12-20', start: '10:00', end: '11:00', location: 'Sunrise Society' }));
    expect(q.get('action')).toBe('TEMPLATE');
    expect(q.get('dates')).toBe('20261220T100000/20261220T110000');
    expect(q.get('location')).toBe('Sunrise Society');
  });
  it('makes an all-day event ending the next day, also across a month end', () => {
    expect(parse(calendarUrl({ title: 'Pay', date: '2026-12-10' })).get('dates')).toBe('20261210/20261211');
    expect(parse(calendarUrl({ title: 'Pay', date: '2026-12-31' })).get('dates')).toBe('20261231/20270101');
  });
  it('points only at Google Calendar', () => expect(calendarUrl({ title: 'x', date: '2026-12-10' })).toMatch(/^https:\/\/calendar\.google\.com\/calendar\/render\?/));
  it('refuses bad input', () => {
    expect(calendarUrl({ title: '', date: '2026-12-10' })).toBeNull();
    expect(calendarUrl({ title: 'x', date: '10-12-2026' })).toBeNull();
    expect(calendarUrl({ title: 'x', date: '2026-12-10', start: '11:00', end: '10:00' })).toBeNull();
    expect(calendarUrl({ title: 'x', date: '2026-12-10', start: '10:00' })).toBeNull();
    expect(calendarUrl({ title: 'x', date: '2026-13-10' })).toBeNull();
  });
  it('encodes odd characters safely', () => {
    const u = calendarUrl({ title: 'A & B <script>', date: '2026-12-10', details: 'line1\nline2' }) as string;
    expect(u).not.toContain('<script>');
    expect(parse(u).get('text')).toBe('A & B <script>');
  });
});

describe('calendarUrlMs', () => {
  it('uses local time and can cross midnight', () => {
    const u = calendarUrlMs({ title: 'Visitor', startMs: new Date(2026, 11, 31, 22, 30).getTime(), endMs: new Date(2027, 0, 1, 1, 0).getTime() });
    expect(parse(u).get('dates')).toBe('20261231T223000/20270101T010000');
  });
  it('refuses an end that is not after the start, or no title', () => {
    expect(calendarUrlMs({ title: 'x', startMs: 5, endMs: 5 })).toBeNull();
    expect(calendarUrlMs({ title: ' ', startMs: 1, endMs: 5 })).toBeNull();
    expect(calendarUrlMs({ title: 'x', startMs: NaN, endMs: 5 })).toBeNull();
  });
});
