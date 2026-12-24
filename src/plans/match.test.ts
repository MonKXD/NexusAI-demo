import { describe, expect, it } from 'vitest';
import { layoutTwin, seenFrom } from '../twin/layout';
import { BADGE_R, addSlot, clearMatches, cleanLayout, copyMatches, deleteSlot, emptyLayout, encodeLayout, matchFlats, nameSpot, pickFlat, pinBadges, planForFlat, rescale, setPin, slotFront, toFlatPlan, type FloorPlanDoc } from './types';

const room = (slot: string, id: string, kind: string, name: string, x: number, z: number, w: number, d: number) => ({ id: slot + id, slot, kind, name, x, z, w, d });
/** Two flats at the front (bottom) and one behind them, each of a different width. */
const l = cleanLayout({
  width: 20, depth: 14, slots: [{ id: 'f1', label: '1' }, { id: 'f2', label: '2' }, { id: 'f3', label: '3' }],
  rooms: [
    room('f1', 'a', 'living', 'Hall', 0, 8, 5, 6), room('f1', 'b', 'kitchen', 'Kitchen', 5, 8, 3, 3), room('f1', 'c', 'bathroom', 'Toilet', 5, 11, 3, 1.6), room('f1', 'd', 'other', 'Balcony', 5, 12.6, 3, 1.4),
    room('f2', 'a', 'living', 'Hall', 8, 8, 12, 6), room('f3', 'a', 'living', 'Hall', 1, 0, 14, 6),
  ],
  windows: [{ slot: 'f1', x1: 1, z1: 14, x2: 3, z2: 14 }, { slot: 'f1', x1: 0, z1: 9, x2: 0, z2: 10 }],
});
const floor = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }];
const show = (m: Map<string, string | null>) => [...m.values()];

describe('which real flat is which plan flat', () => {
  it('goes in order until the admin picks', () => expect(show(matchFlats(l, floor))).toEqual(['f1', 'f3', 'f2', null]));
  it('picking a taken flat swaps the two and moves nobody else', () => {
    const m = { ...l, links: pickFlat(l, floor, 'a', 'f2') };
    expect(show(matchFlats(m, floor))).toEqual(['f2', 'f3', 'f1', null]);
  });
  it('picking a free one frees the old one, and "none" leaves the others where they are', () => {
    const none = { ...l, links: pickFlat(l, floor, 'a', '') };
    expect(show(matchFlats(none, floor))).toEqual([null, 'f3', 'f2', null]);
    expect(show(matchFlats({ ...none, links: pickFlat(none, floor, 'd', 'f1') }, floor))).toEqual([null, 'f3', 'f2', 'f1']);
  });
  it('two flats can never take the same plan flat, even in a damaged record', () => {
    const m = cleanLayout({ ...l, links: { a: 'f1', b: 'f1', c: 'zz', x: 3 } });
    expect(m.links).toEqual({ a: 'f1', b: 'f1' });
    expect(show(matchFlats(m, floor))).toEqual(['f1', null, 'f3', 'f2']);
  });
  it('copies one floor to the others by position, and can be cleared', () => {
    const up = [{ id: 'a2' }, { id: 'b2' }], m = { ...l, links: pickFlat(l, floor, 'a', 'f2') };
    const c = { ...l, links: copyMatches(m, floor, [floor, up]) };
    expect(show(matchFlats(c, up))).toEqual(['f2', 'f3']);
    expect(show(matchFlats({ ...c, links: clearMatches(c, up) }, up))).toEqual(['f1', 'f3']);
    expect(show(matchFlats({ ...c, links: clearMatches(c, up) }, floor))).toEqual(['f2', 'f3', 'f1', null]);
  });
  it('is kept when saved and rescaled, and forgotten for a deleted plan flat; old plans without picks still open', () => {
    const m = { ...l, links: pickFlat(l, floor, 'a', 'f2') };
    expect(cleanLayout(encodeLayout(m)).links).toEqual(m.links);
    expect(rescale(m, 10, 5).links).toEqual(m.links);
    expect(Object.values(deleteSlot(m, 'f2').links)).not.toContain('f2');
    const { links: _, ...old } = l;
    expect(cleanLayout(old).links).toEqual({});
    expect(cleanLayout({ ...l, links: 'junk' }).links).toEqual({}); expect(cleanLayout({ ...l, links: ['f1'] }).links).toEqual({});
  });
  it('is what the walk and the 3D view use', () => {
    const doc = (links: Record<string, string>): FloorPlanDoc => ({ id: 'p', block: 'A', floorFrom: 1, floorTo: 2, version: 1, layout: { ...l, links } });
    const picked = doc(pickFlat(l, floor, 'a', 'f2'));
    expect(planForFlat([picked], 'A', 1, 'a', floor)!.width).toBe(12);
    expect(planForFlat([picked], 'A', 1, 'c', floor)!.width).toBe(8);
    const t = layoutTwin([{ id: 'A', name: 'A', floorPlanUrl: '' }], floor.map((f, i) => ({ id: f.id, block: 'A', floor: 1, number: `A-${i + 1}` })), [picked]).towers[0];
    const at = (id: string) => t.flats.find((f) => f.id === id)!;
    expect(at('a').w).toBeGreaterThan(at('c').w); expect(at('a').x).toBeGreaterThan(at('c').x);
    expect(at('b').z).toBeLessThan(0); expect(at('a').z).toBeGreaterThan(0); // the flat behind is on the back of the tower
    expect(t.fronts).toHaveLength(6); // three plan flats on two floors
    expect(t.fronts.filter((f) => f.empty)).toHaveLength(3); // the second floor has no flats of the society
  });
});

