import { WALL_T, clearOf, entrySpot, freeSpot, roomSpot, standable, wallsOf, type FlatPlan, type Solid } from './interior';
import { lookOf, runsOf, sillOf, type Run } from './interiorGeom';

// Typical furniture for the walk inside a flat. It is an illustration: the plan does not say what is in a home, and the screen says so.
// Every piece stays inside its room, clear of doors, windows it would cover and the places a person jumps to, and is left out if it
// would cut any room off from the front door.

export type PieceKind = 'sofa' | 'coffee' | 'rug' | 'tv' | 'dining' | 'shelf' | 'plant' | 'bed' | 'wardrobe' | 'bedside' | 'desk' | 'counter' | 'fridge' | 'toilet' | 'basin' | 'shower' | 'chair' | 'cabinet';
/** `x`, `z` is the middle; `w` runs along its back and `d` away from it; `turn` is quarter turns, 0 = back towards the top of the plan. */
export interface Piece { kind: PieceKind; room: string; x: number; z: number; w: number; d: number; h: number; turn: 0 | 1 | 2 | 3; solid: boolean; /** kitchen cupboards above the counter: only where no window is */ upper?: boolean }

export const boxOf = (p: Pick<Piece, 'x' | 'z' | 'w' | 'd' | 'turn'>): Solid => { const [w, d] = p.turn % 2 ? [p.d, p.w] : [p.w, p.d]; return { x1: p.x - w / 2, z1: p.z - d / 2, x2: p.x + w / 2, z2: p.z + d / 2 }; };
const hit = (a: Solid, b: Solid, gap = 0) => a.x1 < b.x2 + gap && a.x2 > b.x1 - gap && a.z1 < b.z2 + gap && a.z2 > b.z1 - gap;
const inside = (a: Solid, b: Solid) => a.x1 >= b.x1 - 1e-6 && a.x2 <= b.x2 + 1e-6 && a.z1 >= b.z1 - 1e-6 && a.z2 <= b.z2 + 1e-6;

const EDGE = WALL_T / 2 + 0.03;
const DOOR_CLEAR = 0.9;
const SPOT_CLEAR = 0.6;
const ENTRY_CLEAR = 1.15; // the way in stays open
const MAX_AREA = 600; // m²: beyond this the plan is not one home, so nothing is placed

/** Is every room that could be reached on foot without furniture still reachable with it? */
function reachTester(p: FlatPlan) {
  const walls = wallsOf(p), step = Math.max(0.15, Math.sqrt(p.width * p.depth) / 90), nx = Math.ceil(p.width / step) + 1, nz = Math.ceil(p.depth / step) + 1;
  const base = new Uint8Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) if (standable(p, walls, i * step, j * step)) base[j * nx + i] = 1;
  const flood = (solids: Solid[]) => {
    const seen = new Uint8Array(nx * nz), q: number[] = [];
    const open = (i: number, j: number) => i >= 0 && j >= 0 && i < nx && j < nz && !!base[j * nx + i] && !seen[j * nx + i] && clearOf(solids, i * step, j * step);
    const push = (i: number, j: number) => { if (open(i, j)) { seen[j * nx + i] = 1; q.push(i, j); } };
    const s = freeSpot(p, walls, solids, entrySpot(p)), si = Math.round(s.x / step), sj = Math.round(s.z / step);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) push(si + a, sj + b);
    while (q.length) { const j = q.pop()!, i = q.pop()!; push(i + 1, j); push(i - 1, j); push(i, j + 1); push(i, j - 1); }
    return (x: number, z: number) => { const i = Math.round(x / step), j = Math.round(z / step); for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if (i + a >= 0 && j + b >= 0 && i + a < nx && j + b < nz && seen[(j + b) * nx + i + a]) return true; return false; };
  };
  const spots = [...p.rooms.map((r) => freeSpot(p, walls, [], roomSpot(p, r.id))), ...p.doors.map((g) => ({ x: (g.x1 + g.x2) / 2, z: (g.z1 + g.z2) / 2 }))];
  const before = flood([]), must = spots.filter((s) => before(s.x, s.z));
  return (solids: Solid[]) => { const now = flood(solids); return must.every((s) => now(s.x, s.z)); };
}

interface Want { kind: PieceKind; w: number; d: number; h: number; solid?: boolean; prefer?: 'middle' | 'corner'; turn?: number; near?: { x: number; z: number }; upper?: boolean }

