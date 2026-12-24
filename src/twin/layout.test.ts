import { describe, expect, it } from 'vitest';
import { cleanLayout } from '../plans/types';
import { CELL_H, CELL_W, PLAN_UNIT, TOWER_GAP, duesTone, flatCard, insightOf, layoutTwin, sameFlat, type DuesTone } from './layout';

const fl = (id: string, block: string, floor: number, number: string) => ({ id, block, floor, number });
const blocks = [{ id: 'a', name: 'Tower A', floorPlanUrl: null }, { id: 'b', name: 'Tower B', floorPlanUrl: null }, { id: 'c', name: 'Tower C', floorPlanUrl: null }];
const flats = [fl('1', 'Tower A', 1, 'A-101'), fl('2', 'Tower A', 1, 'A-102'), fl('3', 'Tower A', 2, 'A-201'), fl('4', 'Tower B', 0, 'B-1'), fl('5', 'Tower B', 5, 'B-501'), fl('6', 'Tower A', 1, 'A-10')];

describe('layoutTwin', () => {
  const l = layoutTwin(blocks, flats);
  it('makes one tower per block that has flats and lists empty blocks', () => {
    expect(l.towers.map((t) => t.name)).toEqual(['Tower A', 'Tower B']);
    expect(l.emptyBlocks).toEqual(['Tower C']);
    expect(l.flats).toHaveLength(6);
  });
  it('sizes a tower from its widest floor and its number of floors', () => {
    const a = l.towers[0];
    expect(a.width).toBeCloseTo(3 * CELL_W);
    expect(a.height).toBeCloseTo(2 * CELL_H);
  });
  it('leaves a gap between towers', () => expect(l.towers[1].x).toBeCloseTo(l.towers[0].width + TOWER_GAP));
  it('stacks floors without holes when a floor number is skipped', () => {
    const b = l.towers[1];
    const y = (n: string) => b.flats.find((f) => f.number === n)!.y;
    expect(y('B-501') - y('B-1')).toBeCloseTo(CELL_H);
  });
  it('puts the ground floor at the bottom and orders flats naturally (A-10 after A-102 is not wanted: A-10 first)', () => {
    const a = l.towers[0];
    const row = a.flats.filter((f) => f.floor === 1).sort((p, q) => p.x - q.x).map((f) => f.number);
    expect(row).toEqual(['A-10', 'A-101', 'A-102']);
    expect(a.flats.find((f) => f.number === 'A-201')!.y).toBeGreaterThan(a.flats.find((f) => f.number === 'A-101')!.y);
  });
  it('gives every flat its own box inside its tower', () => {
    for (const t of l.towers) for (const f of t.flats) { expect(f.x).toBeGreaterThan(t.x); expect(f.x).toBeLessThan(t.x + t.width); expect(f.y).toBeLessThan(t.height); }
  });
  it('is empty with no data', () => { const e = layoutTwin([], []); expect(e.towers).toEqual([]); expect(e.width).toBe(0); });
  it('still draws a flat whose block was never added as a block', () => expect(layoutTwin([], [fl('9', 'Villa', 1, 'V-1')]).towers[0].name).toBe('Villa'));
});

