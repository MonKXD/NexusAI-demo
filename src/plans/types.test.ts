import { describe, expect, it } from 'vitest';
import { checkLayout, checkScope, cleanLayout, guessKind, mergeRooms, moveCorner, planForFlat, rescale, slotOrder, toFlatPlan, type FloorLayout, type FloorPlanDoc } from './types';
import { roomAt, standable, wallsOf } from '../twin/interior';

const raw = {
  width: 20, depth: 10,
  slots: [{ id: 'f1', label: '01' }, { id: 'f2', label: '02' }],
  rooms: [
    { id: 'a', slot: 'f2', kind: 'living', name: 'Hall', x: 10, z: 0, w: 6, d: 5 },
    { id: 'b', slot: 'f2', kind: 'kitchen', name: 'Kitchen', x: 16, z: 0, w: 4, d: 5 },
    { id: 'c', slot: 'f1', kind: 'living', name: 'Hall', x: 0, z: 0, w: 6, d: 5 },
    { id: 'd', slot: 'f1', kind: 'kitchen', name: 'Kitchen', x: 6.02, z: 0, w: 3.98, d: 5 },
    { id: 'e', slot: 'f1', kind: 'bathroom', name: 'Bath', x: 0, z: 5, w: 3, d: 3 },
    { id: 'f', slot: 'f1', kind: 'bedroom', name: 'Bed', x: 3, z: 5, w: 7, d: 3 },
  ],
  entries: [{ slot: 'f1', x1: 0.1, z1: 1.5, x2: -0.1, z2: 3 }],
  doors: [{ slot: 'f1', x1: 6.01, z1: 2, x2: 5.99, z2: 3 }, { slot: 'f1', x1: 50, z1: 50, x2: 51, z2: 50 }],
  windows: [{ slot: 'f1', x1: 1, z1: 0.02, x2: 3, z2: -0.02 }],
  pins: [{ slot: 'f1', kind: 'fire', x: 8, z: 2 }, { slot: 'zz', kind: 'fire', x: 1, z: 1 }],
};

describe('cleanLayout', () => {
  const l = cleanLayout(raw);
  it('snaps shared walls so they meet exactly, and snaps gaps onto room edges', () => {
    expect(l.rooms.find((r) => r.id === 'd')!.x).toBe(6);
    expect(l.doors).toHaveLength(1); // the one far from any wall is dropped
    expect(l.doors[0]).toMatchObject({ x1: 6, x2: 6, z1: 2, z2: 3 });
    expect(l.windows[0]).toMatchObject({ z1: 0, z2: 0 });
    expect(l.entries[0]).toMatchObject({ x1: 0, x2: 0, z1: 1.5, z2: 3 });
  });
  it('drops pins of unknown flats and keeps slot order independent of room order', () => {
    expect(l.pins).toHaveLength(1);
    expect(slotOrder(l).map((s) => s.id)).toEqual(['f1', 'f2']);
  });
  it('never throws on junk, and limits sizes', () => {
    for (const j of [null, 5, 'x', '{bad', [], { rooms: 'no' }, { rooms: [null, 1, { x: 'a' }, { slot: 's', x: 1, z: 1, w: 0.1, d: 9 }] }]) expect(cleanLayout(j).rooms).toEqual([]);
    const big = cleanLayout({ rooms: Array.from({ length: 500 }, (_, i) => ({ slot: `s${i % 30}`, x: i % 50, z: 0, w: 2, d: 2 })) });
    expect(big.rooms.length).toBeLessThanOrEqual(120);
    expect(big.slots.length).toBeLessThanOrEqual(24);
    expect(cleanLayout({ rooms: [{ slot: 'a', x: 1e9, z: 0, w: 1e9, d: 5 }] }).width).toBeLessThanOrEqual(200);
  });
  it('keeps a round trip stable', () => { expect(cleanLayout(JSON.stringify(l))).toEqual(l); });
  it('strips control characters and long names', () => {
    const r = cleanLayout({ rooms: [{ slot: 'a', name: `Bed\u0000room${'x'.repeat(80)}`, x: 0, z: 0, w: 3, d: 3 }] }).rooms[0];
    expect(r.name.length).toBeLessThanOrEqual(40);
    expect(r.name).not.toMatch(/\u0000/);
  });
});

describe('guessKind', () => {
  it('reads common plan labels', () => {
    expect([guessKind('Master Bedroom'), guessKind('Toilet'), guessKind('Kitchen'), guessKind('Drawing Room'), guessKind('Balcony')]).toEqual(['bedroom', 'bathroom', 'kitchen', 'living', 'other']);
  });
});