export function furnish(p: FlatPlan): Piece[] {
  if (p.width * p.depth > MAX_AREA) return [];
  const out: Piece[] = [], runs = runsOf(p), reaches = reachTester(p), walls = wallsOf(p);
  const solids = () => out.filter((q) => q.solid).map(boxOf);
  const spots = [entrySpot(p), ...p.rooms.map((r) => freeSpot(p, walls, [], roomSpot(p, r.id)))];

  for (const room of p.rooms) {
    const inner: Solid = { x1: room.x + EDGE, z1: room.z + EDGE, x2: room.x + room.w - EDGE, z2: room.z + room.d - EDGE };
    const mine = runs.filter((r) => r.minus === room || r.plus === room);
    const sideOf = (r: Run): number => (r.across ? (r.plus === room ? 0 : 2) : r.plus === room ? 1 : 3); // the turn of a piece with its back to this wall
    const doorZones: Solid[] = mine.filter((r) => r.kind === 'door' || r.kind === 'entry').map((r) => {
      const [n1, n2] = r.plus === room ? [r.at, r.at + DOOR_CLEAR] : [r.at - DOOR_CLEAR, r.at];
      return r.across ? { x1: r.a, x2: r.b, z1: n1, z2: n2 } : { x1: n1, x2: n2, z1: r.a, z2: r.b };
    });
    const placed = () => out.filter((q) => q.room === room.id);

    const fits = (q: Piece): boolean => {
      const b = boxOf(q);
      if (!inside(b, inner)) return false;
      if (!q.solid) return true;
      if (doorZones.some((z) => hit(b, z))) return false;
      if (spots.some((s, i) => !clearOf([b], s.x, s.z, i === 0 ? (q.kind === 'dining' ? ENTRY_CLEAR : 0.75) : SPOT_CLEAR))) return false;
      return placed().every((o) => !o.solid || !hit(b, boxOf(o), 0.04)) && reaches([...solids(), b]);
    };
    const windowBehind = (q: Piece) => { const b = boxOf(q); return mine.some((r) => r.kind === 'window' && sideOf(r) === q.turn && (r.across ? b.x1 < r.b && b.x2 > r.a : b.z1 < r.b && b.z2 > r.a) && q.h > sillOf(r)); };
    const railBehind = (q: Piece) => q.h > 1 && mine.some((r) => r.rail && sideOf(r) === q.turn);

    /** Back to a wall, at the best free place along it. */
    const against = (w: Want): Piece | null => {
      const cands: { q: Piece; score: number }[] = [];
      for (const turn of [0, 1, 2, 3] as const) {
        const along = turn % 2 === 0, len = along ? inner.x2 - inner.x1 : inner.z2 - inner.z1, from = along ? inner.x1 : inner.z1;
        if (len < w.w) continue;
        for (let k = 0, n = Math.max(1, Math.ceil((len - w.w) / 0.15)); k <= n; k++) {
          const c = from + w.w / 2 + ((len - w.w) * k) / n, off = w.d / 2;
          const q: Piece = { kind: w.kind, room: room.id, w: w.w, d: w.d, h: w.h, turn, solid: w.solid !== false, upper: w.upper, x: along ? c : turn === 1 ? inner.x1 + off : inner.x2 - off, z: along ? (turn === 0 ? inner.z1 + off : inner.z2 - off) : c };
          const fromMiddle = Math.abs(c - (from + len / 2)) / Math.max(0.1, len / 2);
          let score = w.prefer === 'corner' ? 1 - fromMiddle : fromMiddle;
          if (w.turn !== undefined && turn !== w.turn) score += 3;
          if (w.near) score += Math.hypot(q.x - w.near.x, q.z - w.near.z) * 1.2;
          if (w.w > 1.2) score -= len * 0.12; // big pieces like long walls
          cands.push({ q, score });
        }
      }
      cands.sort((a, b) => a.score - b.score);
      return cands.find(({ q }) => !windowBehind(q) && !railBehind(q) && fits(q))?.q ?? null;
    };
    const put = (...wants: Want[]): Piece | null => { for (const w of wants) { const q = against(w); if (q) { out.push(q); return q; } } return null; };
    /** Something at a set place in front of another piece. */
    const inFront = (o: Piece, w: Want, gap: number): Piece | null => {
      const d = o.d / 2 + gap + w.d / 2, [dx, dz] = [[0, 1], [1, 0], [0, -1], [-1, 0]][o.turn];
      const q: Piece = { kind: w.kind, room: room.id, w: w.w, d: w.d, h: w.h, turn: o.turn, solid: w.solid !== false, x: o.x + dx * d, z: o.z + dz * d };
      if (!fits(q)) return null;
      out.push(q); return q;
    };
    /** Something in the open, as far from the other pieces as it can be. */
    const open = (w: Want): Piece | null => {
      let best: Piece | null = null, bs = -Infinity;
      for (const turn of [0, 1] as const) for (let x = inner.x1 + 0.6; x <= inner.x2 - 0.6; x += 0.3) for (let z = inner.z1 + 0.6; z <= inner.z2 - 0.6; z += 0.3) {
        const q: Piece = { kind: w.kind, room: room.id, w: w.w, d: w.d, h: w.h, turn, solid: true, x, z };
        const s = Math.min(3, ...placed().map((o) => Math.hypot(o.x - x, o.z - z)));
        if (s > bs + 0.01 && fits(q)) { best = q; bs = s; }
      }
      if (best) out.push(best);
      return best;
    };

    const area = room.w * room.d;
    switch (lookOf(room)) {
      case 'living': {
        const sofa = put({ kind: 'sofa', w: 2.2, d: 0.92, h: 0.8 }, { kind: 'sofa', w: 1.6, d: 0.85, h: 0.8 });
        if (sofa) {
          const opposite = ((sofa.turn + 2) % 4) as Piece['turn'];
          put({ kind: 'tv', w: 1.7, d: 0.4, h: 1.5, turn: opposite, near: { x: sofa.x, z: sofa.z } }, { kind: 'tv', w: 1.2, d: 0.38, h: 1.4, turn: opposite, near: { x: sofa.x, z: sofa.z } });
          if (inFront(sofa, { kind: 'coffee', w: 1, d: 0.55, h: 0.4 }, 0.42) ?? inFront(sofa, { kind: 'coffee', w: 0.7, d: 0.45, h: 0.4 }, 0.36)) inFront(sofa, { kind: 'rug', w: 2.3, d: 1.5, h: 0.02, solid: false }, -0.25);
        }
        if (area > 14) open({ kind: 'dining', w: 1.4, d: 1.75, h: 0.76 });
        put({ kind: 'plant', w: 0.45, d: 0.45, h: 1.3, prefer: 'corner' });
        if (area > 12) put({ kind: 'shelf', w: 0.9, d: 0.32, h: 1.9, prefer: 'corner' });
        break;
      }
      case 'bedroom': {
        const bed = put({ kind: 'bed', w: 1.65, d: 2.05, h: 1 }, { kind: 'bed', w: 1.35, d: 2, h: 1 }, { kind: 'bed', w: 1, d: 1.95, h: 1 });
        if (bed) for (let i = 0; i < 2; i++) put({ kind: 'bedside', w: 0.42, d: 0.4, h: 0.5, turn: bed.turn, near: { x: bed.x, z: bed.z } });
        put({ kind: 'wardrobe', w: 1.8, d: 0.6, h: 2.2, prefer: 'corner' }, { kind: 'wardrobe', w: 1.2, d: 0.58, h: 2.2, prefer: 'corner' }, { kind: 'wardrobe', w: 0.9, d: 0.55, h: 2.2, prefer: 'corner' });
        if (area > 11) put({ kind: 'desk', w: 1.1, d: 0.55, h: 0.75, prefer: 'corner' });
        break;
      }
      case 'kitchen': {
        const run = put(...[3.2, 2.6, 2, 1.5].flatMap((w): Want[] => [{ kind: 'counter', w, d: 0.6, h: 0.9 }]));
        if (run) {
          run.upper = !mine.some((r) => r.kind === 'window' && sideOf(r) === run.turn && (r.across ? boxOf(run).x1 < r.b && boxOf(run).x2 > r.a : boxOf(run).z1 < r.b && boxOf(run).z2 > r.a));
          put({ kind: 'fridge', w: 0.68, d: 0.66, h: 1.75, prefer: 'corner', near: { x: run.x, z: run.z } });
        }
        if (area > 9) put({ kind: 'cabinet', w: 0.9, d: 0.4, h: 0.9, prefer: 'corner' });
        break;
      }
      case 'bathroom':
        put({ kind: 'shower', w: 0.9, d: 0.9, h: 2, prefer: 'corner' }, { kind: 'shower', w: 0.75, d: 0.75, h: 2, prefer: 'corner' });
        put({ kind: 'toilet', w: 0.4, d: 0.66, h: 0.8 });
        put({ kind: 'basin', w: 0.6, d: 0.46, h: 0.86 }, { kind: 'basin', w: 0.45, d: 0.36, h: 0.86 });
        break;
      case 'balcony':
        put({ kind: 'plant', w: 0.4, d: 0.4, h: 0.95, prefer: 'corner' });
        put({ kind: 'chair', w: 0.6, d: 0.6, h: 0.8 });
        put({ kind: 'plant', w: 0.4, d: 0.4, h: 0.95, prefer: 'corner' });
        break;
      default:
        if (area > 3) put({ kind: 'cabinet', w: 0.9, d: 0.4, h: 0.9 }, { kind: 'cabinet', w: 0.6, d: 0.35, h: 0.9 });
        if (area > 7) put({ kind: 'desk', w: 1.1, d: 0.55, h: 0.75 });
    }
  }
  return out;
}