describe('layoutTwin with saved floor plans (Phase 40)', () => {
  const layout = cleanLayout({ width: 20, depth: 10, slots: [{ id: 'f1', label: '1' }, { id: 'f2', label: '2' }],
    rooms: [{ slot: 'f1', kind: 'living', name: 'Hall', x: 0, z: 0, w: 5, d: 8 }, { slot: 'f2', kind: 'living', name: 'Hall', x: 10, z: 0, w: 10, d: 8 }] });
  const plan = { id: 'p', block: 'Tower A', floorFrom: 1, floorTo: 4, layout, version: 1 };
  const l = layoutTwin(blocks, flats, [plan]);
  const a = l.towers[0];
  it('uses the plan\'s floor count, even for floors with no flats', () => expect(a.height).toBeCloseTo(4 * CELL_H));
  it('places and sizes flats from the plan, left to right', () => {
    const row = a.flats.filter((f) => f.floor === 1).sort((p, q) => p.x - q.x);
    expect(row[0].number).toBe('A-10');
    expect(row[0].w).toBeCloseTo(5 * PLAN_UNIT - 0.12);
    expect(row[0].x).toBeCloseTo(2.5 * PLAN_UNIT);
    expect(row[1].w).toBeCloseTo(10 * PLAN_UNIT - 0.12);
    expect(row[1].x).toBeCloseTo(15 * PLAN_UNIT);
  });
  it('puts flats beyond the plan\'s slots in standard slabs to the right, inside the tower', () => {
    const third = a.flats.find((f) => f.number === 'A-102')!;
    expect(third.w).toBeCloseTo(CELL_W - 0.12);
    expect(third.x).toBeCloseTo(20 * PLAN_UNIT + CELL_W / 2);
    expect(third.x + third.w / 2).toBeLessThanOrEqual(a.x + a.width + 1e-9);
  });
  it('leaves other blocks as they were and keeps every flat inside its tower', () => {
    expect(l.towers[1].width).toBeCloseTo(layoutTwin(blocks, flats).towers[1].width);
    expect(l.flats).toHaveLength(6);
    for (const t of l.towers) for (const f of t.flats) { expect(f.x - f.w / 2).toBeGreaterThanOrEqual(t.x - 1e-9); expect(f.y).toBeLessThan(t.height); }
  });
  it('matches the plain layout when no plan covers the block', () => expect(layoutTwin(blocks, flats, [{ ...plan, block: 'Nope' }])).toEqual(layoutTwin(blocks, flats)));
});

describe('dues tone', () => {
  it('prefers overdue, then due, then paid, and "none" with no bills', () => {
    expect(duesTone([], '2026-12-18')).toBe('none');
    expect(duesTone([{ status: 'paid', dueDate: '2026-01-01' }], '2026-12-18')).toBe('paid');
    expect(duesTone([{ status: 'paid', dueDate: '2026-01-01' }, { status: 'due', dueDate: '2026-12-30' }], '2026-12-18')).toBe('due');
    expect(duesTone([{ status: 'due', dueDate: '2026-12-30' }, { status: 'due', dueDate: '2026-12-01' }], '2026-12-18')).toBe('overdue');
  });
});

describe('flatCard', () => {
  const l = layoutTwin(blocks, flats);
  const dir = [{ name: 'Ravi', flat: 'a-101', role: 'resident' }, { name: 'Anu', flat: 'A-101', role: 'resident' }, { name: 'Gita', flat: 'A-101', role: 'guard' }, { name: 'Zed', flat: 'A-102', role: 'resident' }];
  it('lists resident names of that flat only, sorted, and not guards', () => {
    const c = flatCard(l.flats.find((f) => f.number === 'A-101')!, dir, '');
    expect(c.residents).toEqual(['Anu', 'Ravi']);
    expect(c.title).toBe('Flat A-101');
    expect(c.subtitle).toBe('Tower A · Floor 1');
  });
  it('knows my flat, ignoring case and spaces, and an empty flat is nobody\'s', () => {
    const f = l.flats.find((x) => x.number === 'A-101')!;
    expect(flatCard(f, dir, ' a-101 ').mine).toBe(true);
    expect(flatCard(f, dir, 'A-102').mine).toBe(false);
    expect(flatCard(f, dir, '').mine).toBe(false);
  });
  it('compares flat names', () => expect(sameFlat(' A-1 ', 'a-1')).toBe(true));
});

describe('insightOf', () => {
  const l = layoutTwin(blocks, flats);
  const dir = [{ flat: 'A-101', role: 'resident' }, { flat: 'a-101', role: 'resident' }, { flat: 'A-102', role: 'guard' }, { flat: 'B-1', role: 'resident' }];
  it('sums up the whole society or one tower', () => {
    const all = insightOf(l, null, dir, null);
    expect(all).toMatchObject({ title: 'Whole society', towers: 2, flats: 6, floors: 2, residents: 3, dues: null });
    expect(insightOf(l, 'Tower A', dir, null)).toMatchObject({ towers: 1, flats: 4, floors: 2, residents: 2 });
  });
  it('counts dues only when dues colours are given', () => {
    const tones = new Map<string, DuesTone>([['1', 'paid'], ['2', 'overdue'], ['3', 'due']]);
    expect(insightOf(l, 'Tower A', dir, tones).dues).toEqual({ paid: 1, due: 1, overdue: 1, none: 1 });
  });
});
