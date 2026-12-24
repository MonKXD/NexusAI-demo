import type { FlatPlan, Gap, PinKind, PinSpot, Room } from '../twin/interior';

// Phase 40: a floor plan read from a picture (by AI or drawn by hand), reviewed by the admin. Everything is in METRES on the floor.
// Each "slot" is one flat on the plan. The admin can pick which real flat takes which slot (`links`); flats nobody picked take the
// free slots in order, left to right, then top to bottom.
// Nothing here is trusted: the AI answer, a saved layout and an imported file all go through `cleanLayout`.

export type RoomKind = 'living' | 'kitchen' | 'bathroom' | 'bedroom' | 'other';
export const ROOM_KINDS: RoomKind[] = ['living', 'kitchen', 'bathroom', 'bedroom', 'other'];
export const KIND_LABEL: Record<RoomKind, string> = { living: 'Living room', kitchen: 'Kitchen', bathroom: 'Bathroom', bedroom: 'Bedroom', other: 'Other room' };

export interface PlanRoom { id: string; slot: string; kind: RoomKind; name: string; x: number; z: number; w: number; d: number }
export interface PlanGap { slot: string; x1: number; z1: number; x2: number; z2: number }
export interface PlanPin { slot: string; kind: PinKind; x: number; z: number }
export interface PlanSlot { id: string; label: string }
export interface FloorLayout { width: number; depth: number; slots: PlanSlot[]; rooms: PlanRoom[]; doors: PlanGap[]; windows: PlanGap[]; entries: PlanGap[]; pins: PlanPin[]; /** real flat id -> slot id, or '' for "not on this plan" */ links: Record<string, string> }

export const MAX_SLOTS = 24;
export const MAX_ROOMS = 120;
export const MAX_GAPS = 300;
export const MAX_NAME = 40;
export const MAX_LABEL = 20;
export const MAX_EXTENT = 200; // metres
export const MIN_SIDE = 0.8;   // metres, the smallest room side
export const SNAP = 0.05;      // metres: shared walls must meet exactly
export const MAX_LAYOUT_CHARS = 60000;
export const MAX_VERSIONS_SHOWN = 20;
export const MAX_FLOORS = 120;
export const MAX_LINKS = MAX_SLOTS * MAX_FLOORS;

const snap = (v: number) => Math.round(v / SNAP) * SNAP;
const num = (v: unknown, lo: number, hi: number): number | null => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : null);
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max) : '');
const r2 = (v: number) => Math.round(v * 100) / 100;

export const emptyLayout = (width = 24, depth = 16): FloorLayout => ({ width, depth, slots: [], rooms: [], doors: [], windows: [], entries: [], pins: [], links: {} });

/** Guess a room kind from a name written on a plan ("Master Bedroom", "Toilet", "Hall"). */
export function guessKind(name: string): RoomKind {
  const n = name.toLowerCase();
  if (/bath|toilet|wc|washroom|lavatory|powder/.test(n)) return 'bathroom';
  if (/kitchen|kitch|pantry/.test(n)) return 'kitchen';
  if (/bed|master|guest room|kids/.test(n)) return 'bedroom';
  if (/living|hall|drawing|lounge|dining|family/.test(n)) return 'living';
  return 'other';
}

const asKind = (v: unknown, name: string): RoomKind => ((ROOM_KINDS as unknown[]).includes(v) ? (v as RoomKind) : guessKind(name));

function cleanRoom(o: unknown, i: number): PlanRoom | null {
  if (!o || typeof o !== 'object') return null;
  const r = o as Record<string, unknown>;
  const x = num(r.x, 0, MAX_EXTENT), z = num(r.z, 0, MAX_EXTENT), w = num(r.w, 0, MAX_EXTENT), d = num(r.d, 0, MAX_EXTENT);
  if (x === null || z === null || w === null || d === null) return null;
  const name = text(r.name, MAX_NAME) || 'Room';
  const slot = text(r.slot, 12);
  if (!slot) return null;
  const sx = snap(x), sz = snap(z), ex = snap(Math.min(MAX_EXTENT, x + w)), ez = snap(Math.min(MAX_EXTENT, z + d));
  if (ex - sx < MIN_SIDE || ez - sz < MIN_SIDE) return null;
  return { id: text(r.id, 24) || `r${i + 1}`, slot, kind: asKind(r.kind, name), name, x: r2(sx), z: r2(sz), w: r2(ex - sx), d: r2(ez - sz) };
}

