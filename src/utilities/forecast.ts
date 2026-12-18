import { dailyUse, dayKey, type HistoryPoint, type SensorAlert, type UseField } from './types';

// Forecasts are ESTIMATES from the board's own history. They never use demo records and never invent a number:
// with too little real data they return null and the screen says so.

export const MIN_DAYS = 3;
export interface UseForecast { perDay: number; week: number; basedOnDays: number; trend: 'up' | 'down' | 'steady' }

/** Next week's use from the average of the complete past days that have a real figure. Today is left out (it is not finished). */
export function forecastUse(points: HistoryPoint[], field: UseField, now: number): UseForecast | null {
  const real = points.filter((p) => !p.demo);
  const yesterday = dayKey(now - 86_400_000);
  const first = real.filter((p) => p[field] !== null).reduce<number | null>((m, p) => (m === null || p.t < m ? p.t : m), null);
  let days = dailyUse(real, field, yesterday, 7).filter((d): d is { date: string; amount: number } => d.amount !== null);
  // The first day of the history usually starts in the middle of the day, so its figure is too small: leave it out when there are enough other days.
  if (first !== null && days.length > MIN_DAYS && days[0].date === dayKey(first)) days = days.slice(1);
  if (days.length < MIN_DAYS) return null;
  const avg = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length;
  const perDay = avg(days.map((d) => d.amount));
  const half = Math.floor(days.length / 2);
  const early = avg(days.slice(0, half).map((d) => d.amount));
  const late = avg(days.slice(days.length - half).map((d) => d.amount));
  const change = early > 0 ? (late - early) / early : 0;
  return { perDay, week: perDay * 7, basedOnDays: days.length, trend: change > 0.1 ? 'up' : change < -0.1 ? 'down' : 'steady' };
}

export const TANK_WINDOW_HOURS = 6;
export const TANK_MIN_POINTS = 4;
export const TANK_MAX_AGE_MS = 45 * 60_000;
export type TankEstimate = { kind: 'falling'; hoursLeft: number; ratePerHour: number; target: number } | { kind: 'steady' } | { kind: 'rising' };

/**
 * When the tank will reach `targetPct` (the low alert level, or 0), from the fall over the last 6 hours (a straight line through real records).
 * null when there are too few or too old records, or the latest record is already at or below the target.
 */
export type TankResult = TankEstimate | null;
export function tankEstimate(points: HistoryPoint[], now: number, targetPct: number | null): TankResult {
  const target = targetPct ?? 0;
  const pts = points
    .filter((p) => !p.demo && p.tankLevel !== null && p.t >= now - TANK_WINDOW_HOURS * 3_600_000 && p.t <= now)
    .sort((a, b) => a.t - b.t);
  if (pts.length < TANK_MIN_POINTS) return null;
  const last = pts[pts.length - 1];
  if (now - last.t > TANK_MAX_AGE_MS) return null;
  const level = last.tankLevel as number;
  if (level <= target) return null;
  // least squares slope in percentage points per hour
  const n = pts.length;
  const xs = pts.map((p) => (p.t - pts[0].t) / 3_600_000);
  const ys = pts.map((p) => p.tankLevel as number);
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  const num = xs.reduce((a, x, i) => a + (x - mx) * (ys[i] - my), 0);
  const den = xs.reduce((a, x) => a + (x - mx) ** 2, 0);
  if (den === 0) return null;
  const slope = num / den;
  if (slope >= 0.5) return { kind: 'rising' };
  if (slope > -0.5) return { kind: 'steady' };
  return { kind: 'falling', hoursLeft: (level - target) / -slope, ratePerHour: -slope, target };
}

/** "about 3 hours", "about 40 minutes", "more than a day". */
export function hoursText(h: number): string {
  if (h >= 24) return 'more than a day';
  if (h >= 1.5) return `about ${Math.round(h)} hours`;
  return `about ${Math.max(5, Math.round((h * 60) / 5) * 5)} minutes`;
}

/** A notice is raised when the estimate says the tank may reach the low level (or empty) within this many hours. */
export const TANK_SOON_HOURS = 2;
export function tankSoonAlert(points: HistoryPoint[], now: number, lowPct: number | null): SensorAlert | null {
  const e = tankEstimate(points, now, lowPct);
  if (!e || e.kind !== 'falling' || e.hoursLeft > TANK_SOON_HOURS) return null;
  const goal = lowPct === null ? 'empty' : `${lowPct}%`;
  return { kind: 'tankSoon', type: 'tankSoon', title: 'Water tank may run low soon', body: `Estimate: the tank may reach ${goal} in ${hoursText(e.hoursLeft)} (falling about ${Number(e.ratePerHour.toFixed(1))} points an hour). This is a guess from the last 6 hours.` };
}
