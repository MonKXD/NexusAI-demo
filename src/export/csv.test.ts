import { describe, expect, it } from 'vitest';
import { csvCell, exportName, isoDay, isoTime, toCsv } from './csv';

describe('csv', () => {
  it('quotes commas, quotes and line breaks', () => {
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('l1\nl2')).toBe('"l1\nl2"');
    expect(csvCell('plain')).toBe('plain');
  });
  it('writes numbers and blanks', () => {
    expect(csvCell(1200)).toBe('1200');
    expect(csvCell(NaN)).toBe('');
    expect(csvCell(null)).toBe('');
    expect(csvCell(undefined)).toBe('');
    expect(csvCell(false)).toBe('false');
  });
  it('blocks spreadsheet formulas', () => {
    for (const bad of ['=SUM(A1)', '+1', '-2+3', '@cmd', '\tx']) expect(csvCell(bad).replace(/^"/, '').startsWith("'")).toBe(true);
    expect(csvCell(-5)).toBe('-5');
  });
  it('makes a file Excel can read: BOM, header, CRLF, short rows padded', () => {
    const t = toCsv(['A', 'B'], [['x', 1], ['y']]);
    expect(t.startsWith('\ufeffA,B\r\n')).toBe(true);
    expect(t).toContain('x,1\r\n');
    expect(t).toContain('y,\r\n');
  });
  it('keeps Indian-language names', () => { expect(toCsv(['N'], [['રમેશ']])).toContain('રમેશ'); });
  it('dates and names', () => {
    const d = new Date(2026, 11, 5, 9, 7).getTime();
    expect(isoDay(d)).toBe('2026-12-05');
    expect(isoTime(d)).toBe('2026-12-05 09:07');
    expect(isoDay(null)).toBe('');
    expect(isoTime(NaN)).toBe('');
    expect(exportName('bills', d)).toBe('nexus-bills-2026-12-05.csv');
  });
});
