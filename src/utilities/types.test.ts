import { describe, expect, it } from 'vitest';
import type { Reading } from '../sensors/types';
import { DEFAULT_LIMITS, alertDocId, checkLimit, dailyUse, dayKey, detectAlerts, formOf, historyCsv, isQuietHour, limitsToDoc, lineOf, offlineBoards, parseLimits, readAlertForm, type HistoryPoint, type Limits, type Sample } from './types';

const at = (d: string, h: number, m = 0) => new Date(`${d}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`).getTime();
const hp = (t: number, o: Partial<HistoryPoint> = {}): HistoryPoint => ({ t, power: null, energy: null, totalWater: null, tankLevel: null, flowRate: null, demo: false, ...o });
const rd = (o: Partial<Reading> = {}): Reading => ({ deviceId: 'd', uptimeMs: 1, demo: false, voltage: null, current: null, power: null, energy: null, flowRate: null, totalWater: null, pressure: null, tankLevel: null, turbidityVoltage: null, fireDetected: false, ...o });
const sm = (t: number, o: Partial<Reading> = {}): Sample => ({ t, reading: rd(o) });

describe('dailyUse', () => {
  it('adds the rises of a counter on the day of the later record, and shows no figure for a day without records', () => {
    const pts = [hp(at('2030-01-01', 23), { energy: 100 }), hp(at('2030-01-02', 8), { energy: 103 }), hp(at('2030-01-02', 20), { energy: 108 }), hp(at('2030-01-04', 9), { energy: 109 })];
    const r = dailyUse(pts, 'energy', '2030-01-04', 4);
    expect(r.map((x) => x.date)).toEqual(['2030-01-01', '2030-01-02', '2030-01-03', '2030-01-04']);
    expect(r.map((x) => x.amount)).toEqual([null, 8, null, 1]);
  });
  it('skips a counter reset instead of counting it', () => {
    const pts = [hp(at('2030-01-02', 8), { totalWater: 5000 }), hp(at('2030-01-02', 9), { totalWater: 40 }), hp(at('2030-01-02', 10), { totalWater: 90 })];
    expect(dailyUse(pts, 'totalWater', '2030-01-02', 1)[0].amount).toBe(50);
  });
  it('ignores records with no value and returns nulls for no history at all', () => {
    expect(dailyUse([hp(at('2030-01-02', 8)), hp(at('2030-01-02', 9))], 'energy', '2030-01-02', 2).map((x) => x.amount)).toEqual([null, null]);
    expect(dailyUse([], 'energy', '2030-01-02', 1)).toEqual([{ date: '2030-01-02', amount: null }]);
  });
  it('dayKey is the local date', () => { expect(dayKey(at('2030-03-09', 23, 59))).toBe('2030-03-09'); });
});

describe('detectAlerts: tank', () => {
  const now = at('2030-01-02', 14);
  const series = (levels: number[], gapMin: number) => levels.map((l, i) => sm(now - (levels.length - 1 - i) * gapMin * 60_000, { tankLevel: l }));
  it('raises a leak alert when the tank falls 15 points in about 10 minutes', () => {
    const a = detectAlerts(series([80, 75, 70, 65], 3), now, DEFAULT_LIMITS);
    expect(a.map((x) => x.kind)).toEqual(['tankDrop']);
    expect(a[0].type).toBe('leakAlert');
  });
  it('stays quiet for a slow fall, a rise, or too short a window', () => {
    expect(detectAlerts(series([80, 78, 76, 74], 3), now, DEFAULT_LIMITS)).toEqual([]);
    expect(detectAlerts(series([50, 60, 70, 80], 3), now, DEFAULT_LIMITS)).toEqual([]);
    expect(detectAlerts(series([80, 60], 1), now, DEFAULT_LIMITS)).toEqual([]);
  });
  it('never alerts on demo data or missing levels', () => {
    expect(detectAlerts(series([80, 75, 70, 65], 3).map((s) => ({ ...s, reading: { ...s.reading, demo: true } })), now, DEFAULT_LIMITS)).toEqual([]);
    expect(detectAlerts([sm(now - 9 * 60_000), sm(now)], now, DEFAULT_LIMITS)).toEqual([]);
  });
});

