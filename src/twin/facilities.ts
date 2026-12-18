import { coverKind, type CoverKind } from '../amenities/defaultCover';
import { generateSlots, slotId, type Amenity } from '../amenities/types';
import { gateStatus, type Gate, type GateState } from '../gates/types';
import type { ParkingSlot } from '../parking/service';
import { TOWER_DEPTH, type TwinLayout } from './layout';

// The society's facilities in the 3D view: amenities, parking, gates and the water tank. This file works out WHERE they go and
// WHAT their live status says. Nothing here is invented: a status we do not have reads "--" or says it is not reported.

export type FacilityKind = 'amenity' | 'parking' | 'gate' | 'tank';
export type FacilityLook = CoverKind | 'parking' | 'gate' | 'tank';
export type Tone = 'ok' | 'warn' | 'bad' | 'muted';

export interface TwinFacility {
  id: string;           // 'fac:<kind>:<id>'
  kind: FacilityKind;
  look: FacilityLook;
  title: string;
  x: number; z: number; w: number; d: number; h: number;
  tone: Tone;           // the dot on its name tag
  gate?: GateState;     // gates: what the board last reported (an unknown gate is drawn shut and grey)
  bays?: { occupied: boolean; visitor: boolean }[]; // parking: one per bay, as marked by hand
}

export const facilityId = (kind: FacilityKind, id: string) => `fac:${kind}:${id}`;
export const isFacilityId = (id: string | null): id is string => !!id && id.startsWith('fac:');

const SIZE: Record<CoverKind, { w: number; d: number; h: number }> = {
  clubhouse: { w: 5, d: 4, h: 3.2 }, pool: { w: 6.5, d: 4, h: 0.5 }, gym: { w: 4.6, d: 3.4, h: 2.4 },
  tennis: { w: 6, d: 3.6, h: 0.3 }, hall: { w: 5.5, d: 4, h: 3 }, lounge: { w: 4, d: 3.4, h: 2.4 },
};
const MAX_BAYS = 40;

export interface FacilityInput {
  amenities: { id: string; name: string; active: boolean; open: boolean }[];
  parking: ParkingSlot[];
  gates: { id: string; name: string; state: GateState; tone: Tone }[];
  tank: boolean;
}

/**
 * Amenities stand in a row on the plaza in front of the towers (more rows go behind them), parking is a lot at the left end,
 * gates stand on the road side at both ends, and the water tank is at the back right. Same input, same places.
 */
export function placeFacilities(l: TwinLayout, inp: FacilityInput): TwinFacility[] {
  const out: TwinFacility[] = [];
  const width = Math.max(l.width, 8);
  const cx = l.width / 2;
  const back = -TOWER_DEPTH / 2;
  const perRow = Math.max(3, Math.floor((width + 16) / 7.6));
  inp.amenities.forEach((a, i) => {
    const look = coverKind(a.name);
    const s = SIZE[look];
    const row = Math.floor(i / perRow), inRow = Math.min(perRow, inp.amenities.length - row * perRow), col = i - row * perRow;
    out.push({ id: facilityId('amenity', a.id), kind: 'amenity', look, title: a.name, x: cx + (col - (inRow - 1) / 2) * 7.6, z: row === 0 ? TOWER_DEPTH / 2 + 6 : back - 8 - (row - 1) * 9, w: s.w, d: s.d, h: s.h, tone: a.active ? (a.open ? 'ok' : 'muted') : 'muted' });
  });
  if (inp.parking.length) {
    const bays = inp.parking.slice(0, MAX_BAYS).map((p) => ({ occupied: p.occupied, visitor: p.kind === 'visitor' }));
    const free = inp.parking.filter((p) => !p.occupied).length;
    out.push({ id: facilityId('parking', 'lot'), kind: 'parking', look: 'parking', title: 'Parking', x: cx - width / 2 - 5.5, z: 1, w: 8, d: 6, h: 0.05, tone: free > 0 ? 'ok' : 'bad', bays });
  }
  inp.gates.forEach((g, i) => {
    const side = i % 2 === 0 ? -1 : 1, step = Math.floor(i / 2);
    out.push({ id: facilityId('gate', g.id), kind: 'gate', look: 'gate', title: g.name || 'Gate', x: cx + side * (l.width / 2 + 7 + step * 7), z: TOWER_DEPTH / 2 + 8.8, w: 4.2, d: 3, h: 2.2, tone: g.tone, gate: g.state });
  });
  if (inp.tank) out.push({ id: facilityId('tank', 'main'), kind: 'tank', look: 'tank', title: 'Water tank', x: cx + l.width / 2 + 2.6, z: back - 3, w: 3, d: 3, h: 6.6, tone: 'muted' });
  return out;
}

