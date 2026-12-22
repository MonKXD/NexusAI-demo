import { describe, expect, it } from 'vitest';
import { byFlat, checkBill, checkReference, checkSettings, filterInvoices, forecast, invoiceState, isUpiId, monthlyId, nextPeriod, periodLabel, planMonthly, rupees, shiftPeriod, todayStr, totals, trend, upiLink, type Invoice } from './types';

const inv = (o: Partial<Invoice> = {}): Invoice => ({ id: 'x', flat: 'A-1', period: '2030-01', kind: 'maintenance', title: 'Maintenance', amount: 1000, dueDate: '2030-01-10', status: 'due', reference: '', paidAtMs: null, ...o });

describe('dates', () => {
  it('formats a local date and moves months across years', () => {
    expect(todayStr(new Date(2030, 0, 5, 23, 59).getTime())).toBe('2030-01-05');
    expect(shiftPeriod('2030-01', -1)).toBe('2029-12');
    expect(shiftPeriod('2030-12', 1)).toBe('2031-01');
    expect(shiftPeriod('2030-03', -15)).toBe('2028-12');
    expect(nextPeriod('2030-12')).toBe('2031-01');
  });
  it('labels', () => { expect(periodLabel('2030-03')).toBe('Mar 2030'); expect(rupees(1234567)).toBe('₹12,34,567'); });
});

describe('invoice state', () => {
  it('is paid, overdue after the due date, otherwise due', () => {
    expect(invoiceState(inv({ status: 'paid' }), '2031-01-01')).toBe('paid');
    expect(invoiceState(inv(), '2030-01-10')).toBe('due'); // due today is not late
    expect(invoiceState(inv(), '2030-01-11')).toBe('overdue');
  });
});

describe('totals and flats', () => {
  const list = [inv({ id: '1', amount: 1000, status: 'paid' }), inv({ id: '2', flat: 'A-2', amount: 500 }), inv({ id: '3', flat: 'A-3', amount: 700, dueDate: '2030-01-30', reference: 'UPI9999' })];
  it('adds up paid, due and overdue and counts references waiting', () => {
    const t = totals(list, '2030-01-15');
    expect(t).toMatchObject({ paid: 1000, overdue: 500, due: 700, billed: 2200, paidCount: 1, overdueCount: 1, dueCount: 1, awaiting: 1 });
  });
  it('lists flats with the most owed first', () => {
    const r = byFlat(list, '2030-01-15');
    expect(r.map((x) => x.flat)).toEqual(['A-3', 'A-2', 'A-1']);
    expect(r[1]).toMatchObject({ outstanding: 500, overdueCount: 1 });
  });
  it('is empty for no bills', () => { expect(totals([], '2030-01-01').billed).toBe(0); expect(byFlat([], '2030-01-01')).toEqual([]); });
});

describe('trend and forecast', () => {
  const list = [
    inv({ id: 'a', period: '2029-11', amount: 1000, status: 'paid' }), inv({ id: 'b', period: '2029-11', flat: 'A-2', amount: 1000, status: 'paid' }),
    inv({ id: 'c', period: '2029-12', amount: 1000, status: 'paid' }), inv({ id: 'd', period: '2029-12', flat: 'A-2', amount: 1000 }),
    inv({ id: 'e', period: '2030-01', amount: 1000, status: 'paid' }), inv({ id: 'f', period: '2030-01', flat: 'A-2', amount: 1000 }),
  ];
  it('gives six months ending at the chosen month, with zeros where nothing was billed', () => {
    const t = trend(list, '2030-01', 6);
    expect(t.map((p) => p.period)).toEqual(['2029-08', '2029-09', '2029-10', '2029-11', '2029-12', '2030-01']);
    expect(t[0]).toEqual({ period: '2029-08', billed: 0, collected: 0 });
    expect(t[3]).toEqual({ period: '2029-11', billed: 2000, collected: 2000 });
    expect(t[4]).toEqual({ period: '2029-12', billed: 2000, collected: 1000 });
  });
  it('estimates next month from recent billed months and the share collected', () => {
    const f = forecast(trend(list, '2030-01', 6), '2030-02')!;
    expect(f.period).toBe('2030-02');
    expect(f.basedOn).toBe(3);
    expect(f.amount).toBe(Math.round(2000 * (4000 / 6000)));
  });
  it('gives no forecast without two billed months (never a made-up number)', () => {
    expect(forecast(trend([], '2030-01'), '2030-02')).toBeNull();
    expect(forecast(trend([inv({ period: '2030-01' })], '2030-01'), '2030-02')).toBeNull();
  });
});

