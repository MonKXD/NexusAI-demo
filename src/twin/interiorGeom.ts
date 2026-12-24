import type { FlatPlan, Room } from './interior';

// What each stretch of wall inside a flat is made of: plain wall, a doorway, the front door or a window, and which room is on each
// side of it. The drawing (interiorScene.ts) and the furniture (furnish.ts) both work from this, so they always agree.

export type RoomLook = 'living' | 'kitchen' | 'bathroom' | 'bedroom' | 'balcony' | 'other';
export function lookOf(r: Room): RoomLook {
  if (/balcon|sit.?out|terrace|verandah?|\bdeck\b/i.test(r.name)) return 'balcony';
  for (const k of ['living', 'kitchen', 'bathroom', 'bedroom'] as const) if (r.id.startsWith(k)) return k;
  return 'other';
}

export type RunKind = 'wall' | 'door' | 'entry' | 'window';
/** A straight stretch [a, b] along a line. `across` lines run in x at z = at; the others run in z at x = at. `minus` is the room on the smaller side. */
export interface Run { across: boolean; at: number; a: number; b: number; kind: RunKind; minus: Room | null; plus: Room | null; /** a balcony's outer edge: a railing, not a wall */ rail: boolean }

export const DOOR_H = 2.1;
export const HEAD_H = 2.15; // the top of windows
const near = (p: number, q: number) => Math.abs(p - q) < 1e-6;

/** How high a window starts: high up in a bathroom, over the counter in a kitchen, otherwise at waist height. */
export function sillOf(run: Pick<Run, 'minus' | 'plus'>): number {
  const k = [run.minus, run.plus].filter((r): r is Room => !!r).map(lookOf);
  return k.includes('bathroom') ? 1.45 : k.includes('kitchen') ? 1.1 : 0.8;
}

export function runsOf(p: FlatPlan): Run[] {
  const out: Run[] = [];
  for (const across of [true, false]) {
    const lo = (r: Room) => (across ? r.x : r.z), hi = (r: Room) => (across ? r.x + r.w : r.z + r.d);
    const start = (r: Room) => (across ? r.z : r.x), end = (r: Room) => (across ? r.z + r.d : r.x + r.w);
    const lines: number[] = [];
    for (const r of p.rooms) for (const v of [start(r), end(r)]) if (!lines.some((q) => near(q, v))) lines.push(v);
    for (const at of lines) {
      const plusRooms = p.rooms.filter((r) => near(start(r), at)), minusRooms = p.rooms.filter((r) => near(end(r), at));
      const gaps = (list: FlatPlan['doors']) => list.filter((g) => (across ? near(g.z1, at) && near(g.z2, at) : near(g.x1, at) && near(g.x2, at))).map((g) => (across ? [Math.min(g.x1, g.x2), Math.max(g.x1, g.x2)] : [Math.min(g.z1, g.z2), Math.max(g.z1, g.z2)]));
      const entry = gaps([p.entry]), doors = gaps(p.doors), windows = gaps(p.windows);
      const cuts = [...new Set([...plusRooms, ...minusRooms].flatMap((r) => [lo(r), hi(r)]).concat(...entry, ...doors, ...windows))].sort((q, r) => q - r);
      const line: Run[] = [];
      for (let i = 0; i + 1 < cuts.length; i++) {
        const a = cuts[i], b = cuts[i + 1], mid = (a + b) / 2;
        if (b - a < 1e-6) continue;
        const has = (list: number[][]) => list.some(([q, r]) => mid > q && mid < r);
        const plus = plusRooms.find((r) => mid > lo(r) && mid < hi(r)) ?? null, minus = minusRooms.find((r) => mid > lo(r) && mid < hi(r)) ?? null;
        if (!plus && !minus) continue;
        const kind: RunKind = has(entry) ? 'entry' : has(doors) ? 'door' : has(windows) ? 'window' : 'wall';
        const only = plus && minus ? null : plus ?? minus;
        const rail = !!only && lookOf(only) === 'balcony' && kind !== 'entry';
        const last = line[line.length - 1];
        if (last && near(last.b, a) && last.kind === kind && last.plus === plus && last.minus === minus) last.b = b;
        else line.push({ across, at, a, b, kind, minus, plus, rail });
      }
      out.push(...line);
    }
  }
  return out;
}