const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const hhmm = (d: Date) => d.getHours() * 60 + d.getMinutes();

/** Is the amenity inside its opening hours right now? An amenity the admin switched off is never "open". */
export function amenityOpenNow(a: Pick<Amenity, 'openTime' | 'closeTime' | 'active'>, now: Date): boolean {
  const m = hhmm(now);
  return a.active && m >= toMin(a.openTime) && m < toMin(a.closeTime);
}

export interface Live { text: string; tone: Tone; extra: string[] }

/** What an amenity says right now: open or closed, and how many places are free in the slot that is running (from today's bookings). */
export function amenityLive(a: Amenity, todayCounts: Map<string, number> | null, today: string, now: Date): Live {
  if (!a.active) return { text: 'Not open for booking', tone: 'muted', extra: [] };
  const open = amenityOpenNow(a, now);
  const hours = `${a.openTime}–${a.closeTime}`;
  const rules = `Hours ${hours} · ${a.slotMinutes}-minute slots · up to ${a.capacity} ${a.capacity === 1 ? 'place' : 'places'} each`;
  if (!open) return { text: `Closed now · open ${hours}`, tone: 'muted', extra: [rules] };
  const m = hhmm(now);
  const slots = generateSlots(a.openTime, a.closeTime, a.slotMinutes);
  const slot = slots.find((s) => m >= toMin(s.start) && m < toMin(s.end));
  if (!slot || !todayCounts) return { text: `Open now · until ${a.closeTime}`, tone: 'ok', extra: [rules] };
  const taken = (s: { start: string }) => todayCounts.get(slotId(a.id, today, s.start)) ?? 0;
  const free = Math.max(0, a.capacity - taken(slot));
  const extra = [`This slot (${slot.start}–${slot.end}): ${free} of ${a.capacity} place${a.capacity === 1 ? '' : 's'} free`];
  const next = slots.find((s) => toMin(s.start) >= toMin(slot.end) && a.capacity - taken(s) > 0);
  extra.push(next ? `Next slot with free places: ${next.start}–${next.end}` : 'No later slot today has free places');
  extra.push(rules);
  return { text: `Open now · until ${a.closeTime}`, tone: free > 0 ? 'ok' : 'warn', extra };
}

/** Parking is marked by hand by the admin or guard (no sensors yet), and the card says so. */
export function parkingLive(slots: ParkingSlot[]): Live {
  if (slots.length === 0) return { text: '--', tone: 'muted', extra: [] };
  const free = slots.filter((s) => !s.occupied).length;
  const visitors = slots.filter((s) => s.kind === 'visitor');
  const mine = slots.filter((s) => s.kind !== 'visitor');
  return {
    text: `${free} of ${slots.length} bays free`,
    tone: free > 0 ? 'ok' : 'bad',
    extra: [`Resident bays: ${mine.filter((s) => !s.occupied).length} of ${mine.length} free`, visitors.length ? `Visitor bays: ${visitors.filter((s) => !s.occupied).length} of ${visitors.length} free` : 'No visitor bays', 'Marked by hand, not by sensors.'],
  };
}

/** A gate says only what its board last reported. */
export function gateLive(g: Gate, now: number): Live {
  const s = gateStatus(g, now);
  return { text: s.text, tone: s.tone, extra: [g.location ? `At ${g.location}` : ''].filter(Boolean) };
}

/** The facility an id belongs to (ids look like 'fac:gate:abc'). */
export function parseFacilityId(id: string): { kind: FacilityKind; key: string } | null {
  const m = /^fac:(amenity|parking|gate|tank):(.+)$/.exec(id);
  return m ? { kind: m[1] as FacilityKind, key: m[2] } : null;
}

/** Where the "Open" button on a facility card goes for this role, or null when that role has no such screen (see App.tsx). */
export function facilityLink(kind: FacilityKind, role: string): { to: string; label: string } | null {
  if (kind === 'amenity') return role === 'visitor' || role === 'superAdmin' ? null : { to: '/amenities', label: 'Open Amenities to book' };
  if (kind === 'parking') return role === 'visitor' || role === 'superAdmin' ? null : { to: '/parking', label: 'Open Parking' };
  if (kind === 'tank') return role === 'visitor' || role === 'superAdmin' ? null : { to: '/water', label: 'Open Water' };
  return role === 'societyAdmin' || role === 'facility' || role === 'guard' ? { to: '/gate', label: 'Open Gate control' } : null;
}