describe('review checks', () => {
  it('blocks an empty plan and warns about a missing kitchen, bath, door or overlap', () => {
    expect(checkLayout(cleanLayout({}))[0].level).toBe('error');
    const w = checkLayout(cleanLayout(raw)).map((i) => i.text);
    expect(w.some((t) => t.includes('no kitchen'))).toBe(false);
    expect(w.some((t) => t.includes('no bathroom'))).toBe(true); // flat 02
    const over = checkLayout(cleanLayout({ ...raw, rooms: [...raw.rooms, { id: 'z', slot: 'f1', kind: 'other', name: 'Study', x: 1, z: 1, w: 3, d: 3 }] }));
    expect(over.some((i) => i.text === '{a} and {b} overlap.')).toBe(true);
    expect(over.every((i) => i.level === 'warn')).toBe(true);
  });
});

describe('editing', () => {
  const l = cleanLayout(raw);
  it('rescales everything from one measured wall', () => {
    const k = rescale(l, 10, 20);
    expect(k.width).toBe(40);
    expect(k.rooms.find((r) => r.id === 'a')).toMatchObject({ x: 20, w: 12 });
    expect(rescale(l, 0, 5)).toBe(l);
    expect(rescale(l, 1, 1000)).toBe(l);
  });
  it('merges two rooms of one flat, never across flats', () => {
    const m = mergeRooms(l, 'c', 'd');
    expect(m.rooms.find((r) => r.id === 'c')).toMatchObject({ x: 0, w: 10, d: 5 });
    expect(m.rooms.some((r) => r.id === 'd')).toBe(false);
    expect(mergeRooms(l, 'c', 'a')).toBe(l);
  });
  it('moves a corner and refuses a room that would be too small', () => {
    const m = moveCorner(l, 'c', 'se', 7, 6);
    expect(m.rooms.find((r) => r.id === 'c')).toMatchObject({ x: 0, z: 0, w: 7, d: 6 });
    expect(moveCorner(l, 'c', 'se', 0.2, 6)).toBe(l);
  });
});

describe('toFlatPlan', () => {
  const l = cleanLayout(raw);
  const p = toFlatPlan(l, 'f1')!;
  it('puts the flat at 0,0 with the real size and room ids the walk-through knows', () => {
    expect(p.real).toBe(true);
    expect([p.width, p.depth]).toEqual([10, 8]);
    expect(p.rooms.map((r) => r.id).sort()).toEqual(['bathroom', 'bedroom1', 'kitchen', 'living']);
    expect(p.type).toBe('1bhk');
  });
  it('has walls, an entry and a standable doorway', () => {
    const walls = wallsOf(p);
    expect(walls.length).toBeGreaterThan(6);
    expect(p.doors[0]).toBe(p.entry);
    expect(roomAt(p, 2, 2)?.id).toBe('living');
    expect(standable(p, walls, 2, 2)).toBe(true);
  });
  it('always has the four pins, in rooms that exist, using a given spot', () => {
    expect(p.pins.map((x) => x.kind)).toEqual(['fire', 'water', 'clarity', 'power']);
    for (const pin of p.pins) expect(p.rooms.some((r) => r.id === pin.room)).toBe(true);
    expect(p.pins[0]).toMatchObject({ x: 8, z: 2, room: 'kitchen' });
  });
  it('copes with a flat that has no kitchen, bath or marked door', () => {
    const q = toFlatPlan(l, 'f2')!;
    expect(q.pins.every((x) => q.rooms.some((r) => r.id === x.room))).toBe(true);
    expect(q.entry.x1).toBe(0);
    expect(wallsOf(q).length).toBeGreaterThan(0);
  });
  it('returns null for an unknown slot', () => { expect(toFlatPlan(l, 'nope')).toBeNull(); });
});

describe('which plan covers which flat', () => {
  const layout: FloorLayout = cleanLayout(raw);
  const doc = (id: string, block: string, a: number, b: number): FloorPlanDoc => ({ id, block, floorFrom: a, floorTo: b, layout, version: 1 });
  it('rejects bad or overlapping scopes', () => {
    const others = [doc('p1', 'A', 1, 5)];
    expect(checkScope('A', 6, 9, others, null)).toBeNull();
    expect(checkScope('A', 5, 9, others, null)).toMatch(/already covers/);
    expect(checkScope('A', 5, 9, others, 'p1')).toBeNull();
    expect(checkScope('B', 1, 5, others, null)).toBeNull();
    expect(checkScope('', 1, 5, [], null)).toMatch(/block/);
    expect(checkScope('A', 3, 1, [], null)).toMatch(/last floor/);
    expect(checkScope('A', 1.5, 3, [], null)).toMatch(/whole/);
  });
  it('matches the k-th flat of a floor to the k-th slot, and leaves extra flats alone', () => {
    const plans = [doc('p1', 'A', 1, 3)];
    const floor = [{ id: 'x1' }, { id: 'x2' }, { id: 'x3' }];
    expect(planForFlat(plans, 'A', 2, 'x1', floor)!.width).toBe(10);
    expect(planForFlat(plans, 'A', 2, 'x2', floor)!.width).toBe(10);
    expect(planForFlat(plans, 'A', 2, 'x3', floor)).toBeNull();
    expect(planForFlat(plans, 'A', 4, 'x1', floor)).toBeNull();
    expect(planForFlat(plans, 'B', 2, 'x1', floor)).toBeNull();
  });
});

