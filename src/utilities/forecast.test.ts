import { describe, expect, it } from 'vitest';
import { forecastUse, hoursText, tankEstimate, tankSoonAlert } from './forecast';
import type { HistoryPoint } from './types';

const H = 3_600_000;
const NOW = new Date(2026, 11, 18, 12, 0).getTime();
const pt = (t: number, o: Partial<HistoryPoint> = {}): HistoryPoint => ({ t, power: null, energy: null, totalWater: null, tankLevel: null, flowRate: null, demo: false, ...o });

/** A water counter that rises `perDay` litres each day for `days` days before today, two records a day. */
const counter = (days: number, perDay: (d: number) => number, demo = false) => {
  const out: HistoryPoint[] = [];
  let total = 1000;
  for (let d = days; d >= 1; d--) {
    const base = new Date(2026, 11, 18 - d, 0, 5).getTime();
    out.push(pt(base, { totalWater: total, demo }));
    total += perDay(d);
    out.push(pt(base + 23 * H, { totalWater: total, demo }));
    total += 1;
  }
  return out;
};

describe('forecastUse', () => {
  it('averages complete days and scales to a week', () => {
    const f = forecastUse(counter(5, () => 1000), 'totalWater', NOW)!;
    expect(f.basedOnDays).toBeGreaterThanOrEqual(3);
    expect(f.perDay).toBeGreaterThan(900);
    expect(f.week).toBeCloseTo(f.perDay * 7);
    expect(f.trend).toBe('steady');
  });
  it('shows a rising trend', () => expect(forecastUse(counter(6, (d) => 3000 - d * 400), 'totalWater', NOW)!.trend).toBe('up'));
  it('is null with fewer than 3 days of data', () => expect(forecastUse(counter(2, () => 1000), 'totalWater', NOW)).toBeNull());
  it('never uses demo records', () => expect(forecastUse(counter(6, () => 1000, true), 'totalWater', NOW)).toBeNull());
  it('is null with no records', () => expect(forecastUse([], 'energy', NOW)).toBeNull());
});

describe('a partial first day', () => {
  it('is left out so the trend is not wrongly "up"', () => {
    const base = counter(6, () => 1000);
    // the first day only has the late half of its use
    const first = new Date(2026, 11, 12, 12, 0).getTime();
    const trimmed = base.filter((p) => p.t >= first);
    expect(forecastUse(trimmed, 'totalWater', NOW)!.trend).toBe('steady');
  });
});

describe('tankEstimate', () => {
  const series = (start: number, slope: number, n = 8) => Array.from({ length: n }, (_, i) => pt(NOW - (n - 1 - i) * 0.25 * H, { tankLevel: start + slope * i * 0.25 }));
  it('estimates the time to empty from the fall', () => {
    const e = tankEstimate(series(80, -10), NOW, null)!;
    expect(e.kind).toBe('falling');
    if (e.kind === 'falling') { expect(e.ratePerHour).toBeCloseTo(10, 0); expect(e.hoursLeft).toBeCloseTo(6.5, 0); }
  });
  it('uses the low alert level as the target', () => {
    const e = tankEstimate(series(80, -10), NOW, 30)!;
    if (e.kind === 'falling') expect(e.hoursLeft).toBeLessThan(5);
  });
  it('says steady or rising rather than guessing', () => {
    expect(tankEstimate(series(60, 0), NOW, null)).toEqual({ kind: 'steady' });
    expect(tankEstimate(series(40, 20), NOW, null)).toEqual({ kind: 'rising' });
  });
  it('is null with too few, demo or stale records', () => {
    expect(tankEstimate(series(80, -10, 3), NOW, null)).toBeNull();
    expect(tankEstimate(series(80, -10).map((p) => ({ ...p, demo: true })), NOW, null)).toBeNull();
    expect(tankEstimate(series(80, -10), NOW + 2 * H, null)).toBeNull();
  });
  it('is null when the tank is already at or below the target', () => expect(tankEstimate(series(20, -2), NOW, 40)).toBeNull());
});

describe('hoursText', () => {
  it('words the time', () => {
    expect(hoursText(30)).toBe('more than a day');
    expect(hoursText(3.2)).toBe('about 3 hours');
    expect(hoursText(0.5)).toBe('about 30 minutes');
  });
});

describe('tankSoonAlert', () => {
  const series = (start: number, slope: number, n = 8) => Array.from({ length: n }, (_, i) => pt(NOW - (n - 1 - i) * 0.25 * H, { tankLevel: start + slope * i * 0.25 }));
  it('warns when the tank may reach the low level within 2 hours', () => {
    const a = tankSoonAlert(series(60, -10), NOW, 40)!;
    expect(a.type).toBe('tankSoon');
    expect(a.body).toContain('Estimate');
    expect(a.body).toContain('40%');
  });
  it('does not warn when it is more than 2 hours away, steady, or demo', () => {
    expect(tankSoonAlert(series(90, -4), NOW, 20)).toBeNull();
    expect(tankSoonAlert(series(60, 0), NOW, 40)).toBeNull();
    expect(tankSoonAlert(series(60, -10).map((p) => ({ ...p, demo: true })), NOW, 40)).toBeNull();
  });
  it('uses "empty" when no low level is set', () => expect(tankSoonAlert(series(30, -10), NOW, null)!.body).toContain('empty'));
});