/** A gap in a wall must lie along a room edge of its own flat: snap it to the nearest edge, or drop it. */
function cleanGap(o: unknown, rooms: PlanRoom[]): PlanGap | null {
  if (!o || typeof o !== 'object') return null;
  const g = o as Record<string, unknown>;
  const slot = text(g.slot, 12);
  const x1 = num(g.x1, 0, MAX_EXTENT), z1 = num(g.z1, 0, MAX_EXTENT), x2 = num(g.x2, 0, MAX_EXTENT), z2 = num(g.z2, 0, MAX_EXTENT);
  if (!slot || x1 === null || z1 === null || x2 === null || z2 === null) return null;
  const mine = rooms.filter((r) => r.slot === slot);
  const across = Math.abs(z1 - z2) <= Math.abs(x1 - x2); // runs left-right, so it sits on a horizontal edge
  const along = across ? [Math.min(x1, x2), Math.max(x1, x2)] : [Math.min(z1, z2), Math.max(z1, z2)];
  const at = across ? (z1 + z2) / 2 : (x1 + x2) / 2;
  let best: number | null = null, bestD = 0.6;
  for (const r of mine) for (const e of across ? [r.z, r.z + r.d] : [r.x, r.x + r.w]) { const dist = Math.abs(e - at); if (dist < bestD) { bestD = dist; best = e; } }
  if (best === null) return null;
  const lo = snap(along[0]), hi = snap(along[1]);
  if (hi - lo < 0.4) return null;
  return across ? { slot, x1: r2(lo), z1: r2(best), x2: r2(hi), z2: r2(best) } : { slot, x1: r2(best), z1: r2(lo), x2: r2(best), z2: r2(hi) };
}

const cleanPin = (o: unknown): PlanPin | null => {
  if (!o || typeof o !== 'object') return null;
  const p = o as Record<string, unknown>;
  const kind = p.kind, x = num(p.x, 0, MAX_EXTENT), z = num(p.z, 0, MAX_EXTENT), slot = text(p.slot, 12);
  if (!slot || x === null || z === null || !(['fire', 'water', 'clarity', 'power'] as unknown[]).includes(kind)) return null;
  return { slot, kind: kind as PinKind, x: r2(x), z: r2(z) };
};

/** Turns anything (an AI answer, a saved string, junk) into a safe layout. Never throws. Unusable parts are dropped. */
export function cleanLayout(input: unknown): FloorLayout {
  let v = input;
  if (typeof v === 'string') { try { v = JSON.parse(v); } catch { return emptyLayout(); } }
  if (!v || typeof v !== 'object') return emptyLayout();
  const o = v as Record<string, unknown>;
  const rooms = (Array.isArray(o.rooms) ? o.rooms : []).slice(0, MAX_ROOMS).map(cleanRoom).filter((r): r is PlanRoom => !!r);
  const used = new Set(rooms.map((r) => r.slot));
  const slots: PlanSlot[] = [];
  for (const s of Array.isArray(o.slots) ? o.slots : []) {
    if (!s || typeof s !== 'object') continue;
    const id = text((s as Record<string, unknown>).id, 12);
    if (!id || !used.has(id) || slots.some((x) => x.id === id) || slots.length >= MAX_SLOTS) continue;
    slots.push({ id, label: text((s as Record<string, unknown>).label, MAX_LABEL) || id });
  }
  for (const id of used) if (!slots.some((s) => s.id === id) && slots.length < MAX_SLOTS) slots.push({ id, label: id });
  const keep = rooms.filter((r) => slots.some((s) => s.id === r.slot));
  const gaps = (k: unknown) => (Array.isArray(k) ? k : []).slice(0, MAX_GAPS).map((g) => cleanGap(g, keep)).filter((g): g is PlanGap => !!g);
  const entries: PlanGap[] = [];
  for (const g of gaps(o.entries)) if (!entries.some((e) => e.slot === g.slot)) entries.push(g); // one front door per flat
  const maxX = Math.max(0, ...keep.map((r) => r.x + r.w)), maxZ = Math.max(0, ...keep.map((r) => r.z + r.d));
  const width = Math.max(maxX, num(o.width, 1, MAX_EXTENT) ?? 0, 4), depth = Math.max(maxZ, num(o.depth, 1, MAX_EXTENT) ?? 0, 4);
  const linked = o.links && typeof o.links === 'object' && !Array.isArray(o.links) ? Object.entries(o.links as Record<string, unknown>) : [];
  const links = Object.fromEntries(linked.filter(([f, s]) => f.length > 0 && f.length <= 128 && (s === '' || slots.some((x) => x.id === s))).slice(0, MAX_LINKS)) as Record<string, string>;
  return {
    width: r2(width), depth: r2(depth), slots, rooms: keep, entries, links,
    doors: gaps(o.doors), windows: gaps(o.windows),
    pins: (Array.isArray(o.pins) ? o.pins : []).slice(0, 4 * MAX_SLOTS).map(cleanPin).filter((p): p is PlanPin => !!p && keep.some((r) => r.slot === p.slot)),
  };
}

