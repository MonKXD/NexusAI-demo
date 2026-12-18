import { describe, expect, it } from 'vitest';
import { daysBetween, remindedLabel, reminderNotice, reminderRows, reminderText, residentsOfFlat } from './reminders';
import type { Invoice } from './types';

const inv = (o: Partial<Invoice> = {}): Invoice => ({ id: 'i1', flat: 'A-1', period: '2026-12', kind: 'maintenance', title: 'Maintenance', amount: 2500, dueDate: '2026-12-10', status: 'due', reference: '', paidAtMs: null, ...o });

describe('reminderRows', () => {
  it('lists overdue bills and bills due within 3 days, never paid ones', () => {
    const rows = reminderRows([inv(), inv({ id: 'i2', flat: 'A-2', dueDate: '2026-12-19' }), inv({ id: 'i3', flat: 'A-3', dueDate: '2026-12-30' }), inv({ id: 'i4', flat: 'A-4', status: 'paid' })], '2026-12-18');
    expect(rows.map((r) => r.flat)).toEqual(['A-1', 'A-2']);
    expect(rows[0].items[0].daysLate).toBe(8);
    expect(rows[1].items[0].soon).toBe(true);
  });
  it('leaves out a bill whose reference the resident already sent', () => {
    expect(reminderRows([inv({ reference: 'UPI12345' })], '2026-12-18')).toEqual([]);
  });
  it('adds up a flat and puts the largest overdue amount first', () => {
    const rows = reminderRows([inv(), inv({ id: 'b', title: 'Repair', amount: 500, kind: 'other' }), inv({ id: 'c', flat: 'B-1', amount: 9000 })], '2026-12-18');
    expect(rows[0].flat).toBe('B-1');
    expect(rows[1].total).toBe(3000);
  });
  it('is empty for no bills', () => expect(reminderRows([], '2026-12-18')).toEqual([]));
});

describe('text', () => {
  const row = reminderRows([inv()], '2026-12-18')[0];
  it('writes a message with the flat, the amount and the payee', () => {
    const t = reminderText(row, 'Sunrise Society');
    expect(t).toContain('flat A-1');
    expect(t).toContain('₹2,500');
    expect(t).toContain('Sunrise Society');
  });
  it('keeps the notice within the 300 character rule, even for many bills', () => {
    const many = reminderRows(Array.from({ length: 12 }, (_, k) => inv({ id: `x${k}`, title: 'Maintenance and a very long bill title', period: `2026-0${(k % 9) + 1}` })), '2026-12-18')[0];
    const n = reminderNotice(many);
    expect(n.body.length).toBeLessThanOrEqual(300);
    expect(n.title.length).toBeLessThanOrEqual(120);
    expect(n.body).toContain('more');
  });
});

describe('helpers', () => {
  it('counts days', () => { expect(daysBetween('2026-12-10', '2026-12-18')).toBe(8); expect(daysBetween('bad', '2026-12-18')).toBe(0); });
  it('finds only residents of the flat', () => {
    const dir = [{ uid: 'a', flat: 'A-1', role: 'resident' }, { uid: 'b', flat: ' a-1 ', role: 'resident' }, { uid: 'c', flat: 'A-1', role: 'guard' }, { uid: 'd', flat: 'A-2', role: 'resident' }];
    expect(residentsOfFlat(dir, 'A-1')).toEqual(['a', 'b']);
  });
});

describe('remindedLabel', () => {
  const now = new Date(2026, 11, 18, 15, 0).getTime();
  it('says never, today, yesterday and days ago', () => {
    expect(remindedLabel(undefined, now)).toBe('Not reminded yet');
    expect(remindedLabel(new Date(2026, 11, 18, 1, 0).getTime(), now)).toBe('Reminded today');
    expect(remindedLabel(new Date(2026, 11, 17, 23, 0).getTime(), now)).toBe('Reminded yesterday');
    expect(remindedLabel(new Date(2026, 11, 13, 9, 0).getTime(), now)).toBe('Reminded 5 days ago');
  });
});
