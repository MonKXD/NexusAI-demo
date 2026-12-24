import { getFirebase } from '../firebase/config';
import { cleanLayout, type FloorLayout, type PlanGap } from './types';

/** The owner's plan reader address (public). It is the same Cloudflare Worker as phone alerts (docs/PLANS.md). */
export const planWorkerUrl = (): string => String(import.meta.env.VITE_PLAN_WORKER_URL || import.meta.env.VITE_PUSH_WORKER_URL || '').trim().replace(/\/+$/, '');
export const planReaderConfigured = (): boolean => /^https:\/\//.test(planWorkerUrl());

export const DEFAULT_WIDTH_M = 30; // the width of the whole picture when nothing is written on it; the admin sets the scale in the review

const n = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const frac = (v: unknown) => { const x = n(v); return x === null ? null : Math.min(1, Math.max(0, x)); };

/**
 * The reader answers in fractions of the picture. This turns them into metres on the floor (one scale for both directions) and
 * runs everything through cleanLayout, which drops whatever is unusable. `aspect` is picture height / width.
 */
export function layoutFromAi(answer: unknown, aspect: number): FloorLayout {
  const a = (answer && typeof answer === 'object' ? answer : {}) as { widthMetres?: unknown; flats?: unknown };
  const given = n(a.widthMetres);
  const W = given !== null && given >= 4 && given <= 150 ? given : DEFAULT_WIDTH_M;
  const asp = aspect > 0.1 && aspect < 10 ? aspect : 1;
  const m = (x: unknown) => { const f = frac(x); return f === null ? null : f * W; };
  const mz = (y: unknown) => { const f = frac(y); return f === null ? null : f * W * asp; };
  const slots: { id: string; label: string }[] = [], rooms: unknown[] = [], doors: PlanGap[] = [], windows: PlanGap[] = [], entries: PlanGap[] = [];
  const gap = (g: unknown, slot: string): PlanGap | null => {
    if (!g || typeof g !== 'object') return null;
    const o = g as Record<string, unknown>, x1 = m(o.x1), x2 = m(o.x2), z1 = mz(o.y1), z2 = mz(o.y2);
    return x1 === null || x2 === null || z1 === null || z2 === null ? null : { slot, x1, z1, x2, z2 };
  };
  (Array.isArray(a.flats) ? a.flats : []).slice(0, 24).forEach((f, i) => {
    if (!f || typeof f !== 'object') return;
    const o = f as Record<string, unknown>, slot = `f${i + 1}`;
    slots.push({ id: slot, label: typeof o.label === 'string' && o.label.trim() ? o.label.trim().slice(0, 20) : String(i + 1) });
    for (const r of Array.isArray(o.rooms) ? o.rooms.slice(0, 40) : []) {
      if (!r || typeof r !== 'object') continue;
      const q = r as Record<string, unknown>, x = m(q.x), z = mz(q.y), fw = frac(q.w), fh = frac(q.h);
      if (x === null || z === null || fw === null || fh === null) continue;
      rooms.push({ id: `r${rooms.length + 1}`, slot, name: q.name, kind: q.kind, x, z, w: fw * W, d: fh * W * asp });
    }
    const e = gap(o.entry, slot); if (e) entries.push(e);
    for (const g of Array.isArray(o.doors) ? o.doors.slice(0, 30) : []) { const x = gap(g, slot); if (x) doors.push(x); }
    for (const g of Array.isArray(o.windows) ? o.windows.slice(0, 30) : []) { const x = gap(g, slot); if (x) windows.push(x); }
  });
  return cleanLayout({ width: W, depth: W * asp, slots, rooms, doors, windows, entries, pins: [] });
}

export type ReadFail = 'notSetUp' | 'offline' | 'busy' | 'failed' | 'empty';
export const READ_FAIL_TEXT: Record<ReadFail, string> = {
  notSetUp: 'Plan reading is not set up yet. Draw the rooms by hand, or see docs/PLANS.md to set it up.',
  offline: 'You need to be online to read a plan. You can draw the rooms by hand.',
  busy: 'The plan reader is busy. Try again in a minute, or draw the rooms by hand.',
  failed: 'The plan could not be read. Try a clearer picture, or draw the rooms by hand.',
  empty: 'No rooms were found in that picture. Try a clearer picture, or draw the rooms by hand.',
};
export class ReadError extends Error { constructor(public code: ReadFail) { super(READ_FAIL_TEXT[code]); } }

/** Sends the picture (base64 JPEG, no prefix) to the owner's reader. Only an admin's own sign-in is accepted by it. Never throws anything but ReadError. */
export async function readPlan(societyId: string, imageBase64: string, aspect: number, fetcher: typeof fetch = fetch): Promise<FloorLayout> {
  if (!planReaderConfigured()) throw new ReadError('notSetUp');
  let r: Response;
  try {
    const token = await getFirebase().auth.currentUser?.getIdToken();
    if (!token) throw new ReadError('failed');
    r = await fetcher(`${planWorkerUrl()}/plan`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ societyId, image: imageBase64, mime: 'image/jpeg' }) });
  } catch (e) {
    if (e instanceof ReadError) throw e;
    throw new ReadError('offline');
  }
  if (r.status === 503) throw new ReadError('notSetUp');
  if (r.status === 429) throw new ReadError('busy');
  if (!r.ok) throw new ReadError('failed');
  let body: { plan?: unknown };
  try { body = await r.json(); } catch { throw new ReadError('failed'); }
  const layout = layoutFromAi(body.plan, aspect);
  if (layout.rooms.length === 0) throw new ReadError('empty');
  return layout;
}
