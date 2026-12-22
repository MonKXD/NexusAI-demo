import { describe, expect, it } from 'vitest';
import { PER_PAGE, attendanceCsv, attendanceName, buildMonth, chunk, hhmm, hoursText, latinOnly, monthKeyOf, monthOptions, parseMonth, weekdayOf, workedMs } from './attendance';
import type { HelperRow } from './types';

const at = (d: number, h: number, mi = 0, mo = 11) => new Date(2026, mo, d, h, mi).getTime();
const R = (o: Partial<HelperRow>): HelperRow => ({ id: Math.random().toString(), helperId: '111111', helperName: 'Meena', kind: 'maid', flat: 'A-1', owner: 'u1', guardName: 'G', result: 'in', reason: '', at: at(3, 8), ...o });
const H = [{ id: '222222', name: 'Raju', kind: 'driver' as const, phone: '' }, { id: '111111', name: 'Meena', kind: 'maid' as const, phone: '98765 43210' }];

describe('monthly attendance', () => {
  it('lists this month and the 11 before it, newest first, across a year end', () => {
    const o = monthOptions(new Date(2026, 1, 15).getTime());
    expect(o).toHaveLength(12);
    expect(o[0].key).toBe('2026-02'); expect(o[1].key).toBe('2026-01'); expect(o[2].key).toBe('2025-12'); expect(o[11].key).toBe('2025-03');
    expect(o[0].label).toContain('February 2026');
  });
  it('reads month keys strictly', () => {
    expect(parseMonth('2026-12')).toEqual({ y: 2026, m: 12 });
    for (const bad of ['', '2026-13', '2026-00', '26-12', '2026-1', 'x']) expect(parseMonth(bad), bad).toBeNull();
    expect(monthKeyOf(at(5, 9))).toBe('2026-12');
  });
  it('counts a day once, takes the first IN and last OUT, and ignores OUT-only days, refusals, other months and other helpers', () => {
    const rows = [
      R({ at: at(3, 8, 10) }), R({ at: at(3, 9, 0) }), R({ result: 'out', at: at(3, 13, 5) }), R({ result: 'out', at: at(3, 18, 0) }),
      R({ result: 'out', at: at(4, 12) }), // OUT only: not present
      R({ result: 'denied', at: at(5, 8) }),
      R({ at: at(6, 7), helperId: '222222' }),
      R({ at: at(31, 9, 0, 9) }), // October 31: previous month
      R({ at: at(7, 8), helperId: '999999' }), // not this resident's helper
    ];
    const m = buildMonth(H, rows, '2026-12');
    expect(m.daysInMonth).toBe(31);
    expect(m.helpers.map((h) => h.name)).toEqual(['Meena', 'Raju']);
    const meena = m.helpers[0];
    expect(meena.total).toBe(1);
    expect(Object.keys(meena.days)).toEqual(['3']);
    expect(hhmm(meena.days[3].first!)).toBe('08:10');
    expect(hhmm(meena.days[3].last!)).toBe('18:00');
    expect(m.helpers[1].total).toBe(1);
    expect(m.helpers[1].days[6].last).toBeNull();
  });
  it('knows the length of February in a leap year and gives nothing for a bad month', () => {
    expect(buildMonth(H, [], '2028-02').daysInMonth).toBe(29);
    expect(buildMonth(H, [], 'bad').helpers).toEqual([]);
  });
  it('writes a CSV with a tick grid, totals and the times table, and guards against formulas', () => {
    const m = buildMonth([{ id: '111111', name: '=Meena', kind: 'maid', phone: '98765' }], [R({ at: at(2, 8) }), R({ result: 'out', at: at(2, 12) })], '2026-12');
    const csv = attendanceCsv(m);
    const lines = csv.replace(/^\ufeff/, '').split('\r\n');
    expect(csv.startsWith('\ufeff')).toBe(true);
    expect(csv.split('\ufeff').length).toBe(2); // only one byte-order mark
    expect(lines[0].startsWith('Helper,Type,Phone,Days present,Hours,1 Tue,2 Wed,3 Thu')).toBe(true);
    expect(lines[1].startsWith("'=Meena,Maid,98765,1,4:00,,✓,")).toBe(true);
    expect(lines.some((l) => l === "Helper,Date,Day,First IN,Last OUT,Hours")).toBe(true);
    expect(lines).toContain("'=Meena,2026-12-02,Wed,08:00,12:00,4:00");
  });
  it('names files by month and turns letters the PDF font cannot draw into "?"', () => {
    expect(attendanceName('2026-12', 'pdf')).toBe('nexus-helper-attendance-2026-12.pdf');
    expect(latinOnly('Meena मीना é')).toBe('Meena ???? é');
  });
  it('works out hours only when there is an OUT after the IN, and shows them as h:mm', () => {
    expect(workedMs({ first: at(3, 8), last: at(3, 13, 30) })).toBe(5.5 * 3600_000);
    expect(workedMs({ first: at(3, 8), last: null })).toBe(0);
    expect(workedMs({ first: at(3, 8), last: at(3, 7) })).toBe(0);
    expect(hoursText(5.25 * 3600_000)).toBe('5:15'); expect(hoursText(0)).toBe('0:00'); expect(hoursText(59.6 * 60000)).toBe('1:00');
    const m = buildMonth(H, [R({ at: at(3, 8) }), R({ result: 'out', at: at(3, 12) }), R({ at: at(4, 9) }), R({ at: at(5, 8) }), R({ result: 'out', at: at(5, 10, 30) })], '2026-12');
    expect(m.helpers[0].workedMs).toBe(6.5 * 3600_000); // 4h + (day 4 has no OUT, so 0) + 2.5h
    expect(m.helpers[0].total).toBe(3);
  });
  it('gives the weekday of a date and splits helpers into pages of four', () => {
    expect(weekdayOf('2026-12', 21)).toBe('Mon'); expect(weekdayOf('2026-12', 27)).toBe('Sun'); expect(weekdayOf('bad', 1)).toBe('');
    expect(PER_PAGE).toBe(4);
    expect(chunk([1, 2, 3, 4, 5], 4)).toEqual([[1, 2, 3, 4], [5]]); expect(chunk([], 4)).toEqual([[]]);
  });
});
