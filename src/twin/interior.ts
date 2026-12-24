import { fireView, metricText, type Current } from '../sensors/types';

// Inside a flat (Phase 39). Typical 1BHK, 2BHK and 3BHK layouts, drawn in metres from above: x goes right, z goes down the page.
// They are NOT the real plan of any flat (Phase 40 may bring real ones). This file works out the walls, where a person can
// stand and what each sensor pin says. Nothing here invents a reading.

export type LayoutType = '1bhk' | '2bhk' | '3bhk';
export const LAYOUT_TYPES: LayoutType[] = ['1bhk', '2bhk', '3bhk'];
export const DEFAULT_TYPE: LayoutType = '2bhk';
export const TYPE_LABEL: Record<LayoutType, string> = { '1bhk': '1 BHK', '2bhk': '2 BHK', '3bhk': '3 BHK' };
export const parseType = (v: unknown): LayoutType => (LAYOUT_TYPES as unknown[]).includes(v) ? (v as LayoutType) : DEFAULT_TYPE;

export interface Room { id: string; name: string; x: number; z: number; w: number; d: number }
/** A gap in a wall, along one straight line (x1=x2 for a wall running up and down, z1=z2 for one running across). */
export interface Gap { x1: number; z1: number; x2: number; z2: number }
export type PinKind = 'fire' | 'water' | 'clarity' | 'power';
export interface PinSpot { kind: PinKind; room: string; x: number; y: number; z: number }
export interface FlatPlan { type: LayoutType; width: number; depth: number; rooms: Room[]; doors: Gap[]; windows: Gap[]; entry: Gap; pins: PinSpot[]; /** true when it comes from a floor plan the admin saved (Phase 40) */ real?: boolean }

const R = (id: string, name: string, x: number, z: number, w: number, d: number): Room => ({ id, name, x, z, w, d });
const H = (z: number, x1: number, x2: number): Gap => ({ x1, z1: z, x2, z2: z });  // across
const V = (x: number, z1: number, z2: number): Gap => ({ x1: x, z1, x2: x, z2 });  // up and down

function pinsFor(rooms: Room[], entry: Gap): PinSpot[] {
  const at = (id: string) => { const r = rooms.find((x) => x.id === id)!; return { x: r.x + r.w / 2, z: r.z + r.d / 2 }; };
  const k = at('kitchen'), b = at('bathroom');
  return [
    { kind: 'fire', room: 'kitchen', x: k.x, y: 2.25, z: k.z },
    { kind: 'water', room: 'bathroom', x: b.x - 0.45, y: 1.2, z: b.z },
    { kind: 'clarity', room: 'bathroom', x: b.x + 0.45, y: 1.2, z: b.z },
    { kind: 'power', room: 'living', x: entry.x1 + 0.3, y: 1.55, z: (entry.z1 + entry.z2) / 2 - 0.9 }, // the meter, beside the front door
  ];
}

function build(type: LayoutType, width: number, depth: number, rooms: Room[], doors: Gap[], windows: Gap[], entry: Gap): FlatPlan {
  return { type, width, depth, rooms, doors: [entry, ...doors], windows, entry, pins: pinsFor(rooms, entry) };
}

const ONE = build('1bhk', 7, 6,
  [R('living', 'Living room', 0, 0, 4, 3.5), R('kitchen', 'Kitchen', 4, 0, 3, 3.5), R('bedroom1', 'Bedroom', 0, 3.5, 4, 2.5), R('bathroom', 'Bathroom', 4, 3.5, 3, 2.5)],
  [V(4, 1.2, 2.2), H(3.5, 1.5, 2.5), V(4, 4.2, 5.2)],
  [H(0, 0.8, 3.2), H(0, 5, 6.4), H(6, 1, 3), H(6, 5, 6)],
  V(0, 1.2, 2.2));