export const encodeLayout = (l: FloorLayout) => JSON.stringify(l);

// ---- review checks --------------------------------------------------------------------------------------------------------

export type Issue = { level: 'error' | 'warn'; text: string; params?: Record<string, string> };

const overlap = (a: PlanRoom, b: PlanRoom) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.z + a.d, b.z + b.d) - Math.max(a.z, b.z));

/** What the admin should look at before saving. Errors block Save; warnings do not. */
export function checkLayout(l: FloorLayout): Issue[] {
  const out: Issue[] = [];
  if (l.slots.length === 0 || l.rooms.length === 0) { out.push({ level: 'error', text: 'Add at least one flat with a room.' }); return out; }
  for (const s of l.slots) {
    const rs = l.rooms.filter((r) => r.slot === s.id);
    if (!rs.some((r) => r.kind === 'kitchen')) out.push({ level: 'warn', text: 'Flat {flat} has no kitchen, so its fire sensor pin goes in its first room.', params: { flat: s.label } });
    if (!rs.some((r) => r.kind === 'bathroom')) out.push({ level: 'warn', text: 'Flat {flat} has no bathroom, so its water pins go in its first room.', params: { flat: s.label } });
    if (!l.entries.some((e) => e.slot === s.id)) out.push({ level: 'warn', text: 'Flat {flat} has no front door marked. One is placed on its left wall.', params: { flat: s.label } });
  }
  for (let i = 0; i < l.rooms.length; i++) for (let j = i + 1; j < l.rooms.length; j++) if (overlap(l.rooms[i], l.rooms[j]) > 0.5) out.push({ level: 'warn', text: '{a} and {b} overlap.', params: { a: l.rooms[i].name, b: l.rooms[j].name } });
  return out.slice(0, 12);
}

// ---- editing helpers (pure) -----------------------------------------------------------------------------------------------

/** Scales everything so that a wall measured as `measured` metres is really `real` metres. */
export function rescale(l: FloorLayout, measured: number, real: number): FloorLayout {
  if (!(measured > 0) || !(real > 0)) return l;
  const k = real / measured;
  if (k < 0.05 || k > 20) return l;
  const g = (a: PlanGap): PlanGap => ({ ...a, x1: a.x1 * k, z1: a.z1 * k, x2: a.x2 * k, z2: a.z2 * k });
  return cleanLayout({
    width: l.width * k, depth: l.depth * k, slots: l.slots,
    rooms: l.rooms.map((r) => ({ ...r, x: r.x * k, z: r.z * k, w: r.w * k, d: r.d * k })),
    doors: l.doors.map(g), windows: l.windows.map(g), entries: l.entries.map(g), pins: l.pins.map((p) => ({ ...p, x: p.x * k, z: p.z * k })), links: l.links,
  });
}

/** Two rooms of the same flat become one box (their bounding box) with the first room's name. */
export function mergeRooms(l: FloorLayout, aId: string, bId: string): FloorLayout {
  const a = l.rooms.find((r) => r.id === aId), b = l.rooms.find((r) => r.id === bId);
  if (!a || !b || a.id === b.id || a.slot !== b.slot) return l;
  const x = Math.min(a.x, b.x), z = Math.min(a.z, b.z), ex = Math.max(a.x + a.w, b.x + b.w), ez = Math.max(a.z + a.d, b.z + b.d);
  return cleanLayout({ ...l, rooms: l.rooms.filter((r) => r.id !== b.id).map((r) => (r.id === a.id ? { ...r, x, z, w: ex - x, d: ez - z } : r)) });
}

/** Moves one corner of a room; the opposite corner stays put. Corners: 'nw' 'ne' 'sw' 'se'. */
export function moveCorner(l: FloorLayout, id: string, corner: 'nw' | 'ne' | 'sw' | 'se', x: number, z: number): FloorLayout {
  const r = l.rooms.find((q) => q.id === id);
  if (!r) return l;
  let x1 = r.x, z1 = r.z, x2 = r.x + r.w, z2 = r.z + r.d;
  if (corner[1] === 'w') x1 = x; else x2 = x;
  if (corner[0] === 'n') z1 = z; else z2 = z;
  if (x2 - x1 < MIN_SIDE || z2 - z1 < MIN_SIDE) return l;
  return cleanLayout({ ...l, rooms: l.rooms.map((q) => (q.id === id ? { ...q, x: x1, z: z1, w: x2 - x1, d: z2 - z1 } : q)) });
}