describe('detectAlerts: night flow', () => {
  const night = at('2030-01-02', 2, 30);
  const flows = (day: number, vals: (number | null)[]) => vals.map((v, i) => sm(day - (vals.length - 1 - i) * 2.5 * 60_000, { flowRate: v }));
  it('raises an alert when water keeps flowing in the quiet hours', () => {
    expect(detectAlerts(flows(night, [1, 1.2, 0.9, 1, 1.1]), night, DEFAULT_LIMITS).map((x) => x.kind)).toEqual(['nightFlow']);
  });
  it('does not raise one by day, when flow stops for a moment, or when a value is missing', () => {
    const day = at('2030-01-02', 14);
    expect(detectAlerts(flows(day, [1, 1.2, 0.9, 1, 1.1]), day, DEFAULT_LIMITS)).toEqual([]);
    expect(detectAlerts(flows(night, [1, 1.2, 0.1, 1, 1.1]), night, DEFAULT_LIMITS)).toEqual([]);
    expect(detectAlerts(flows(night, [1, null, 0.9, 1, 1.1]), night, DEFAULT_LIMITS)).toEqual([]);
  });
  it('knows the quiet hours', () => { expect(isQuietHour(at('2030-01-02', 4, 59))).toBe(true); expect(isQuietHour(at('2030-01-02', 5))).toBe(false); expect(isQuietHour(at('2030-01-02', 0))).toBe(true); });
});

describe('detectAlerts: power limit', () => {
  const now = at('2030-01-02', 14);
  const p = (vals: (number | null)[]) => vals.map((v, i) => sm(now - (vals.length - 1 - i) * 15_000, { power: v }));
  it('needs three readings in a row over the limit', () => {
    expect(detectAlerts(p([5200, 5300, 5400]), now, { ...DEFAULT_LIMITS, powerLimitW: 5000 }).map((x) => x.kind)).toEqual(['powerLimit']);
    expect(detectAlerts(p([5200, 4000, 5400]), now, { ...DEFAULT_LIMITS, powerLimitW: 5000 })).toEqual([]);
    expect(detectAlerts(p([5200, 5400]), now, { ...DEFAULT_LIMITS, powerLimitW: 5000 })).toEqual([]);
    expect(detectAlerts(p([5200, null, 5400]), now, { ...DEFAULT_LIMITS, powerLimitW: 5000 })).toEqual([]);
  });
  it('does nothing without a limit, and never on demo data', () => {
    expect(detectAlerts(p([9000, 9000, 9000]), now, DEFAULT_LIMITS)).toEqual([]);
    expect(detectAlerts(p([9000, 9000, 9000]).map((s) => ({ ...s, reading: { ...s.reading, demo: true } })), now, { ...DEFAULT_LIMITS, powerLimitW: 5000 })).toEqual([]);
  });
});

describe('helpers', () => {
  it('alert ids carry the hour so there is at most one notice per hour', () => {
    const t = at('2030-01-02', 14, 5);
    expect(alertDocId('leakAlert', 'admin', t)).toBe(alertDocId('leakAlert', 'admin', t + 10 * 60_000));
    expect(alertDocId('leakAlert', 'admin', t)).not.toBe(alertDocId('leakAlert', 'admin', t + 2 * 3_600_000));
    expect(alertDocId('waterAlert', 'admin', t)).toBe(alertDocId('waterAlert', 'admin', t + 2 * 3_600_000)); // six-hour bucket for tank and board alerts
    expect(alertDocId('powerAlert', 'facility', t)).toMatch(/^powerAlert_facility_\d+$/);
  });
  it('checks the power limit', () => { expect(checkLimit('5000')).toBe(''); for (const v of ['', 'abc', '12.5', '50', '2000000']) expect(checkLimit(v)).not.toBe(''); });
  it('lineOf leaves out missing values, oldest first', () => {
    expect(lineOf([hp(3, { power: 30 }), hp(1, { power: 10 }), hp(2)], 'power')).toEqual([{ t: 1, v: 10 }, { t: 3, v: 30 }]);
  });
});

