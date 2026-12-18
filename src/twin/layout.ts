import { groupFlats } from '../society/types';
import type { Block, Flat } from '../society/types';

// The 3D view is built from the blocks and flats the admin entered. Nothing here is a real building model: every tower is a
// plain box with one slab per flat on its front, stacked by floor. This file only works out WHERE things go (and is tested).

export const CELL_W = 1.6;
export const CELL_H = 1.1;
export const TOWER_DEPTH = 3;
export const TOWER_GAP = 2.5;
export const SLAB_GAP = 0.12;

export interface TwinFlat { id: string; number: string; block: string; floor: number; x: number; y: number; z: number; w: number; h: number; d: number }
export interface TwinTower { name: string; x: number; width: number; height: number; depth: number; flats: TwinFlat[] }
export interface TwinLayout { towers: TwinTower[]; flats: TwinFlat[]; width: number; height: number; depth: number; emptyBlocks: string[] }

/**
 * Towers in a row, left to right by block name. Inside a tower the distinct floors (lowest first) are stacked with no gaps, so a block
 * that skips a floor number is not drawn with a hole. Flats of one floor sit side by side in natural order (A-2 before A-10).
 * Blocks with no flats are not drawn and are listed in `emptyBlocks`.
 */
export function layoutTwin(blocks: Block[], flats: Flat[]): TwinLayout {
  const groups = groupFlats(blocks, flats);
  const towers: TwinTower[] = [];
  const emptyBlocks: string[] = [];
  let cursor = 0;
  for (const g of groups) {
    if (g.floors.length === 0) { emptyBlocks.push(g.name); continue; }
    const levels = [...g.floors].sort((a, b) => a.floor - b.floor); // ground first
    const cols = Math.max(...levels.map((l) => l.flats.length));
    const width = cols * CELL_W;
    const height = levels.length * CELL_H;
    const placed: TwinFlat[] = [];
    levels.forEach((lvl, row) => {
      lvl.flats.forEach((f, col) => {
        placed.push({ id: f.id, number: f.number, block: g.name, floor: lvl.floor, x: cursor + col * CELL_W + CELL_W / 2, y: row * CELL_H + CELL_H / 2, z: TOWER_DEPTH / 2, w: CELL_W - SLAB_GAP, h: CELL_H - SLAB_GAP, d: 0.12 });
      });
    });
    towers.push({ name: g.name, x: cursor, width, height, depth: TOWER_DEPTH, flats: placed });
    cursor += width + TOWER_GAP;
  }
  const width = towers.length ? cursor - TOWER_GAP : 0;
  return { towers, flats: towers.flatMap((t) => t.flats), width, height: Math.max(0, ...towers.map((t) => t.height)), depth: TOWER_DEPTH, emptyBlocks };
}

export type DuesTone = 'paid' | 'due' | 'overdue' | 'none';
export const TONE_COLOUR: Record<DuesTone, number> = { paid: 0x4f9a73, due: 0xdcae4e, overdue: 0xc65a4a, none: 0x93a0ae };
export const NEUTRAL_COLOUR = 0xb4cadc; // pale glass
export const MINE_COLOUR = 0x1fb5a8;

const key = (s: string) => s.trim().toLowerCase();
export const sameFlat = (a: string, b: string) => key(a) === key(b);

/** The dues state of a flat from its bills: any overdue bill wins, then any unpaid one, then paid; no bills is "none". */
export function duesTone(bills: { status: 'due' | 'paid'; dueDate: string }[], today: string): DuesTone {
  if (bills.length === 0) return 'none';
  if (bills.some((b) => b.status === 'due' && b.dueDate < today)) return 'overdue';
  if (bills.some((b) => b.status === 'due')) return 'due';
  return 'paid';
}

export const TONE_LABEL: Record<DuesTone, string> = { paid: 'All paid', due: 'Something is due', overdue: 'Overdue', none: 'No bills' };

/** The card for one flat: names come from the society directory (names only, as everywhere else for residents). */
export interface FlatCard { id: string; title: string; subtitle: string; residents: string[]; mine: boolean }
export function flatCard(f: TwinFlat, dir: { name: string; flat: string; role: string }[], myFlat: string): FlatCard {
  return {
    id: f.id,
    title: `Flat ${f.number}`,
    subtitle: `${f.block} · Floor ${f.floor}`,
    residents: dir.filter((d) => d.role === 'resident' && sameFlat(d.flat, f.number)).map((d) => d.name).sort((a, b) => a.localeCompare(b)),
    mine: myFlat.trim() !== '' && sameFlat(myFlat, f.number),
  };
}

/** Facts for the Insight panel: a whole society, or one tower. `tones` (dues colours) is given only to the admin and accountant. */
export interface Insight { title: string; towers: number; flats: number; floors: number; residents: number; dues: Record<DuesTone, number> | null }
export function insightOf(layout: TwinLayout, tower: string | null, dir: { flat: string; role: string }[], tones: Map<string, DuesTone> | null): Insight {
  const ts = tower ? layout.towers.filter((t) => t.name === tower) : layout.towers;
  const flats = ts.flatMap((t) => t.flats);
  const floors = ts.length ? Math.max(...ts.map((t) => new Set(t.flats.map((f) => f.floor)).size)) : 0;
  const residents = dir.filter((d) => d.role === 'resident' && flats.some((f) => sameFlat(f.number, d.flat))).length;
  let dues: Insight['dues'] = null;
  if (tones) { dues = { paid: 0, due: 0, overdue: 0, none: 0 }; for (const f of flats) dues[tones.get(f.id) ?? 'none']++; }
  return { title: tower ?? 'Whole society', towers: ts.length, flats: flats.length, floors, residents, dues };
}