export function nextId(l: FloorLayout, prefix = 'r'): string {
  for (let i = 1; i < 1000; i++) if (!l.rooms.some((r) => r.id === `${prefix}${i}`)) return `${prefix}${i}`;
  return `${prefix}${Date.now()}`;
}

export function nextSlot(l: FloorLayout): string {
  for (let i = 1; i <= MAX_SLOTS + 1; i++) if (!l.slots.some((s) => s.id === `f${i}`)) return `f${i}`;
  return `f${Date.now()}`;
}

// ---- which flat is which slot ----------------------------------------------------------------------------------------------

const box = (l: FloorLayout, slot: string) => {
  const rs = l.rooms.filter((r) => r.slot === slot);
  if (!rs.length) return null;
  return { x1: Math.min(...rs.map((r) => r.x)), z1: Math.min(...rs.map((r) => r.z)), x2: Math.max(...rs.map((r) => r.x + r.w)), z2: Math.max(...rs.map((r) => r.z + r.d)) };
};

/** Slots left to right, then top to bottom: the order flats of a floor (in natural order) are matched to. */
export function slotOrder(l: FloorLayout): PlanSlot[] {
  return [...l.slots].filter((s) => box(l, s.id)).sort((a, b) => { const p = box(l, a.id)!, q = box(l, b.id)!; return p.x1 - q.x1 || p.z1 - q.z1; });
}

export function slotBox(l: FloorLayout, slot: string) { return box(l, slot); }

/** Which slot each flat of one floor takes (null: not on the plan). The admin's picks come first; the other flats take the free slots in order. */
export function matchFlats(l: FloorLayout, floorFlats: { id: string }[]): Map<string, string | null> {
  const order = slotOrder(l).map((s) => s.id), used = new Set<string>(), out = new Map<string, string | null>();
  for (const f of floorFlats) {
    if (!Object.hasOwn(l.links, f.id)) continue;
    const s = l.links[f.id], ok = s !== '' && order.includes(s) && !used.has(s);
    if (ok) used.add(s);
    out.set(f.id, ok ? s : null);
  }
  const free = order.filter((s) => !used.has(s));
  for (const f of floorFlats) if (!out.has(f.id)) out.set(f.id, free.shift() ?? null);
  return out;
}

/** The admin says `flatId` is `slot` ('' for none). The whole floor is written down as it is shown, so no other flat moves; a flat that had the slot swaps with this one. */
export function pickFlat(l: FloorLayout, floorFlats: { id: string }[], flatId: string, slot: string): Record<string, string> {
  const now = matchFlats(l, floorFlats), was = now.get(flatId) ?? '';
  const next: Record<string, string> = { ...l.links };
  for (const f of floorFlats) { const s = now.get(f.id) ?? ''; next[f.id] = f.id === flatId ? slot : s !== '' && s === slot ? was : s; }
  return next;
}

/** Uses one floor's matches on other floors, by position: the 2nd flat of every floor takes what the 2nd flat of this floor takes. */
export function copyMatches(l: FloorLayout, from: { id: string }[], floors: { id: string }[][]): Record<string, string> {
  const now = matchFlats(l, from), next: Record<string, string> = { ...l.links };
  for (const fl of floors) fl.forEach((f, i) => { next[f.id] = from[i] ? now.get(from[i].id) ?? '' : ''; });
  return next;
}

/** Forgets the picks for these flats, so they are matched by order again. */
export function clearMatches(l: FloorLayout, flats: { id: string }[]): Record<string, string> {
  const drop = new Set(flats.map((f) => f.id));
  return Object.fromEntries(Object.entries(l.links).filter(([id]) => !drop.has(id)));
}

const isOpenAir = (name: string) => /balcon|sit.?out|terrace|verandah?|\bdeck\b/i.test(name);

/** How a flat looks from outside: which face of the tower it is on, its windows there and its balconies, as [from, to] along the plan in metres. */
export interface SlotFront { back: boolean; windows: [number, number][]; balconies: [number, number][]; /** true when the plan marks no window on that side, so typical ones are drawn */ typical: boolean }