const TWO = build('2bhk', 10, 7,
  [R('bedroom1', 'Bedroom 1', 0, 0, 3.5, 3.5), R('bathroom', 'Bathroom', 3.5, 0, 2, 3.5), R('bedroom2', 'Bedroom 2', 5.5, 0, 4.5, 3.5), R('living', 'Living room', 0, 3.5, 7.5, 3.5), R('kitchen', 'Kitchen', 7.5, 3.5, 2.5, 3.5)],
  [H(3.5, 1, 2), H(3.5, 4, 5), H(3.5, 6, 7), V(7.5, 4.6, 5.6)],
  [H(0, 1, 2.5), H(0, 6.5, 9), H(7, 1, 3), H(7, 4.5, 6.5), H(7, 8, 9.2)],
  V(0, 4.6, 5.6));

const THREE = build('3bhk', 12, 7,
  [R('bedroom1', 'Bedroom 1', 0, 0, 3.5, 3.5), R('bathroom', 'Bathroom', 3.5, 0, 2, 3.5), R('bedroom2', 'Bedroom 2', 5.5, 0, 3, 3.5), R('bedroom3', 'Bedroom 3', 8.5, 0, 3.5, 3.5), R('living', 'Living room', 0, 3.5, 9.5, 3.5), R('kitchen', 'Kitchen', 9.5, 3.5, 2.5, 3.5)],
  [H(3.5, 1, 2), H(3.5, 4, 5), H(3.5, 6.5, 7.5), H(3.5, 8.55, 9.45), V(9.5, 4.6, 5.6)],
  [H(0, 1, 2.5), H(0, 6, 8), H(0, 9.5, 11.5), H(7, 1, 3), H(7, 4.5, 6.5), H(7, 7, 8.5), H(7, 10, 11.5)],
  V(0, 4.6, 5.6));

export const PLANS: Record<LayoutType, FlatPlan> = { '1bhk': ONE, '2bhk': TWO, '3bhk': THREE };
export const planOf = (t: LayoutType) => PLANS[t];

// ---- walls ----------------------------------------------------------------------------------------------------------------

export interface Wall { x1: number; z1: number; x2: number; z2: number; outer: boolean }
export const WALL_T = 0.14;
export const WALL_H = 2.7;

/** Cuts the part of [a,b] covered by any gap interval out of it. */
function cut(a: number, b: number, gaps: [number, number][]): [number, number][] {
  let parts: [number, number][] = [[a, b]];
  for (const [g1, g2] of gaps) {
    const lo = Math.min(g1, g2), hi = Math.max(g1, g2), next: [number, number][] = [];
    for (const [p, q] of parts) {
      if (hi <= p || lo >= q) { next.push([p, q]); continue; }
      if (lo > p) next.push([p, lo]);
      if (hi < q) next.push([hi, q]);
    }
    parts = next;
  }
  return parts.filter(([p, q]) => q - p > 1e-6);
}

/** Every room edge, with the door gaps left open. The outer walls are the edges on the flat's boundary. */
export function wallsOf(p: FlatPlan): Wall[] {
  const out: Wall[] = [];
  const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;
  const edge = (x1: number, z1: number, x2: number, z2: number) => {
    const across = near(z1, z2);
    const gaps: [number, number][] = p.doors.filter((g) => (across ? near(g.z1, z1) && near(g.z2, z1) : near(g.x1, x1) && near(g.x2, x1))).map((g) => (across ? [g.x1, g.x2] : [g.z1, g.z2]));
    const outer = across ? near(z1, 0) || near(z1, p.depth) : near(x1, 0) || near(x1, p.width);
    for (const [a, b] of cut(across ? x1 : z1, across ? x2 : z2, gaps)) out.push(across ? { x1: a, z1, x2: b, z2: z1, outer } : { x1, z1: a, x2: x1, z2: b, outer });
  };
  for (const r of p.rooms) { edge(r.x, r.z, r.x + r.w, r.z); edge(r.x, r.z + r.d, r.x + r.w, r.z + r.d); edge(r.x, r.z, r.x, r.z + r.d); edge(r.x + r.w, r.z, r.x + r.w, r.z + r.d); }
  return out;
}

export const BODY = 0.25; // how close to a wall a person can stand

const distToSeg = (px: number, pz: number, w: Wall) => {
  const dx = w.x2 - w.x1, dz = w.z2 - w.z1, len2 = dx * dx + dz * dz;
  const k = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - w.x1) * dx + (pz - w.z1) * dz) / len2));
  return Math.hypot(px - (w.x1 + k * dx), pz - (w.z1 + k * dz));
};