import { addGap, addRoom, addSlot, deleteRoom, deleteSlot, gapOnSide, moveRoom, pinSpots, removeGap, renameSlot, setPin, updateRoom } from './types';

describe('more editing', () => {
  const l = cleanLayout(raw);
  it('adds a room to a flat, and a whole flat with a room', () => {
    const a = addRoom(l, 'f1', 'Study', 'other');
    expect(a.rooms).toHaveLength(l.rooms.length + 1);
    expect(addRoom(l, 'nope')).toBe(l);
    const s = addSlot(l);
    expect(s.slots).toHaveLength(3);
    expect(s.rooms.some((r) => r.slot === 'f3')).toBe(true);
  });
  it('deletes a room, or a flat with everything of it', () => {
    expect(deleteRoom(l, 'a').rooms.some((r) => r.id === 'a')).toBe(false);
    const d = deleteSlot(l, 'f1');
    expect(d.slots.map((s) => s.id)).toEqual(['f2']);
    expect([...d.doors, ...d.windows, ...d.entries, ...d.pins].every((x) => x.slot !== 'f1')).toBe(true);
  });
  it('renames a flat, limited to 20 letters, never empty', () => {
    expect(renameSlot(l, 'f1', 'A-101').slots[0].label).toBe('A-101');
    expect(renameSlot(l, 'f1', 'x'.repeat(50)).slots[0].label.length).toBe(20);
    expect(renameSlot(l, 'f1', '  ').slots[0].label).toBe('f1');
  });
  it('edits a room by numbers, kept inside the plan and never too small', () => {
    expect(updateRoom(l, 'c', { name: 'Big', w: 8 }).rooms.find((r) => r.id === 'c')).toMatchObject({ name: 'Big', w: 8 });
    expect(updateRoom(l, 'c', { x: 500 }).rooms.find((r) => r.id === 'c')!.x + 6).toBeLessThanOrEqual(l.width + 1e-9);
    expect(updateRoom(l, 'c', { w: 0.1 })).toBe(l);
    expect(updateRoom(l, 'c', { w: 500 }).rooms.find((r) => r.id === 'c')!.w).toBeLessThanOrEqual(l.width);
  });
  it('drags a room but keeps it inside the picture', () => {
    const m = moveRoom(l, 'c', -5, 99);
    const r = m.rooms.find((q) => q.id === 'c')!;
    expect(r.x).toBe(0);
    expect(r.z + r.d).toBeLessThanOrEqual(l.depth + 1e-9);
  });
  it('puts a door, window or front door on a chosen side, one front door per flat', () => {
    const g = gapOnSide(l, 'c', 'e')!;
    expect(g).toMatchObject({ x1: 6, x2: 6 });
    const d = addGap(l, 'door', g);
    expect(d.doors).toHaveLength(l.doors.length + 1);
    const e = addGap(addGap(l, 'entry', gapOnSide(l, 'c', 'w')!), 'entry', gapOnSide(l, 'c', 'n')!);
    expect(e.entries.filter((x) => x.slot === 'f1')).toHaveLength(1);
    expect(e.entries.find((x) => x.slot === 'f1')).toMatchObject({ z1: 0, z2: 0 });
    expect(removeGap(d, 'door', 0).doors).toHaveLength(l.doors.length);
    expect(gapOnSide(l, 'nope', 'n')).toBeNull();
  });
  it('sets and reads sensor pins', () => {
    expect(pinSpots(l, 'f1').map((p) => p.kind)).toEqual(['fire', 'water', 'clarity', 'power']);
    const m = setPin(l, 'f1', 'water', 2, 6);
    expect(pinSpots(m, 'f1').find((p) => p.kind === 'water')).toMatchObject({ x: 2, z: 6 });
    expect(m.pins.filter((p) => p.slot === 'f1' && p.kind === 'water')).toHaveLength(1);
    expect(toFlatPlan(m, 'f1')!.pins.find((p) => p.kind === 'water')).toMatchObject({ x: 2, z: 6, room: 'bathroom' });
  });
});