/** The bottom of the plan is the front of the tower. A flat with another flat between it and the front is on the back. */
export function slotFront(l: FloorLayout, slot: string): SlotFront | null {
  const b = box(l, slot);
  if (!b) return null;
  const back = l.slots.some((s) => { if (s.id === slot) return false; const o = box(l, s.id); return !!o && Math.min(o.x2, b.x2) - Math.max(o.x1, b.x1) > 0.5 && o.z1 + o.z2 > b.z1 + b.z2 + 1; });
  const mine = l.rooms.filter((r) => r.slot === slot);
  const edge = (r: PlanRoom) => (back ? r.z : r.z + r.d);
  // the outermost room at this point along the front
  const outer = (x: number) => mine.filter((r) => x > r.x && x < r.x + r.w).sort((p, q) => (back ? edge(p) - edge(q) : edge(q) - edge(p)))[0];
  const windows: [number, number][] = [];
  for (const g of l.windows) if (g.slot === slot && g.z1 === g.z2) { const r = outer((g.x1 + g.x2) / 2); if (r && Math.abs(edge(r) - g.z1) < 0.3) windows.push([g.x1, g.x2]); }
  const balconies = mine.filter((r) => isOpenAir(r.name) && outer(r.x + r.w / 2) === r).map((r): [number, number] => [r.x, r.x + r.w]);
  const typical = windows.length === 0;
  if (typical) for (const r of mine) if (!isOpenAir(r.name) && outer(r.x + r.w / 2) === r) { const w = Math.min(r.w * 0.6, r.kind === 'bathroom' ? 0.6 : 2.4); windows.push([r2(r.x + (r.w - w) / 2), r2(r.x + (r.w + w) / 2)]); }
  return { back, windows: windows.sort((p, q) => p[0] - q[0]), balconies, typical };
}

// ---- a flat's plan for the walk-through ---------------------------------------------------------------------------------------

const PIN_Y: Record<PinKind, number> = { fire: 2.25, water: 1.2, clarity: 1.2, power: 1.55 };

/** Rooms drawn a wall's thickness apart share one wall: edges closer than this become the same line, or a door would lead into a second wall. */
const JOIN = 0.25;
function joiner(edges: number[]): (v: number) => number {
  const starts: number[] = [];
  for (const e of [...edges].sort((p, q) => p - q)) if (!starts.length || e - starts[starts.length - 1] > JOIN + 1e-6) starts.push(e);
  return (v) => { let best = v, d = JOIN + 1e-6; for (const s of starts) if (v - s > -1e-6 && v - s < d) { d = v - s; best = s; } return r2(best); };
}

