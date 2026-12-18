// Water and electricity logic. Pure functions so they can be tested without Firebase.
// Rules of this app: never invent a number. A day with no history shows "--", not 0.
import type { Reading } from '../sensors/types';

export interface HistoryPoint { t: number; power: number | null; energy: number | null; totalWater: number | null; tankLevel: number | null; flowRate: number | null; demo: boolean }
export type UseField = 'energy' | 'totalWater';

const pad = (n: number) => String(n).padStart(2, '0');
export const dayKey = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };

export interface DayUse { date: string; amount: number | null }
/**
 * Use per day from a running counter (energy in kWh, water in litres): the sum of the rises between neighbouring records,
 * counted on the day of the later record. A fall (the counter was reset or the board restarted) is skipped, never counted.
 * A day with fewer than two records around it has no figure (null).
 */
export function dailyUse(points: HistoryPoint[], field: UseField, endDay: string, days: number): DayUse[] {
  const sorted = points.filter((p) => p[field] !== null).sort((a, b) => a.t - b.t);
  const by = new Map<string, number>();
  for (let i = 1; i < sorted.length; i++) {
    const rise = (sorted[i][field] as number) - (sorted[i - 1][field] as number);
    if (rise < 0) continue;
    const k = dayKey(sorted[i].t);
    by.set(k, (by.get(k) ?? 0) + rise);
  }
  const end = new Date(`${endDay}T12:00:00`);
  const out: DayUse[] = [];
  for (let k = days - 1; k >= 0; k--) {
    const date = dayKey(end.getTime() - k * 86_400_000);
    out.push({ date, amount: by.has(date) ? by.get(date)! : null });
  }
  return out;
}

export interface Sample { t: number; reading: Reading }

/** What the admin can tune. null means "off" (no power limit, no tank low or full alert). */
export interface Limits { powerLimitW: number | null; tankLowPct: number | null; tankFullPct: number | null; dropPoints: number; nightFlowLpm: number; quietStart: number; quietEnd: number }
export const DEFAULT_LIMITS: Limits = { powerLimitW: null, tankLowPct: null, tankFullPct: null, dropPoints: 15, nightFlowLpm: 0.5, quietStart: 0, quietEnd: 5 };
export const TANK_DROP_MINUTES = 10;
export const NIGHT_FLOW_MINUTES = 10;
export const POWER_SAMPLES = 3;
export const BOARD_OFFLINE_MINUTES = 10;

const intIn = (v: unknown, lo: number, hi: number) => (typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi ? v : null);
/** Reads the stored settings. Anything missing or out of range falls back to the default (or off). */
export function parseLimits(d: Record<string, unknown> | undefined): Limits {
  const x = d ?? {};
  const flow = typeof x.nightFlowLpm === 'number' && x.nightFlowLpm >= 0.1 && x.nightFlowLpm <= 20 ? x.nightFlowLpm : DEFAULT_LIMITS.nightFlowLpm;
  const qs = intIn(x.quietStart, 0, 23), qe = intIn(x.quietEnd, 1, 24);
  const quiet = qs !== null && qe !== null && qs < qe;
  return {
    powerLimitW: intIn(x.powerLimitW, 100, 1_000_000), tankLowPct: intIn(x.tankLowPct, 1, 99), tankFullPct: intIn(x.tankFullPct, 2, 100),
    dropPoints: intIn(x.dropPoints, 5, 50) ?? DEFAULT_LIMITS.dropPoints, nightFlowLpm: flow,
    quietStart: quiet ? qs : DEFAULT_LIMITS.quietStart, quietEnd: quiet ? qe : DEFAULT_LIMITS.quietEnd,
  };
}
/** The document to store: only what differs from the defaults is written. */
export function limitsToDoc(l: Limits): Record<string, number> {
  const o: Record<string, number> = {};
  if (l.powerLimitW !== null) o.powerLimitW = l.powerLimitW;
  if (l.tankLowPct !== null) o.tankLowPct = l.tankLowPct;
  if (l.tankFullPct !== null) o.tankFullPct = l.tankFullPct;
  if (l.dropPoints !== DEFAULT_LIMITS.dropPoints) o.dropPoints = l.dropPoints;
  if (l.nightFlowLpm !== DEFAULT_LIMITS.nightFlowLpm) o.nightFlowLpm = l.nightFlowLpm;
  if (l.quietStart !== DEFAULT_LIMITS.quietStart || l.quietEnd !== DEFAULT_LIMITS.quietEnd) { o.quietStart = l.quietStart; o.quietEnd = l.quietEnd; }
  return o;
}