/** Something a person cannot walk through (furniture), as a rectangle on the floor. */
export interface Solid { x1: number; z1: number; x2: number; z2: number }
export const clearOf = (solids: Solid[], x: number, z: number, gap = BODY) => solids.every((s) => Math.hypot(Math.max(s.x1 - x, 0, x - s.x2), Math.max(s.z1 - z, 0, z - s.z2)) >= gap);

/** Can a person stand here? In a room of the flat, clear of every wall and of the furniture. */
export function standable(p: FlatPlan, walls: Wall[], x: number, z: number, solids: Solid[] = []): boolean {
  if (x < BODY || z < BODY || x > p.width - BODY || z > p.depth - BODY) return false;
  if (!p.rooms.some((r) => x >= r.x - 1e-6 && x <= r.x + r.w + 1e-6 && z >= r.z - 1e-6 && z <= r.z + r.d + 1e-6)) return false;
  return clearOf(solids, x, z) && walls.every((w) => distToSeg(x, z, w) >= BODY + WALL_T / 2);
}

/** Walks from one spot towards another: the whole step if free, otherwise sliding along the wall, otherwise not at all. */
export function stepTo(p: FlatPlan, walls: Wall[], from: { x: number; z: number }, to: { x: number; z: number }, solids: Solid[] = []): { x: number; z: number } {
  if (standable(p, walls, to.x, to.z, solids)) return to;
  if (standable(p, walls, to.x, from.z, solids)) return { x: to.x, z: from.z };
  if (standable(p, walls, from.x, to.z, solids)) return { x: from.x, z: to.z };
  return from;
}

export function roomAt(p: FlatPlan, x: number, z: number): Room | null {
  return p.rooms.find((r) => x >= r.x && x < r.x + r.w && z >= r.z && z < r.z + r.d) ?? null;
}

export interface Spot { x: number; z: number; yaw: number; pitch: number }

/** Just inside the front door, looking into the flat, whichever wall the door is on. */
export function entrySpot(p: FlatPlan): Spot {
  const e = p.entry, cx = (e.x1 + e.x2) / 2, cz = (e.z1 + e.z2) / 2, across = Math.abs(e.z1 - e.z2) < 1e-6;
  const inside = (dx: number, dz: number) => roomAt(p, cx + dx * 0.4, cz + dz * 0.4) !== null;
  const [dx, dz] = across ? (inside(0, 1) ? [0, 1] : [0, -1]) : inside(1, 0) ? [1, 0] : [-1, 0];
  const x = cx + dx * 0.9, z = cz + dz * 0.9, r = roomAt(p, x, z);
  // look across the room the door opens into, not at the wall beside it
  return { x, z, yaw: r && Math.hypot(r.x + r.w / 2 - x, r.z + r.d / 2 - z) > 0.4 ? Math.atan2(r.x + r.w / 2 - x, r.z + r.d / 2 - z) : Math.atan2(dx, dz), pitch: -0.08 };
}

/**
 * Where a person starts when they jump to a room: inside the front door for the room it opens into; otherwise just inside the room's
 * own door, looking across the room. In a room with a sensor they face the sensor, from far enough back to see it without looking up.
 */