describe('UPI', () => {
  it('accepts normal ids and refuses bad ones', () => {
    for (const ok of ['society@okbank', 'sun.rise-1@ybl', ' me@upi ']) expect(isUpiId(ok)).toBe(true);
    for (const bad of ['', 'nobank', 'a b@bank', '@bank', 'x@', 'x@bank/evil', 'x@1bank']) expect(isUpiId(bad)).toBe(false);
  });
  it('builds a pay link with a fixed amount, encoded', () => {
    const l = upiLink({ upiId: 'soc@bank', payeeName: 'Sunrise Society' }, 2500, 'Maintenance A-1 Jan 2030');
    expect(l.startsWith('upi://pay?')).toBe(true);
    const q = new URLSearchParams(l.slice('upi://pay?'.length));
    expect(q.get('pa')).toBe('soc@bank'); expect(q.get('pn')).toBe('Sunrise Society'); expect(q.get('am')).toBe('2500'); expect(q.get('cu')).toBe('INR'); expect(q.get('tn')).toBe('Maintenance A-1 Jan 2030');
  });
  it('checks the settings form', () => {
    expect(checkSettings('soc@bank', 'Soc')).toBe('');
    expect(checkSettings('nope', 'Soc')).toMatch(/UPI id/);
    expect(checkSettings('soc@bank', ' ')).toMatch(/name/);
    expect(checkSettings('soc@bank', 'x'.repeat(61))).toMatch(/too long/);
  });
});

describe('forms', () => {
  it('checks references', () => {
    expect(checkReference('UPI 1234/56')).toBe('');
    expect(checkReference('abc')).toMatch(/at least 4/);
    expect(checkReference('<script>')).toMatch(/only letters/);
    expect(checkReference('x'.repeat(41))).toMatch(/only letters/);
  });
  it('checks amount and due date', () => {
    expect(checkBill('2500', '2030-01-10')).toBe('');
    for (const a of ['', '0', '-1', '12.5', 'abc']) expect(checkBill(a, '2030-01-10')).toMatch(/whole rupees/);
    expect(checkBill('99999999', '2030-01-10')).toMatch(/too large/);
    expect(checkBill('100', '')).toMatch(/due date/);
  });
});

describe('planMonthly', () => {
  it('bills each flat once, skips flats already billed that month and flat names the rules refuse', () => {
    const existing = [inv({ flat: 'a-2', period: '2030-02' }), inv({ flat: 'A-3', period: '2030-01' }), inv({ flat: 'A-4', period: '2030-02', kind: 'other' })];
    const r = planMonthly(['A-1', 'A-2', 'A-3', 'A-3', 'A/5', 'A-4'], existing, '2030-02', 2500, '2030-02-10');
    expect(r.bills.map((b) => b.flat)).toEqual(['A-1', 'A-3', 'A-4']);
    expect(r.bills[0]).toMatchObject({ id: monthlyId('2030-02', 'A-1'), amount: 2500, kind: 'maintenance', dueDate: '2030-02-10' });
    expect(r.skipped).toBe(1);
    expect(r.badNames).toEqual(['A/5']);
  });
});

describe('filterInvoices', () => {
  const list = [inv({ id: '1', status: 'paid' }), inv({ id: '2', flat: 'B-2', period: '2030-02' }), inv({ id: '3', flat: 'A-10', reference: 'UPI55555' })];
  it('filters by state, waiting confirmation and search, newest month first', () => {
    expect(filterInvoices(list, 'paid', '', '2030-02-20').map((i) => i.id)).toEqual(['1']);
    expect(filterInvoices(list, 'overdue', '', '2030-02-20').map((i) => i.id)).toEqual(['2', '3']);
    expect(filterInvoices(list, 'awaiting', '', '2030-02-20').map((i) => i.id)).toEqual(['3']);
    expect(filterInvoices(list, 'all', 'a-1', '2030-02-20').map((i) => i.id)).toEqual(['1', '3']);
  });
});

import { planFund } from './types';
describe('fund bills for every flat', () => {
  const fund = (flat: string, title = 'Drainage fund', period = '2026-12') => ({ id: `f${flat}`, flat, period, kind: 'fund' as const, title, amount: 500, dueDate: '2026-12-20', status: 'due' as const, reference: '', paidAtMs: null });
  it('bills each flat once, skips flats that already have the same fund that month, and reports bad names', () => {
    const p = planFund(['A-1', 'A-2', 'a-2', 'bad/name'], [fund('A-1')], ' drainage FUND ', '2026-12', 500, '2026-12-20');
    expect(p.bills.map((b) => b.flat)).toEqual(['A-2']);
    expect(p.skipped).toBe(1); expect(p.badNames).toEqual(['bad/name']);
    expect(p.bills[0]).toMatchObject({ kind: 'fund', title: 'drainage FUND', amount: 500, period: '2026-12' });
  });
  it('a different fund or month is not skipped', () => {
    expect(planFund(['A-1'], [fund('A-1')], 'Festival fund', '2026-12', 100, '2026-12-20').bills).toHaveLength(1);
    expect(planFund(['A-1'], [fund('A-1')], 'Drainage fund', '2027-01', 100, '2027-01-20').bills).toHaveLength(1);
  });
});