export interface AlertForm { tankLow: string; tankFull: string; drop: string; flow: string; qStart: string; qEnd: string }
export const formOf = (l: Limits): AlertForm => ({ tankLow: l.tankLowPct === null ? '' : String(l.tankLowPct), tankFull: l.tankFullPct === null ? '' : String(l.tankFullPct), drop: String(l.dropPoints), flow: String(l.nightFlowLpm), qStart: String(l.quietStart), qEnd: String(l.quietEnd) });
/** Checks the water alert form. Returns the new limits, or the text of the first problem. */
export function readAlertForm(f: AlertForm, base: Limits): { limits: Limits } | { error: string } {
  const whole = (v: string) => (/^[0-9]+$/.test(v.trim()) ? Number(v) : NaN);
  const low = f.tankLow.trim() === '' ? null : whole(f.tankLow), full = f.tankFull.trim() === '' ? null : whole(f.tankFull);
  if (low !== null && !(low >= 1 && low <= 99)) return { error: 'Tank low level must be a whole number from 1 to 99, or empty to switch it off.' };
  if (full !== null && !(full >= 2 && full <= 100)) return { error: 'Tank full level must be a whole number from 2 to 100, or empty to switch it off.' };
  if (low !== null && full !== null && low >= full) return { error: 'The low level must be below the full level.' };
  const drop = whole(f.drop);
  if (!(drop >= 5 && drop <= 50)) return { error: 'The fall size must be a whole number of points from 5 to 50.' };
  const flow = Number(f.flow);
  if (!f.flow.trim() || !Number.isFinite(flow) || flow < 0.1 || flow > 20) return { error: 'Night flow must be between 0.1 and 20 L/min.' };
  const qs = whole(f.qStart), qe = whole(f.qEnd);
  if (!(qs >= 0 && qs <= 23) || !(qe >= 1 && qe <= 24)) return { error: 'Quiet hours: start 0 to 23 and end 1 to 24 (24-hour clock).' };
  if (qs >= qe) return { error: 'The quiet hours must end after they start.' };
  return { limits: { ...base, tankLowPct: low, tankFullPct: full, dropPoints: drop, nightFlowLpm: flow, quietStart: qs, quietEnd: qe } };
}

export const isQuietHour = (t: number, start = DEFAULT_LIMITS.quietStart, end = DEFAULT_LIMITS.quietEnd) => { const h = new Date(t).getHours(); return h >= start && h < end; };

export type AlertKind = 'tankDrop' | 'nightFlow' | 'powerLimit' | 'tankLow' | 'tankFull' | 'boardOffline' | 'cameraOffline' | 'motion' | 'tankSoon';
export type AlertType = 'leakAlert' | 'powerAlert' | 'waterAlert' | 'deviceAlert' | 'cameraAlert' | 'motionAlert' | 'tankSoon';
export interface SensorAlert { kind: AlertKind; type: AlertType; title: string; body: string }

/**
 * Looks at the readings seen in the last few minutes and says which alerts apply.
 * Demo readings never raise an alert. A missing value (null) never counts toward one.
 * `samples` must be live readings, oldest first.
 */
