import { describe, expect, it } from 'vitest';
import { arrivalText, checkHelper, cleanCode, daysThisMonth, entryDecision, isCode, lastMove, makeCode, spaced, type Helper, type HelperRow } from './types';

const H: Helper = { id: '123456', name: 'Sunita', kind: 'maid', phone: '', code: '123456', flat: 'A-1', createdBy: 'u1', createdByName: 'Asha', active: true };
const row = (o: Partial<HelperRow>): HelperRow => ({ id: Math.random().toString(), helperId: '123456', helperName: 'Sunita', kind: 'maid', flat: 'A-1', owner: 'u1', guardName: 'G', result: 'in', reason: '', at: 0, ...o });
const D = (d: number, h = 9) => new Date(2026, 4, d, h).getTime();

describe('helper pass codes', () => {
  it('makes 6 digits, keeping leading zeros', () => {
    expect(makeCode(() => 0)).toBe('000000');
    expect(makeCode(() => 0.999999)).toBe('999999');
    expect(isCode(makeCode())).toBe(true);
  });
  it('checks and formats codes', () => {
    expect(isCode('123456')).toBe(true);
    expect(isCode('12345')).toBe(false);
    expect(isCode('12345a')).toBe(false);
    expect(spaced('123456')).toBe('123 456');
    expect(cleanCode('123-456')).toBe('123456');
    expect(cleanCode(' 123 456 ')).toBe('123456');
  });
});

describe('helper form', () => {
  it('needs a name and a sensible phone', () => {
    expect(checkHelper('Sunita', '')).toBe('');
    expect(checkHelper('Sunita', '+91 98765 43210')).toBe('');
    expect(checkHelper(' ', '')).not.toBe('');
    expect(checkHelper('x'.repeat(61), '')).not.toBe('');
    expect(checkHelper('Sunita', 'call me')).not.toBe('');
  });
});

describe('gate decisions', () => {
  it('lets an active helper in; refuses unknown and stopped ones', () => {
    expect(entryDecision(H).ok).toBe(true);
    expect(entryDecision(null)).toEqual({ ok: false, reason: 'Code not found' });
    expect(entryDecision({ ...H, active: false }).ok).toBe(false);
  });
  it('last move is the newest in/out, ignoring refusals and other helpers', () => {
    const rows = [row({ at: 1, result: 'in' }), row({ at: 3, result: 'out' }), row({ at: 5, result: 'denied' }), row({ at: 9, helperId: '999999' })];
    expect(lastMove(rows, '123456')?.result).toBe('out');
    expect(lastMove(rows, '000000')).toBeNull();
  });
  it('counts each day once, only for IN, only this month', () => {
    const rows = [row({ at: D(1) }), row({ at: D(1, 17) }), row({ at: D(2) }), row({ at: D(3), result: 'out' }), row({ at: D(4), result: 'denied' }), row({ at: new Date(2026, 3, 30).getTime() }), row({ at: D(5), helperId: '999999' })];
    expect(daysThisMonth(rows, '123456', D(10))).toBe(2);
  });
  it('arrival text fits the notice limits', () => {
    const a = arrivalText({ name: 'N'.repeat(60), kind: 'driver' });
    expect(a.title.length).toBeLessThanOrEqual(120);
    expect(a.body.length).toBeLessThanOrEqual(300);
  });
});