export function roomSpot(p: FlatPlan, id: string): Spot {
  const r = p.rooms.find((x) => x.id === id) ?? p.rooms[0];
  if (r.id === 'living') { const s = entrySpot(p); if (roomAt(p, s.x, s.z)?.id === 'living') return s; }
  const cx = r.x + r.w / 2, cz = r.z + r.d / 2, near = (a: number, b: number) => Math.abs(a - b) < 1e-6;
  const inset = (size: number) => Math.min(0.7, size / 2);
  const places: { x: number; z: number }[] = [];
  for (const g of p.doors) {
    const x = (g.x1 + g.x2) / 2, z = (g.z1 + g.z2) / 2;
    if (near(g.z1, g.z2) && x > r.x && x < r.x + r.w) { if (near(z, r.z)) places.push({ x, z: z + inset(r.d) }); else if (near(z, r.z + r.d)) places.push({ x, z: z - inset(r.d) }); }
    if (near(g.x1, g.x2) && z > r.z && z < r.z + r.d) { if (near(x, r.x)) places.push({ x: x + inset(r.w), z }); else if (near(x, r.x + r.w)) places.push({ x: x - inset(r.w), z }); }
  }
  const pin = p.pins.find((q) => q.room === r.id);
  if (pin) {
    const far = (s: { x: number; z: number }) => Math.hypot(pin.x - s.x, pin.z - s.z);
    const all = [...places, { x: cx, z: r.z + r.d - inset(r.d) }, { x: r.x + r.w - inset(r.w), z: cz }, { x: r.x + inset(r.w), z: cz }, { x: cx, z: r.z + inset(r.d) }];
    const s = all.find((q) => far(q) >= 1.4) ?? all.sort((a, b) => far(b) - far(a))[0];
    return { ...s, yaw: Math.atan2(pin.x - s.x, pin.z - s.z), pitch: Math.max(-0.12, Math.min(0.5, Math.atan2((pin.kind === 'fire' ? WALL_H - 0.1 : pin.y) - 1.6, far(s) || 1) - 0.42)) };
  }
  const s = places[0] ?? { x: cx, z: cz };
  return { ...s, yaw: places.length ? Math.atan2(cx - s.x, cz - s.z) : 0, pitch: -0.1 };
}

/** The spot itself if a person can stand there, otherwise the nearest place in the same room where they can. */
export function freeSpot(p: FlatPlan, walls: Wall[], solids: Solid[], s: Spot): Spot {
  if (standable(p, walls, s.x, s.z, solids)) return s;
  const room = roomAt(p, s.x, s.z)?.id;
  for (let ring = 1; ring <= 40; ring++) for (let k = 0; k < 16; k++) {
    const a = (k * Math.PI) / 8, x = s.x + Math.cos(a) * ring * 0.1, z = s.z + Math.sin(a) * ring * 0.1;
    if ((!room || roomAt(p, x, z)?.id === room) && standable(p, walls, x, z, solids)) return { ...s, x, z };
  }
  return s;
}

// ---- who, which room -------------------------------------------------------------------------------------------------------

/** Residents enter only their own flat; the admin and facility manager any flat. Nobody else. */
export function canEnter(role: string | undefined, isMine: boolean): boolean {
  if (role === 'societyAdmin' || role === 'facility') return true;
  return role === 'resident' && isMine;
}

/** The room an alert about a flat opens in. An SOS has no room, so it opens at the front door. */
export function roomForAlert(type: string): string {
  if (type === 'fireAlert') return 'kitchen';
  if (type === 'leakAlert' || type === 'waterAlert') return 'bathroom';
  return 'living';
}

// ---- what the pins say -----------------------------------------------------------------------------------------------------

export type PinTone = 'ok' | 'warn' | 'bad' | 'muted';
export interface PinView extends PinSpot { title: string; value: string; tone: PinTone; alarm: boolean }
const TITLE: Record<PinKind, string> = { fire: 'Fire sensor', water: 'Water flow', clarity: 'Water clarity', power: 'Power meter' };

/** The society board's current values at each pin. Missing is "--", stale is "Sensor offline", and fire is never "safe" without a reading. */
export function pinViews(plan: FlatPlan, c: Current): PinView[] {
  return plan.pins.map((s) => {
    if (s.kind === 'fire') {
      const f = fireView(c);
      return { ...s, title: TITLE.fire, value: f.label, tone: f.tone === 'alarm' ? 'bad' : f.tone === 'ok' ? 'ok' : 'muted', alarm: f.tone === 'alarm' };
    }
    const m = s.kind === 'water' ? metricText(c, (r) => r.flowRate, 1, 'L/min', TITLE.water) : s.kind === 'clarity' ? metricText(c, (r) => r.turbidityVoltage, 2, 'V', TITLE.clarity) : metricText(c, (r) => r.power, 0, 'W', TITLE.power);
    return { ...s, title: TITLE[s.kind], value: m.text, tone: m.text === '--' || m.text === 'Sensor offline' ? 'muted' : 'ok', alarm: false };
  });
}