export function detectAlerts(samples: Sample[], now: number, lim: Limits): SensorAlert[] {
  const live = samples.filter((s) => !s.reading.demo);
  const out: SensorAlert[] = [];

  const tank = live.filter((s) => s.reading.tankLevel !== null && now - s.t <= TANK_DROP_MINUTES * 60_000);
  if (tank.length >= 2) {
    const first = tank[0], last = tank[tank.length - 1];
    const spanOk = last.t - first.t >= (TANK_DROP_MINUTES - 2) * 60_000;
    const drop = (first.reading.tankLevel as number) - (last.reading.tankLevel as number);
    if (spanOk && drop >= lim.dropPoints) out.push({ kind: 'tankDrop', type: 'leakAlert', title: 'Water tank is falling fast', body: `The tank fell ${Math.round(drop)} points in about ${Math.round((last.t - first.t) / 60_000)} minutes. This may be a leak or very heavy use.` });
  }

  const flow = live.filter((s) => now - s.t <= NIGHT_FLOW_MINUTES * 60_000 + 30_000);
  if (isQuietHour(now, lim.quietStart, lim.quietEnd) && flow.length >= 2 && flow.every((s) => isQuietHour(s.t, lim.quietStart, lim.quietEnd) && s.reading.flowRate !== null)) {
    const spanOk = flow[flow.length - 1].t - flow[0].t >= (NIGHT_FLOW_MINUTES - 1) * 60_000;
    if (spanOk && flow.every((s) => (s.reading.flowRate as number) >= lim.nightFlowLpm)) out.push({ kind: 'nightFlow', type: 'leakAlert', title: 'Water is flowing at night', body: `Flow stayed above ${lim.nightFlowLpm} L/min for about ${NIGHT_FLOW_MINUTES} minutes in the quiet hours. This may be a leak.` });
  }

  // Tank low or full: two readings in a row, so one odd reading cannot trigger it.
  const lastTwo = live.slice(-2).filter((s) => s.reading.tankLevel !== null && now - s.t <= 120_000);
  if (lastTwo.length === 2) {
    const [a, b] = lastTwo.map((s) => s.reading.tankLevel as number);
    if (lim.tankLowPct !== null && a < lim.tankLowPct && b < lim.tankLowPct) out.push({ kind: 'tankLow', type: 'waterAlert', title: 'Water tank is low', body: `The tank is at ${Math.round(b)}%, below the low level of ${lim.tankLowPct}%.` });
    if (lim.tankFullPct !== null && a >= lim.tankFullPct && b >= lim.tankFullPct) out.push({ kind: 'tankFull', type: 'waterAlert', title: 'Water tank is full', body: `The tank is at ${Math.round(b)}%, at or above the full level of ${lim.tankFullPct}%.` });
  }

  if (lim.powerLimitW !== null) {
    const lastN = live.slice(-POWER_SAMPLES);
    if (lastN.length === POWER_SAMPLES && now - lastN[0].t <= 120_000 && lastN.every((s) => s.reading.power !== null && (s.reading.power as number) > (lim.powerLimitW as number))) {
      const w = Math.round(lastN[lastN.length - 1].reading.power as number);
      out.push({ kind: 'powerLimit', type: 'powerAlert', title: 'Power use is over the limit', body: `Power is ${w} W, above the society limit of ${lim.powerLimitW} W.` });
    }
  }
  return out;
}

export interface BoardSeen { label: string; lastSeen: number | null; demo: boolean; retired: boolean }
/** Boards that reported before but have been quiet for a while. Hidden boards, demo boards and boards that never reported are left out. */
export function offlineBoards(boards: BoardSeen[], now: number, minutes = BOARD_OFFLINE_MINUTES): SensorAlert | null {
  const quiet = boards.filter((b) => !b.retired && !b.demo && b.lastSeen !== null && now - b.lastSeen > minutes * 60_000);
  if (!quiet.length) return null;
  const names = quiet.map((b) => `${b.label || 'Unnamed board'} (${Math.round((now - (b.lastSeen as number)) / 60_000)} min)`).join(', ');
  return { kind: 'boardOffline', type: 'deviceAlert', title: quiet.length === 1 ? 'A sensor board is offline' : `${quiet.length} sensor boards are offline`, body: `No report for more than ${minutes} minutes: ${names}.` };
}

/**
 * One notice per kind of alert per time bucket at most: the id carries the bucket, so a second open app cannot add a duplicate.
 * Leak and power alerts use one hour; the tank, and offline board alerts use six hours so they do not nag.
 */
export const bucketMs = (type: AlertType) => (type === 'waterAlert' || type === 'deviceAlert' || type === 'cameraAlert' || type === 'tankSoon' ? 6 * 3_600_000 : 3_600_000);
export const hourBucket = (t: number, type: AlertType = 'leakAlert') => Math.floor(t / bucketMs(type));
export const alertDocId = (type: AlertType, role: 'admin' | 'facility', t: number) => `${type}_${role}_${hourBucket(t, type)}`;

export const checkLimit = (v: string): string => {
  const n = Number(v);
  if (!v.trim() || !Number.isInteger(n)) return 'Enter the limit in whole watts.';
  if (n < 100 || n > 1_000_000) return 'The limit must be between 100 and 1,000,000 W.';
  return '';
};

/** Newest value per field name of a history set, for a tiny trend line. Missing values are left out, not zeroed. */
export function lineOf(points: HistoryPoint[], field: 'power' | 'tankLevel'): { t: number; v: number }[] {
  return points.filter((p) => p[field] !== null).sort((a, b) => a.t - b.t).map((p) => ({ t: p.t, v: p[field] as number }));
}

/** CSV text of the history records, oldest first. Missing values are left empty (never a made-up number); demo rows are marked. */
export function historyCsv(points: HistoryPoint[]): string {
  const cell = (v: number | null) => (v === null ? '' : String(v));
  const rows = [...points].sort((a, b) => a.t - b.t).map((p) =>
    [new Date(p.t).toISOString(), cell(p.power), cell(p.energy), cell(p.totalWater), cell(p.tankLevel), cell(p.flowRate), p.demo ? 'demo' : 'real'].join(','));
  return ['time_utc,power_w,energy_kwh,water_total_l,tank_level_pct,flow_l_per_min,data', ...rows].join('\n') + '\n';
}