it('a tap never goes through a planned tower to the flat on the other side', () => {
  expect(seenFrom({ z: 1.5 }, -1, true)).toBe(true); expect(seenFrom({ z: -1.5 }, -1, true)).toBe(false);
  expect(seenFrom({ z: -1.5 }, 1, true)).toBe(true); expect(seenFrom({ z: 1.5 }, 1, false)).toBe(true); // standard towers as before
});

describe('the outside of a plan flat', () => {
  it('uses the plan\'s own windows on that side, and its balcony', () => expect(slotFront(l, 'f1')).toEqual({ back: false, windows: [[1, 3]], balconies: [[5, 8]], typical: false }));
  it('draws typical windows, and says so, when the plan marks none', () => { const f = slotFront(l, 'f3')!; expect(f.back).toBe(true); expect(f.typical).toBe(true); expect(f.windows).toHaveLength(1); });
});

describe('sensor badges on the drawing', () => {
  it('never cover a room name or each other, even in a crowded room, and stay on the plan', () => {
    let crowded = l;
    for (const k of ['fire', 'water', 'clarity', 'power'] as const) crowded = setPin(crowded, 'f1', k, 6.5, 11.4);
    for (const p of [l, crowded, addSlot(emptyLayout())]) {
      const b = pinBadges(p);
      expect(b).toHaveLength(p.slots.length * 4);
      for (let i = 0; i < b.length; i++) {
        for (let j = i + 1; j < b.length; j++) expect(Math.hypot(b[i].bx - b[j].bx, b[i].bz - b[j].bz)).toBeGreaterThan(BADGE_R * 2);
        for (const r of p.rooms) { const n = nameSpot(r), dx = Math.max(Math.abs(b[i].bx - r.x - r.w / 2) - n.half, 0), dz = Math.max(Math.abs(b[i].bz - n.z) - n.size / 2, 0); expect(Math.hypot(dx, dz)).toBeGreaterThan(BADGE_R - 0.02); }
        expect(b[i].bx >= 0 && b[i].bz >= 0 && b[i].bx <= p.width && b[i].bz <= p.depth).toBe(true);
      }
    }
    expect(pinBadges(crowded)[0]).toMatchObject({ x: 6.5, z: 11.4 }); // moving the badge never moves the sensor
  });
  it('puts the power meter beside the front door, on whichever wall the door is', () => {
    const top = cleanLayout({ ...l, entries: [{ slot: 'f1', x1: 1, z1: 8, x2: 2, z2: 8 }] }), pin = toFlatPlan(top, 'f1')!.pins.find((p) => p.kind === 'power')!;
    expect(pin.room).toBe('living'); expect(pin.z).toBeLessThan(1); expect(pin.x).toBeGreaterThan(2);
  });
});
