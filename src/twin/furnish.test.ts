import { describe, expect, it } from 'vitest';
import { cleanLayout, toFlatPlan } from '../plans/types';
import { boxOf, furnish } from './furnish';
import { LAYOUT_TYPES, PLANS, clearOf, entrySpot, freeSpot, roomAt, roomSpot, standable, wallsOf, type FlatPlan } from './interior';
import { lookOf, runsOf } from './interiorGeom';

/** A plan like the AI reader gives: rooms a wall apart, the front door on top, a balcony, not a plain rectangle. */
const real = toFlatPlan(cleanLayout({
  width: 14, depth: 12, slots: [{ id: 'f1', label: '1' }],
  rooms: [
    { id: 'a', slot: 'f1', kind: 'living', name: 'Hall', x: 1, z: 1, w: 5, d: 5 },
    { id: 'b', slot: 'f1', kind: 'kitchen', name: 'Kitchen', x: 6.15, z: 1, w: 3, d: 3.2 },
    { id: 'c', slot: 'f1', kind: 'bathroom', name: 'Toilet', x: 6.15, z: 4.35, w: 1.8, d: 1.7 },
    { id: 'd', slot: 'f1', kind: 'bedroom', name: 'Bedroom', x: 1, z: 6.15, w: 4, d: 3.6 },
    { id: 'e', slot: 'f1', kind: 'other', name: 'Balcony', x: 5.15, z: 6.2, w: 2.5, d: 1.4 },
  ],
  entries: [{ slot: 'f1', x1: 2, z1: 1, x2: 3, z2: 1 }],
  doors: [{ slot: 'f1', x1: 6.1, z1: 2, x2: 6.1, z2: 2.9 }, { slot: 'f1', x1: 6.1, z1: 4.7, x2: 6.1, z2: 5.5 }, { slot: 'f1', x1: 2, z1: 6.1, x2: 3, z2: 6.1 }, { slot: 'f1', x1: 5.2, z1: 6.1, x2: 6, z2: 6.1 }],
  windows: [{ slot: 'f1', x1: 1, z1: 3, x2: 1, z2: 5 }, { slot: 'f1', x1: 2, z1: 9.75, x2: 4, z2: 9.75 }],
}), 'f1')!;
const ALL: [string, FlatPlan][] = [...LAYOUT_TYPES.map((t): [string, FlatPlan] => [t, PLANS[t]]), ['real', real]];

function reach(p: FlatPlan, solids: ReturnType<typeof boxOf>[]) {
  const walls = wallsOf(p), s = freeSpot(p, walls, solids, entrySpot(p)), seen = new Set<string>(), q: [number, number][] = [[Math.round(s.x * 10), Math.round(s.z * 10)]];
  while (q.length) { const [i, j] = q.pop()!, k = `${i},${j}`; if (seen.has(k) || !standable(p, walls, i / 10, j / 10, solids)) continue; seen.add(k); q.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]); }
  return (x: number, z: number) => { for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if (seen.has(`${Math.round(x * 10) + a},${Math.round(z * 10) + b}`)) return true; return false; };
}

describe('furniture (illustration)', () => {
  for (const [name, p] of ALL) {
    const list = furnish(p), solids = list.filter((q) => q.solid).map(boxOf);
    it(`${name}: stays inside its room and never overlaps`, () => {
      for (const q of list) { const r = p.rooms.find((x) => x.id === q.room)!, b = boxOf(q); expect(b.x1 >= r.x && b.z1 >= r.z && b.x2 <= r.x + r.w && b.z2 <= r.z + r.d, `${q.kind} in ${q.room}`).toBe(true); }
      for (let i = 0; i < solids.length; i++) for (let j = i + 1; j < solids.length; j++) { const a = solids[i], b = solids[j]; expect(a.x1 < b.x2 && a.x2 > b.x1 && a.z1 < b.z2 && a.z2 > b.z1).toBe(false); }
    });
    it(`${name}: every room can still be reached from the front door, and every jump spot is clear`, () => {
      const walls = wallsOf(p), ok = reach(p, solids);
      for (const r of p.rooms) { const s = freeSpot(p, walls, solids, roomSpot(p, r.id)); expect(standable(p, walls, s.x, s.z, solids), r.id).toBe(true); expect(ok(s.x, s.z), r.id).toBe(true); expect(roomAt(p, s.x, s.z)?.id).toBe(r.id); }
      expect(clearOf(solids, entrySpot(p).x, entrySpot(p).z)).toBe(true);
    });
    it(`${name}: rooms get what you expect`, () => {
      const has = (look: string, kind: string) => p.rooms.filter((r) => lookOf(r) === look).every((r) => list.some((q) => q.room === r.id && q.kind === kind));
      expect(has('bedroom', 'bed')).toBe(true); expect(has('bathroom', 'toilet')).toBe(true); expect(has('kitchen', 'counter')).toBe(true); expect(has('living', 'sofa')).toBe(true);
    });
  }
  it('is the same every time, and leaves an implausibly large plan empty', () => {
    expect(furnish(PLANS['2bhk'])).toEqual(furnish(PLANS['2bhk']));
    expect(furnish({ ...PLANS['2bhk'], width: 100, depth: 100 })).toEqual([]);
  });
});

describe('real plans inside', () => {
  it('starts inside the front door whichever wall it is on', () => {
    const s = entrySpot(real);
    expect(roomAt(real, s.x, s.z)?.name).toBe('Hall');
    expect(Math.cos(s.yaw)).toBeGreaterThan(0.5); // the door is on the top wall, so you look down the plan
    const l = entrySpot({ ...PLANS['2bhk'], entry: { x1: 10, z1: 5, x2: 10, z2: 6 } });
    expect(l.x).toBeCloseTo(9.1); expect(Math.sin(l.yaw)).toBeLessThan(-0.5);
  });
  it('joins rooms drawn a wall apart, so a doorway goes through one wall', () => {
    const walls = wallsOf(real), door = real.doors.find((d) => d.x1 === d.x2 && d.z1 < 2)!;
    expect(standable(real, walls, door.x1, (door.z1 + door.z2) / 2)).toBe(true);
    const hall = real.rooms.find((r) => r.name === 'Hall')!, kit = real.rooms.find((r) => r.name === 'Kitchen')!;
    expect(kit.x).toBeCloseTo(hall.x + hall.w);
  });
  it('does not let you walk out of the flat where the plan has no room', () => expect(standable(real, wallsOf(real), 8, 7.5)).toBe(false));
  it('knows what each stretch of wall is: front door, doors, windows, a balcony railing', () => {
    const runs = runsOf(real);
    expect(runs.filter((r) => r.kind === 'entry')).toHaveLength(1);
    expect(runs.filter((r) => r.kind === 'window')).toHaveLength(2);
    expect(runs.filter((r) => r.kind === 'door' && r.plus && r.minus).length).toBeGreaterThanOrEqual(4);
    expect(runs.some((r) => r.rail)).toBe(true);
    expect(runs.filter((r) => r.rail).every((r) => [r.plus, r.minus].some((q) => q?.name === 'Balcony'))).toBe(true);
  });
});