/** The flat's plan in its own coordinates (its top-left corner is 0,0), in the form the walk-through uses. Null if the slot has no rooms. */
export function toFlatPlan(l: FloorLayout, slot: string): FlatPlan | null {
  const b = box(l, slot);
  if (!b) return null;
  const own = l.rooms.filter((r) => r.slot === slot);
  const jx = joiner(own.flatMap((r) => [r.x - b.x1, r.x + r.w - b.x1])), jz = joiner(own.flatMap((r) => [r.z - b.z1, r.z + r.d - b.z1]));
  const kindCount: Record<string, number> = {};
  const rooms: Room[] = l.rooms.filter((r) => r.slot === slot).map((r) => {
    const n = (kindCount[r.kind] = (kindCount[r.kind] ?? 0) + 1);
    const id = r.kind === 'other' ? `other${n}` : n === 1 && r.kind !== 'bedroom' ? r.kind : `${r.kind}${n}`; // 'living', 'kitchen', 'bathroom', 'bedroom1', 'bedroom2'...
    const x = jx(r.x - b.x1), z = jz(r.z - b.z1);
    return { id, name: r.name, x, z, w: r2(jx(r.x + r.w - b.x1) - x), d: r2(jz(r.z + r.d - b.z1) - z) };
  });
  const width = Math.max(...rooms.map((r) => r2(r.x + r.w))), depth = Math.max(...rooms.map((r) => r2(r.z + r.d)));
  // a gap sits exactly on its (joined) wall; along the wall it stays where it was drawn
  const move = (g: PlanGap): Gap => (g.z1 === g.z2
    ? { x1: r2(g.x1 - b.x1), z1: jz(g.z1 - b.z1), x2: r2(g.x2 - b.x1), z2: jz(g.z1 - b.z1) }
    : { x1: jx(g.x1 - b.x1), z1: r2(g.z1 - b.z1), x2: jx(g.x1 - b.x1), z2: r2(g.z2 - b.z1) });
  const entryRaw = l.entries.find((e) => e.slot === slot);
  const left = rooms.reduce((best, r) => (r.x === 0 && r.d > (best?.d ?? 0) ? r : best), null as Room | null) ?? rooms[0];
  const mid = left.z + left.d / 2, half = Math.min(0.55, left.d / 2 - 0.05);
  const entry: Gap = entryRaw ? move(entryRaw) : { x1: left.x, z1: r2(mid - half), x2: left.x, z2: r2(mid + half) };
  const doors = l.doors.filter((g) => g.slot === slot).map(move);
  const windows = l.windows.filter((g) => g.slot === slot).map(move);
  const idOf = (kind: RoomKind) => { const i = l.rooms.filter((r) => r.slot === slot).findIndex((r) => r.kind === kind); return i < 0 ? null : rooms[i]; };
  const kitchen = idOf('kitchen') ?? rooms[0], bath = idOf('bathroom') ?? rooms[0], living = idOf('living') ?? rooms[0];
  const given = (k: PinKind) => l.pins.find((p) => p.slot === slot && p.kind === k);
  const auto = (k: PinKind): PinSpot => {
    if (k === 'fire') return { kind: k, room: kitchen.id, x: kitchen.x + kitchen.w / 2, y: PIN_Y.fire, z: kitchen.z + kitchen.d / 2 };
    if (k === 'water') return { kind: k, room: bath.id, x: bath.x + bath.w / 2 - Math.min(0.45, bath.w / 4), y: PIN_Y.water, z: bath.z + bath.d * 0.8 };
    if (k === 'clarity') return { kind: k, room: bath.id, x: bath.x + bath.w / 2 + Math.min(0.45, bath.w / 4), y: PIN_Y.clarity, z: bath.z + bath.d * 0.8 };
    // the meter: on the inside, beside the front door, on the side with more wall
    const across = entry.z1 === entry.z2, ex = (entry.x1 + entry.x2) / 2, ez = (entry.z1 + entry.z2) / 2, off = Math.max(Math.abs(entry.x2 - entry.x1), Math.abs(entry.z2 - entry.z1)) / 2 + 0.5;
    const home = rooms.find((r) => (across ? ex >= r.x && ex <= r.x + r.w && (r.z === ez || r2(r.z + r.d) === ez) : ez >= r.z && ez <= r.z + r.d && (r.x === ex || r2(r.x + r.w) === ex))) ?? living;
    const [lo, hi, c] = across ? [home.x, home.x + home.w, ex] : [home.z, home.z + home.d, ez], s = Math.min(hi - 0.3, Math.max(lo + 0.3, hi - c > c - lo ? c + off : c - off));
    const inward = across ? (home.z + home.d / 2 > ez ? ez + 0.45 : ez - 0.45) : home.x + home.w / 2 > ex ? ex + 0.45 : ex - 0.45;
    return { kind: k, room: home.id, x: r2(across ? s : inward), y: PIN_Y.power, z: r2(across ? inward : s) };
  };
  const roomIdAt = (x: number, z: number) => rooms.find((r) => x >= r.x && x <= r.x + r.w && z >= r.z && z <= r.z + r.d)?.id ?? rooms[0].id;
  const pins: PinSpot[] = (['fire', 'water', 'clarity', 'power'] as PinKind[]).map((k) => {
    const g = given(k);
    if (!g) return auto(k);
    const x = r2(g.x - b.x1), z = r2(g.z - b.z1);
    return { kind: k, room: roomIdAt(x, z), x, y: PIN_Y[k], z };
  });
  const beds = rooms.filter((r) => r.id.startsWith('bedroom')).length;
  const type = beds <= 1 ? '1bhk' : beds === 2 ? '2bhk' : '3bhk';
  return { type, width, depth, rooms, doors: [entry, ...doors], windows, entry, pins, real: true };
}

// ---- which plan covers which flat -----------------------------------------------------------------------------------------

export interface FloorPlanDoc { id: string; block: string; floorFrom: number; floorTo: number; layout: FloorLayout; version: number }

export const covers = (p: FloorPlanDoc, block: string, floor: number) => p.block === block && floor >= p.floorFrom && floor <= p.floorTo;

/** Why a new plan's block and floors may not be saved (none when fine). Plans of one block may not share a floor. */
export function checkScope(block: string, from: number, to: number, others: FloorPlanDoc[], selfId: string | null): string | null {
  if (!block.trim()) return 'Pick a block.';
  if (!Number.isInteger(from) || !Number.isInteger(to)) return 'Floors must be whole numbers.';
  if (to < from) return 'The last floor must not be below the first floor.';
  if (to - from + 1 > MAX_FLOORS) return 'A plan can cover at most 120 floors.';
  if (from < -5 || to > 200) return 'Floors must be between -5 and 200.';
  if (others.some((o) => o.id !== selfId && o.block === block && o.floorFrom <= to && o.floorTo >= from)) return 'Another plan already covers some of these floors in this block.';
  return null;
}