const L = (o: Partial<Limits> = {}): Limits => ({ ...DEFAULT_LIMITS, ...o });

describe('settings the admin can change', () => {
  it('a bigger fall size and a higher night flow make the leak alerts less sensitive', () => {
    const now = at('2030-01-02', 14);
    const falling = [80, 75, 70, 65].map((l, i) => sm(now - (3 - i) * 3 * 60_000, { tankLevel: l }));
    expect(detectAlerts(falling, now, L({ dropPoints: 15 })).map((x) => x.kind)).toEqual(['tankDrop']);
    expect(detectAlerts(falling, now, L({ dropPoints: 20 }))).toEqual([]);
    expect(detectAlerts(falling, now, L({ dropPoints: 10 }))[0].body).toMatch(/fell 15 points/);
    const night = at('2030-01-02', 2, 30);
    const flows = [1, 1.2, 0.9, 1, 1.1].map((v, i) => sm(night - (4 - i) * 2.5 * 60_000, { flowRate: v }));
    expect(detectAlerts(flows, night, L({ nightFlowLpm: 0.5 })).map((x) => x.kind)).toEqual(['nightFlow']);
    expect(detectAlerts(flows, night, L({ nightFlowLpm: 1.5 }))).toEqual([]);
  });
  it('the quiet hours can be moved', () => {
    const t = at('2030-01-02', 23, 30);
    const flows = [1, 1.2, 0.9, 1, 1.1].map((v, i) => sm(t - (4 - i) * 2.5 * 60_000, { flowRate: v }));
    expect(detectAlerts(flows, t, L())).toEqual([]);
    expect(detectAlerts(flows, t, L({ quietStart: 22, quietEnd: 24 })).map((x) => x.kind)).toEqual(['nightFlow']);
    expect(isQuietHour(t, 22, 24)).toBe(true);
  });
  it('tank low and full need two readings in a row, and are off when the level is not set', () => {
    const now = at('2030-01-02', 14);
    const two = (a: number, b: number) => [sm(now - 15_000, { tankLevel: a }), sm(now, { tankLevel: b })];
    expect(detectAlerts(two(18, 17), now, L({ tankLowPct: 20 })).map((x) => [x.kind, x.type])).toEqual([['tankLow', 'waterAlert']]);
    expect(detectAlerts(two(30, 17), now, L({ tankLowPct: 20 }))).toEqual([]);
    expect(detectAlerts(two(18, 17), now, L())).toEqual([]);
    expect(detectAlerts(two(97, 99), now, L({ tankFullPct: 95 })).map((x) => x.kind)).toEqual(['tankFull']);
    expect(detectAlerts(two(90, 99), now, L({ tankFullPct: 95 }))).toEqual([]);
    expect(detectAlerts([sm(now, { tankLevel: 10 })], now, L({ tankLowPct: 20 }))).toEqual([]);
    expect(detectAlerts(two(5, 5).map((s) => ({ ...s, reading: { ...s.reading, demo: true } })), now, L({ tankLowPct: 20 }))).toEqual([]);
  });
});

