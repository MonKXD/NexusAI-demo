import { describe, expect, it } from 'vitest';
import { slotId, type Amenity } from '../amenities/types';
import type { Gate } from '../gates/types';
import type { ParkingSlot } from '../parking/service';
import { amenityLive, amenityOpenNow, facilityLink, gateLive, parkingLive, parseFacilityId, placeFacilities } from './facilities';
import { layoutTwin } from './layout';

const layout = layoutTwin([{ id: 'a', name: 'Tower A', floorPlanUrl: null }], [{ id: '1', block: 'Tower A', floor: 1, number: 'A-101' }, { id: '2', block: 'Tower A', floor: 1, number: 'A-102' }]);
const am = (id: string, name: string, extra: Partial<Amenity> = {}): Amenity => ({ id, name, openTime: '06:00', closeTime: '22:00', slotMinutes: 60, capacity: 4, active: true, cover: '', ...extra });
const bay = (label: string, occupied: boolean, kind: 'resident' | 'visitor' = 'resident'): ParkingSlot => ({ id: label, label, kind, flat: '', occupied, note: '', passId: '', visitorName: '' });
const noon = new Date(2026, 11, 18, 12, 30);

describe('placeFacilities', () => {
  const inp = { amenities: [{ id: 'p', name: 'Swimming pool', active: true, open: true }, { id: 'c', name: 'Club house', active: true, open: false }], parking: [bay('P1', false), bay('P2', true)], gates: [{ id: 'g1', name: 'Main gate', state: 'closed' as const, tone: 'ok' as const }, { id: 'g2', name: 'Back gate', state: 'unknown' as const, tone: 'muted' as const }], tank: true };
  const f = placeFacilities(layout, inp);
  it('draws one thing per facility with a look that fits its name', () => {
    expect(f.map((x) => x.id)).toEqual(['fac:amenity:p', 'fac:amenity:c', 'fac:parking:lot', 'fac:gate:g1', 'fac:gate:g2', 'fac:tank:main']);
    expect(f[0].look).toBe('pool'); expect(f[1].look).toBe('clubhouse');
  });
  it('gives each amenity its own place, on the plaza in front of the towers', () => {
    expect(f[0].x).not.toBe(f[1].x);
    expect(f[0].z).toBeGreaterThan(1.5);
  });
  it('puts gates on both sides and keeps what the board reported', () => {
    expect(f[3].x).toBeLessThan(layout.width / 2); expect(f[4].x).toBeGreaterThan(layout.width / 2);
    expect(f[3].gate).toBe('closed'); expect(f[4].gate).toBe('unknown');
  });
  it('is the same every time and wraps many amenities into more rows', () => {
    expect(placeFacilities(layout, inp)).toEqual(f);
    const many = placeFacilities(layout, { ...inp, parking: [], gates: [], tank: false, amenities: Array.from({ length: 9 }, (_, i) => ({ id: String(i), name: `Hall ${i}`, active: true, open: true })) });
    expect(new Set(many.map((x) => x.z)).size).toBeGreaterThan(1);
    expect(new Set(many.map((x) => `${x.x}/${x.z}`)).size).toBe(9);
  });
  it('draws nothing for what does not exist', () => expect(placeFacilities(layout, { amenities: [], parking: [], gates: [], tank: false })).toEqual([]));
});

describe('live status', () => {
  it('knows when an amenity is open', () => {
    expect(amenityOpenNow(am('a', 'Gym'), noon)).toBe(true);
    expect(amenityOpenNow(am('a', 'Gym'), new Date(2026, 11, 18, 23, 0))).toBe(false);
    expect(amenityOpenNow(am('a', 'Gym', { active: false }), noon)).toBe(false);
  });
  it('shows free places in the slot that is running, from today bookings', () => {
    const a = am('a', 'Gym');
    const counts = new Map([[slotId('a', '2026-12-18', '12:00'), 3]]);
    const l = amenityLive(a, counts, '2026-12-18', noon);
    expect(l.text).toBe('Open now · until 22:00');
    expect(l.extra[0]).toBe('This slot (12:00–13:00): 1 of 4 place(s) free'.replace('place(s)', 'places'));
    expect(l.tone).toBe('ok');
    expect(amenityLive(a, new Map([[slotId('a', '2026-12-18', '12:00'), 4]]), '2026-12-18', noon).tone).toBe('warn');
  });
  it('does not guess places when the counts have not loaded, and says closed or off plainly', () => {
    expect(amenityLive(am('a', 'Gym'), null, '2026-12-18', noon).extra.join(' ')).not.toMatch(/free/);
    expect(amenityLive(am('a', 'Gym'), null, '2026-12-18', new Date(2026, 11, 18, 5, 0)).text).toBe('Closed now · open 06:00–22:00');
    expect(amenityLive(am('a', 'Gym', { active: false }), null, '2026-12-18', noon).text).toBe('Not open for booking');
  });
  it('counts free parking bays and says they are marked by hand', () => {
    const l = parkingLive([bay('P1', false), bay('P2', true), bay('V1', false, 'visitor')]);
    expect(l.text).toBe('2 of 3 bays free');
    expect(l.extra).toContain('Visitor bays: 1 of 1 free');
    expect(l.extra).toContain('Marked by hand, not by sensors.');
    expect(parkingLive([]).text).toBe('--');
    expect(parkingLive([bay('P1', true)]).tone).toBe('bad');
  });
  it('repeats only what the gate board reported', () => {
    const g: Gate = { id: 'g', name: 'Main', location: 'North', demo: false, boardId: 'b', state: 'unknown', stateAt: null, command: '', commandAt: null };
    expect(gateLive(g, Date.now()).text).toBe('--');
    expect(gateLive({ ...g, state: 'open' }, Date.now()).text).toBe('Open (as last reported by the board)');
    expect(gateLive({ ...g, demo: true, state: 'closed' }, Date.now()).text).toBe('Closed (DEMO)');
  });
});

describe('ids and links', () => {
  it('reads facility ids', () => {
    expect(parseFacilityId('fac:gate:abc')).toEqual({ kind: 'gate', key: 'abc' });
    expect(parseFacilityId('a101')).toBeNull();
  });
  it('links only to screens the role has', () => {
    expect(facilityLink('gate', 'resident')).toBeNull();
    expect(facilityLink('gate', 'guard')?.to).toBe('/gate');
    expect(facilityLink('amenity', 'resident')?.to).toBe('/amenities');
    expect(facilityLink('tank', 'accountant')?.to).toBe('/water');
    expect(facilityLink('parking', 'visitor')).toBeNull();
  });
});
