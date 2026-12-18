import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { watchNotices } from '../../data/service';
import { formatWhen, type Notice } from '../../data/types';
import type { Profile } from '../../auth/types';
import { chooseCurrent, metricText, type Current, type Reading } from '../../sensors/types';
import { useSensors } from '../../sensors/SensorProvider';
import { watchHistory, watchLimits } from '../../utilities/service';
import { MIN_DAYS, TANK_MIN_POINTS, forecastUse, hoursText, tankEstimate } from '../../utilities/forecast';
import { dailyUse, dayKey, historyCsv, type DayUse, type HistoryPoint, type Limits } from '../../utilities/types';

export const NONE: Current = chooseCurrent(null, null, 0);
export const useCurrent = () => useSensors() ?? NONE;

export function Metric({ c, label, pick, digits, unit }: { c: Current; label: string; pick: (r: Reading) => number | null; digits: number; unit: string }) {
  const m = metricText(c, pick, digits, unit, label);
  return (
    <div>
      <span className="muted small">{label}</span>
      <strong className={`val ${m.text === 'Sensor offline' ? 'tone-offline small-val' : m.text === '--' ? 'tone-none' : ''}`} aria-label={m.aria}>{m.text}</strong>
    </div>
  );
}

/** The last 7 days of the board's 15-minute records. null while loading. */
export function useHistory(me: Profile): HistoryPoint[] | null {
  const [h, setH] = useState<HistoryPoint[] | null>(null);
  useEffect(() => watchHistory(me, 24 * 7, setH, () => setH([])), [me.uid, me.societyId]);
  return h;
}

/** The society's alert settings. null while loading. */
export function useLimits(me: Profile): Limits | null {
  const [l, setL] = useState<Limits | null>(null);
  useEffect(() => watchLimits(me, setL, () => setL(null)), [me.uid, me.societyId]);
  return l;
}

/** A small line of one value over time. Gaps are not joined across more than 3 hours, and nothing is drawn without data. */
export function LineChart({ points, label, unit, digits = 0, min, max }: { points: { t: number; v: number }[]; label: string; unit: string; digits?: number; min?: number; max?: number }) {
  if (points.length < 2) return <p className="muted small">No history yet for {label.toLowerCase()}. The board stores one record every 15 minutes.</p>;
  const w = 320, h = 90;
  const t0 = points[0].t, t1 = points[points.length - 1].t;
  const lo = min ?? Math.min(...points.map((p) => p.v)), hi = max ?? Math.max(...points.map((p) => p.v));
  const x = (t: number) => ((t - t0) / Math.max(1, t1 - t0)) * (w - 8) + 4;
  const y = (v: number) => h - 6 - ((v - lo) / Math.max(1e-9, hi - lo)) * (h - 12);
  const segs: string[] = [];
  let cur: string[] = [];
  points.forEach((p, i) => {
    if (i > 0 && p.t - points[i - 1].t > 3 * 3_600_000) { if (cur.length > 1) segs.push(cur.join(' ')); cur = []; }
    cur.push(`${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`);
  });
  if (cur.length > 1) segs.push(cur.join(' '));
  const f = (v: number) => `${Number(v.toFixed(digits))} ${unit}`;
  return (
    <figure className="linechart" role="img" aria-label={`${label}, last 24 hours: lowest ${f(Math.min(...points.map((p) => p.v)))}, highest ${f(Math.max(...points.map((p) => p.v)))}, latest ${f(points[points.length - 1].v)}`}>
      <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true">{segs.map((s, i) => <polyline key={i} points={s} fill="none" style={{ stroke: 'var(--accent)' }} strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />)}</svg>
      <figcaption className="small muted">Low {f(Math.min(...points.map((p) => p.v)))} · High {f(Math.max(...points.map((p) => p.v)))} · Latest {f(points[points.length - 1].v)}</figcaption>
    </figure>
  );
}