/** The plan for one flat: the plan covering its floor, and the slot that flat takes. */
export function planForFlat(plans: FloorPlanDoc[], block: string, floor: number, flatId: string, floorFlats: { id: string }[]): FlatPlan | null {
  const p = plans.find((x) => covers(x, block, floor));
  if (!p) return null;
  const slot = matchFlats(p.layout, floorFlats).get(flatId);
  return slot ? toFlatPlan(p.layout, slot) : null;
}

// ---- more editing helpers (pure) --------------------------------------------------------------------------------------------

export type Side = 'n' | 's' | 'e' | 'w';
export type GapKind = 'door' | 'window' | 'entry';
const listOf = (l: FloorLayout, k: GapKind): PlanGap[] => (k === 'door' ? l.doors : k === 'window' ? l.windows : l.entries);
const withList = (l: FloorLayout, k: GapKind, next: PlanGap[]): FloorLayout => cleanLayout({ ...l, doors: k === 'door' ? next : l.doors, windows: k === 'window' ? next : l.windows, entries: k === 'entry' ? next : l.entries });

/** A new room of the given flat, 3 x 3 m near the top-left. The admin moves and resizes it. */
export function addRoom(l: FloorLayout, slot: string, name = 'Room', kind: RoomKind = 'other'): FloorLayout {
  if (!l.slots.some((s) => s.id === slot) || l.rooms.length >= MAX_ROOMS) return l;
  const r = { id: nextId(l), slot, kind, name, x: Math.min(1, Math.max(0, l.width - 3)), z: Math.min(1, Math.max(0, l.depth - 3)), w: Math.min(3, l.width), d: Math.min(3, l.depth) };
  return cleanLayout({ ...l, rooms: [...l.rooms, r] });
}

/** A new flat with one room, so it has something to show. */
export function addSlot(l: FloorLayout): FloorLayout {
  if (l.slots.length >= MAX_SLOTS) return l;
  const id = nextSlot(l);
  const withSlot: FloorLayout = { ...l, slots: [...l.slots, { id, label: String(l.slots.length + 1) }] };
  const r = { id: nextId(l), slot: id, kind: 'living' as RoomKind, name: 'Living room', x: Math.min(1, Math.max(0, l.width - 4)), z: Math.min(1, Math.max(0, l.depth - 4)), w: Math.min(4, l.width), d: Math.min(4, l.depth) };
  return cleanLayout({ ...withSlot, rooms: [...l.rooms, r] });
}

export function deleteRoom(l: FloorLayout, id: string): FloorLayout { return cleanLayout({ ...l, rooms: l.rooms.filter((r) => r.id !== id) }); }

export function deleteSlot(l: FloorLayout, slot: string): FloorLayout {
  const out = (a: { slot: string }[]) => a.filter((x) => x.slot !== slot);
  return cleanLayout({ ...l, slots: l.slots.filter((s) => s.id !== slot), rooms: out(l.rooms), doors: out(l.doors), windows: out(l.windows), entries: out(l.entries), pins: out(l.pins) });
}

export function renameSlot(l: FloorLayout, slot: string, label: string): FloorLayout { return { ...l, slots: l.slots.map((s) => (s.id === slot ? { ...s, label: label.trim().slice(0, MAX_LABEL) || s.id } : s)) }; }

export function updateRoom(l: FloorLayout, id: string, patch: Partial<Pick<PlanRoom, 'name' | 'kind' | 'x' | 'z' | 'w' | 'd'>>): FloorLayout {
  const r = l.rooms.find((q) => q.id === id);
  if (!r) return l;
  const m = { ...r, ...patch };
  // moving keeps the size; resizing may shrink to fit
  const x = Math.max(0, Math.min(m.x, l.width - (patch.w !== undefined ? MIN_SIDE : Math.min(m.w, l.width)))), z = Math.max(0, Math.min(m.z, l.depth - (patch.d !== undefined ? MIN_SIDE : Math.min(m.d, l.depth))));
  const w = Math.min(m.w, l.width - x), d = Math.min(m.d, l.depth - z);
  if (!(w >= MIN_SIDE) || !(d >= MIN_SIDE)) return l;
  return cleanLayout({ ...l, rooms: l.rooms.map((q) => (q.id === id ? { ...m, x, z, w, d } : q)) });
}