describe('offline boards', () => {
  const now = at('2030-01-02', 14);
  const b = (o: Partial<{ label: string; lastSeen: number | null; demo: boolean; retired: boolean }> = {}) => ({ label: 'Tank room', lastSeen: now - 3 * 60_000, demo: false, retired: false, ...o });
  it('names boards quiet for more than ten minutes', () => {
    expect(offlineBoards([b()], now)).toBeNull();
    const a = offlineBoards([b({ lastSeen: now - 12 * 60_000 })], now)!;
    expect(a).toMatchObject({ kind: 'boardOffline', type: 'deviceAlert', title: 'A sensor board is offline' });
    expect(a.body).toContain('Tank room (12 min)');
    expect(offlineBoards([b({ lastSeen: now - 12 * 60_000 }), b({ label: 'Roof', lastSeen: now - 60 * 60_000 })], now)!.title).toBe('2 sensor boards are offline');
  });
  it('ignores hidden boards, demo boards and boards that never reported', () => {
    expect(offlineBoards([b({ lastSeen: now - 99 * 60_000, retired: true }), b({ lastSeen: now - 99 * 60_000, demo: true }), b({ lastSeen: null })], now)).toBeNull();
  });
  it('shows "Unnamed board" for a board with no name', () => { expect(offlineBoards([b({ label: '', lastSeen: now - 20 * 60_000 })], now)!.body).toContain('Unnamed board'); });
});

describe('storing and reading the settings', () => {
  it('reads defaults for a missing or damaged document', () => {
    expect(parseLimits(undefined)).toEqual(DEFAULT_LIMITS);
    expect(parseLimits({ tankLowPct: 500, dropPoints: 'x', nightFlowLpm: 99, quietStart: 9, quietEnd: 3 })).toEqual(DEFAULT_LIMITS);
  });
  it('stores only what differs from the defaults and reads it back', () => {
    const l = L({ powerLimitW: 4000, tankLowPct: 20, tankFullPct: 95, dropPoints: 12, nightFlowLpm: 0.8, quietStart: 23, quietEnd: 24 });
    expect(limitsToDoc(DEFAULT_LIMITS)).toEqual({});
    expect(limitsToDoc(L({ tankLowPct: 20 }))).toEqual({ tankLowPct: 20 });
    expect(parseLimits(limitsToDoc(l))).toEqual(l);
  });
  it('checks the water alert form', () => {
    const ok = readAlertForm({ ...formOf(DEFAULT_LIMITS), tankLow: '20', tankFull: '95' }, DEFAULT_LIMITS);
    expect(ok).toEqual({ limits: L({ tankLowPct: 20, tankFullPct: 95 }) });
    const err = (o: object) => (readAlertForm({ ...formOf(DEFAULT_LIMITS), ...o }, DEFAULT_LIMITS) as { error: string }).error;
    expect(err({ tankLow: '0' })).toMatch(/low level/);
    expect(err({ tankFull: '101' })).toMatch(/full level/);
    expect(err({ tankLow: '90', tankFull: '80' })).toMatch(/below the full/);
    expect(err({ drop: '3' })).toMatch(/fall size/);
    expect(err({ flow: 'abc' })).toMatch(/Night flow/);
    expect(err({ qStart: '25' })).toMatch(/Quiet hours/);
    expect(err({ qStart: '6', qEnd: '6' })).toMatch(/end after/);
    expect(readAlertForm({ ...formOf(DEFAULT_LIMITS), tankLow: '', tankFull: '' }, DEFAULT_LIMITS)).toEqual({ limits: DEFAULT_LIMITS });
  });
});

describe('historyCsv', () => {
  it('writes oldest first, leaves missing values empty and marks demo rows', () => {
    const a = { t: Date.UTC(2026, 0, 2), power: null, energy: 5, totalWater: null, tankLevel: 40, flowRate: null, demo: true };
    const b = { t: Date.UTC(2026, 0, 1), power: 120.5, energy: null, totalWater: 900, tankLevel: null, flowRate: 0, demo: false };
    const lines = historyCsv([a, b]).trim().split('\n');
    expect(lines[0]).toBe('time_utc,power_w,energy_kwh,water_total_l,tank_level_pct,flow_l_per_min,data');
    expect(lines[1]).toBe('2026-01-01T00:00:00.000Z,120.5,,900,,0,real');
    expect(lines[2]).toBe('2026-01-02T00:00:00.000Z,,5,,40,,demo');
  });
  it('is only the header with no records', () => { expect(historyCsv([]).trim().split('\n')).toHaveLength(1); });
});