const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/** Bars per day. A day with no records shows "--", never 0. */
export function DayBars({ days, label, unit, digits = 0 }: { days: DayUse[]; label: string; unit: string; digits?: number }) {
  const max = Math.max(1, ...days.map((d) => d.amount ?? 0));
  const text = days.map((d) => `${d.date}: ${d.amount === null ? 'no data' : `${Number(d.amount.toFixed(digits))} ${unit}`}`).join('; ');
  return (
    <div className="daybars" role="img" aria-label={`${label} per day. ${text}`}>
      {days.map((d) => (
        <div key={d.date} className="daybar" aria-hidden="true">
          <div className="daybar-track"><div className="daybar-fill" style={{ height: d.amount === null ? '0%' : `${Math.max(2, (d.amount / max) * 100)}%` }} /></div>
          <span className="small">{WEEKDAY[new Date(`${d.date}T12:00:00`).getDay()]}</span>
          <span className="small muted">{d.amount === null ? '--' : Number(d.amount.toFixed(digits))}</span>
        </div>
      ))}
    </div>
  );
}

/** Downloads the loaded history (up to 7 days) as a CSV file. */
export function ExportCsv({ hist }: { hist: HistoryPoint[] | null }) {
  const has = !!hist && hist.length > 0;
  const save = () => {
    if (!hist) return;
    const url = URL.createObjectURL(new Blob([historyCsv(hist)], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = `nexus-history-${dayKey(Date.now())}.csv`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <section className="card" aria-labelledby="csv-h">
      <h2 id="csv-h">Export history</h2>
      <p className="muted small">Saves the last 7 days of 15-minute records as a spreadsheet file (CSV). Empty cells mean the board sent no value. Demo rows are marked "demo".</p>
      <button type="button" className="btn ghost" onClick={save} disabled={!has}>Download CSV</button>
      {hist !== null && !has && <p className="muted small">No records to export yet.</p>}
    </section>
  );
}

/** The most recent notices of the given types that this user receives (admin and facility only). */
export function AlertLog({ me, types, title, empty }: { me: Profile; types: Notice['type'][]; title: string; empty: string }) {
  const [list, setList] = useState<Notice[] | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => watchNotices(me, (l) => setList(l), () => setErr('Could not load the alert log.')), [me.uid, me.societyId, me.role]);
  const rows = list?.filter((n) => types.includes(n.type)).slice(0, 10);
  return (
    <section className="card" aria-labelledby="log-h">
      <h2 id="log-h">{title}</h2>
      {err && <p role="alert" className="form-error">{err}</p>}
      {list === null && !err && <p className="muted">Loading…</p>}
      {rows?.length === 0 && <p className="muted">{empty}</p>}
      <ul className="plain-list">
        {rows?.map((n) => (
          <li key={n.id}><strong>{n.title}</strong><br /><span className="muted small">{n.body} · {formatWhen(n.createdAt)}</span></li>
        ))}
      </ul>
      <p className="muted small">The 10 most recent. <Link to="/alerts">All alerts</Link></p>
    </section>
  );
}

const TREND_TEXT = { up: 'use is going up', down: 'use is going down', steady: 'use is steady' } as const;

/** Next week's use, as an ESTIMATE from the real (not demo) records of the last days. */
export function UseForecast({ hist, field, label, unit, digits = 0 }: { hist: HistoryPoint[] | null; field: 'energy' | 'totalWater'; label: string; unit: string; digits?: number }) {
  const f = hist ? forecastUse(hist, field, Date.now()) : null;
  const n = (v: number) => Number(v.toFixed(digits)).toLocaleString('en-IN');
  return (
    <section className="card" aria-labelledby={`fc-${field}`}>
      <h2 id={`fc-${field}`}>Next 7 days <span className="chip">Estimate</span></h2>
      {hist === null ? <p className="muted">Loading…</p> : f === null ? (
        <p className="muted small">Not enough real records yet to estimate. It needs at least {MIN_DAYS} complete days from the board (demo data is never used).</p>
      ) : (
        <>
          <p><strong className="big">{n(f.week)} {unit}</strong></p>
          <ForecastBars hist={hist ?? []} field={field} f={f} unit={unit} digits={digits} />
          <p className="small muted">{label} about {n(f.perDay)} {unit} a day, {TREND_TEXT[f.trend]}. Based on the last {f.basedOnDays} complete days.</p>
          <p className="small muted">A simple average, not a promise. Weather, guests and repairs can change it.</p>
        </>
      )}
    </section>
  );
}

/** When the tank may run low, from how fast it fell over the last 6 hours. */
export function TankForecast({ hist, lowPct }: { hist: HistoryPoint[] | null; lowPct: number | null }) {
  const e = hist ? tankEstimate(hist, Date.now(), lowPct) : null;
  const goal = lowPct === null ? 'empty' : `${lowPct}%`;
  return (
    <section className="card" aria-labelledby="tank-fc">
      <h2 id="tank-fc">Tank estimate <span className="chip">Estimate</span></h2>
      {hist === null ? <p className="muted">Loading…</p> : e === null ? (
        <p className="muted small">No estimate. It needs at least {TANK_MIN_POINTS} recent real records from the board, the latest less than 45 minutes old, and a level above {goal}.</p>
      ) : e.kind === 'falling' ? (
        <p role="status"><strong>May reach {goal} in {hoursText(e.hoursLeft)}</strong> <span className="small muted">(falling about {Number(e.ratePerHour.toFixed(1))} points an hour)</span></p>
      ) : (
        <p role="status"><strong>{e.kind === 'rising' ? 'The tank is filling.' : 'The tank level is steady.'}</strong> <span className="small muted">No time to {goal} to estimate.</span></p>
      )}
      <p className="small muted">A straight line through the last 6 hours. Refills and heavy use change it.</p>
    </section>
  );
}

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/** The last complete days (solid) followed by 7 predicted days (dashed, each the same average, so it is an estimate and not a daily guess). */
function ForecastBars({ hist, field, f, unit, digits }: { hist: HistoryPoint[]; field: 'energy' | 'totalWater'; f: ReturnType<typeof forecastUse> & object; unit: string; digits: number }) {
  const now = Date.now();
  const past = dailyUse(hist.filter((p) => !p.demo), field, dayKey(now - 86_400_000), 4);
  const next = Array.from({ length: 7 }, (_, i) => { const t = now + (i + 1) * 86_400_000; return { date: dayKey(t), amount: f.perDay }; });
  const max = Math.max(1, ...past.map((d) => d.amount ?? 0), f.perDay);
  const v = (x: number | null) => (x === null ? 'no data' : `${Number(x.toFixed(digits))} ${unit}`);
  const label = `Past days: ${past.map((d) => `${d.date} ${v(d.amount)}`).join('; ')}. Estimate for the next 7 days: about ${v(f.perDay)} a day.`;
  const bar = (d: { date: string; amount: number | null }, predicted: boolean) => (
    <div key={d.date} className="daybar" aria-hidden="true">
      <div className="daybar-track"><div className={`daybar-fill${predicted ? ' predicted' : ''}`} style={{ height: d.amount === null ? '0%' : `${Math.max(2, (d.amount / max) * 100)}%` }} /></div>
      <span className="small">{DAY_NAMES[new Date(`${d.date}T12:00:00`).getDay()]}</span>
      <span className="small muted">{d.amount === null ? '--' : Number(d.amount.toFixed(digits))}</span>
    </div>
  );
  return (
    <>
      <div className="daybars forecast-bars" role="img" aria-label={label}>{past.map((d) => bar(d, false))}{next.map((d) => bar(d, true))}</div>
      <p className="small muted">Solid bars are real days. Dashed bars are the estimate.</p>
    </>
  );
}