/** A one-metre gap in the middle of one side of a room. */
export function gapOnSide(l: FloorLayout, roomId: string, side: Side): PlanGap | null {
  const r = l.rooms.find((q) => q.id === roomId);
  if (!r) return null;
  const half = Math.min(0.5, ((side === 'n' || side === 's' ? r.w : r.d) - 0.2) / 2);
  if (half < 0.2) return null;
  if (side === 'n' || side === 's') { const z = side === 'n' ? r.z : r.z + r.d, c = r.x + r.w / 2; return { slot: r.slot, x1: c - half, z1: z, x2: c + half, z2: z }; }
  const x = side === 'w' ? r.x : r.x + r.w, c = r.z + r.d / 2;
  return { slot: r.slot, x1: x, z1: c - half, x2: x, z2: c + half };
}

/** Adds a door, a window or the front door (a flat has one front door: a new one replaces it). Gaps are snapped to a room edge; ones that cannot be are dropped. */
export function addGap(l: FloorLayout, kind: GapKind, g: PlanGap): FloorLayout {
  const cur = listOf(l, kind);
  if (cur.length >= MAX_GAPS) return l;
  return withList(l, kind, kind === 'entry' ? [...cur.filter((e) => e.slot !== g.slot), g] : [...cur, g]);
}
export function removeGap(l: FloorLayout, kind: GapKind, index: number): FloorLayout { return withList(l, kind, listOf(l, kind).filter((_, i) => i !== index)); }
export const gapsOf = listOf;

export function setPin(l: FloorLayout, slot: string, kind: PinKind, x: number, z: number): FloorLayout {
  return cleanLayout({ ...l, pins: [...l.pins.filter((p) => !(p.slot === slot && p.kind === kind)), { slot, kind, x, z }] });
}

/** Where each of a flat's four sensor pins is drawn on the floor (its given spot, or the automatic one). */
export function pinSpots(l: FloorLayout, slot: string): PlanPin[] {
  const b = box(l, slot), fp = toFlatPlan(l, slot);
  if (!b || !fp) return [];
  return fp.pins.map((p) => ({ slot, kind: p.kind, x: r2(p.x + b.x1), z: r2(p.z + b.z1) }));
}

/** A drag of a whole room, kept inside the picture. */
export function moveRoom(l: FloorLayout, id: string, x: number, z: number): FloorLayout {
  const r = l.rooms.find((q) => q.id === id);
  return r ? updateRoom(l, id, { x: Math.max(0, Math.min(x, l.width - r.w)), z: Math.max(0, Math.min(z, l.depth - r.d)) }) : l;
}

export interface PinBadge extends PlanPin { /** where the badge is drawn; x, z stay the sensor's own spot */ bx: number; bz: number }
export const BADGE_R = 0.38;

/**
 * Where to draw the sensor badges so none covers a room name or another badge. A badge that has to move away is joined to its sensor
 * by a line on the drawing. Names sit at the top of each room (see `nameSpot`).
 */
export function pinBadges(l: FloorLayout): PinBadge[] {
  const names = l.rooms.map((r) => { const n = nameSpot(r); return { x1: r.x + r.w / 2 - n.half, x2: r.x + r.w / 2 + n.half, z1: n.z - n.size * 0.6, z2: n.z + n.size * 0.6 }; });
  const out: PinBadge[] = [];
  const free = (x: number, z: number) => x >= 0 && z >= 0 && x <= l.width && z <= l.depth
    && out.every((o) => Math.hypot(o.bx - x, o.bz - z) >= BADGE_R * 2 + 0.12)
    && names.every((n) => Math.hypot(Math.max(n.x1 - x, 0, x - n.x2), Math.max(n.z1 - z, 0, z - n.z2)) >= BADGE_R + 0.05);
  for (const p of l.slots.flatMap((s) => pinSpots(l, s.id))) {
    let at = { x: p.x, z: p.z };
    if (!free(at.x, at.z)) search: for (let ring = 1; ring <= 10; ring++) for (let k = 0; k < 16; k++) {
      const a = (k * Math.PI) / 8, x = p.x + Math.cos(a) * ring * 0.25, z = p.z + Math.sin(a) * ring * 0.25;
      if (free(x, z)) { at = { x, z }; break search; }
    }
    out.push({ ...p, bx: r2(at.x), bz: r2(at.z) });
  }
  return out;
}

/** A room's name goes near its top edge, small enough to fit. `half` is half its width. */
export function nameSpot(r: { x: number; z: number; w: number; d: number; name: string }): { z: number; size: number; half: number } {
  const size = Math.min(0.65, r.d / 3.2, r.w / Math.max(4, r.name.length * 0.62));
  return { z: r.z + size * 0.85 + 0.1, size, half: (r.name.length * size * 0.56) / 2 };
}
