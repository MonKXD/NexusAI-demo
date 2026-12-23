import { describe, expect, it } from 'vitest';
import type { Current } from '../sensors/types';
import { LAYOUT_TYPES, PLANS, canEnter, parseType, pinViews, roomAt, roomForAlert, roomSpot, standable, stepTo, wallsOf } from './interior';

const now = Date.now();
const live = (o: Record<string, number | boolean | null>): Current => ({ state: 'live', source: 'local', lastSeen: now, reading: { deviceId: 'd', uptimeMs: 1, demo: false, voltage: null, current: null, power: 450, energy: null, flowRate: 2.5, totalWater: null, pressure: null, tankLevel: null, turbidityVoltage: 3.1, fireDetected: false, ...o } });
const NONE: Current = { state: 'none', reading: null, source: null, lastSeen: null };
const STALE: Current = { state: 'offline', reading: null, source: null, lastSeen: now - 3_600_000 };

describe('flat plans', () => {
  it('every plan has its rooms inside the flat, kitchen and bathroom present, and a pin in each room it names', () => {
    for (const t of LAYOUT_TYPES) {
      const p = PLANS[t];
      expect(p.rooms.map((r) => r.id)).toEqual(expect.arrayContaining(['living', 'kitchen', 'bathroom']));
      expect(p.rooms.filter((r) => r.id.startsWith('bedroom')).length).toBe(Number(t[0]));
      for (const r of p.rooms) { expect(r.x).toBeGreaterThanOrEqual(0); expect(r.x + r.w).toBeLessThanOrEqual(p.width + 1e-9); expect(r.z + r.d).toBeLessThanOrEqual(p.depth + 1e-9); }
      for (const s of p.pins) expect(roomAt(p, s.x, s.z)?.id).toBe(s.room);
    }
  });
  it('every room can be reached on foot from the front door', () => {
    for (const t of LAYOUT_TYPES) {
      const p = PLANS[t], walls = wallsOf(p);
      const start = roomSpot(p, 'living');
      expect(standable(p, walls, start.x, start.z)).toBe(true);
      // flood fill on a 0.2 m grid
      const seen = new Set<string>(), q: [number, number][] = [[Math.round(start.x / 0.2), Math.round(start.z / 0.2)]];
      while (q.length) {
        const [i, j] = q.pop()!; const k = `${i},${j}`;
        if (seen.has(k) || !standable(p, walls, i * 0.2, j * 0.2)) continue;
        seen.add(k); q.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]);
      }
      for (const r of p.rooms) { const s = roomSpot(p, r.id); expect(seen.has(`${Math.round(s.x / 0.2)},${Math.round(s.z / 0.2)}`), `${t} ${r.id}`).toBe(true); }
    }
  });
  it('walls stop you but let you slide, and the front door is a gap', () => {
    const p = PLANS['1bhk'], walls = wallsOf(p);
    expect(stepTo(p, walls, { x: 1, z: 1 }, { x: 1.2, z: 1 })).toEqual({ x: 1.2, z: 1 });
    expect(stepTo(p, walls, { x: 3.5, z: 0.6 }, { x: 3.5, z: -1 })).toEqual({ x: 3.5, z: 0.6 }); // the outside wall
    expect(stepTo(p, walls, { x: 3.5, z: 3.0 }, { x: 3.6, z: 3.4 }).x).toBe(3.6); // blocked in z by the wall at 3.5, slides in x
    expect(standable(p, walls, 4, 1.7)).toBe(true); // the door between living and kitchen is open
    expect(standable(p, walls, 4, 0.7)).toBe(false); // the wall beside it is not
  });
});

describe('who and which room', () => {
  it('residents enter only their own flat; admin and facility any; others none', () => {
    expect(canEnter('resident', true)).toBe(true);
    expect(canEnter('resident', false)).toBe(false);
    for (const r of ['societyAdmin', 'facility']) { expect(canEnter(r, false)).toBe(true); }
    for (const r of ['guard', 'accountant', 'maintenance', 'visitor', 'superAdmin', undefined]) expect(canEnter(r, true)).toBe(false);
  });
  it('alerts open in the right room; unknown types default to the front door; bad layout types become 2 BHK', () => {
    expect(roomForAlert('fireAlert')).toBe('kitchen');
    expect(roomForAlert('leakAlert')).toBe('bathroom');
    expect(roomForAlert('sosAlert')).toBe('living');
    expect(parseType('3bhk')).toBe('3bhk');
    expect(parseType('hack')).toBe('2bhk');
  });
});

describe('pins', () => {
  it('show the board values, and never invent one', () => {
    const v = (c: Current) => Object.fromEntries(pinViews(PLANS['2bhk'], c).map((p) => [p.kind, p]));
    const ok = v(live({}));
    expect(ok.fire.value).toBe('No fire detected'); expect(ok.fire.tone).toBe('ok'); expect(ok.fire.alarm).toBe(false);
    expect(ok.water.value).toBe('2.5 L/min'); expect(ok.clarity.value).toBe('3.1 V'); expect(ok.power.value).toBe('450 W');
    const fire = v(live({ fireDetected: true }));
    expect(fire.fire.alarm).toBe(true); expect(fire.fire.tone).toBe('bad');
    const none = v(NONE);
    for (const k of ['fire', 'water', 'clarity', 'power']) { expect(none[k].value).toBe('--'); expect(none[k].tone).toBe('muted'); expect(none[k].alarm).toBe(false); }
    const unknownFire = v(live({ fireDetected: null }));
    expect(unknownFire.fire.value).toBe('--'); expect(unknownFire.fire.tone).toBe('muted');
  });
  it('a stale board reads Sensor offline everywhere, even for fire', () => {
    const pins = pinViews(PLANS['1bhk'], STALE);
    expect(pins.every((p) => p.value === 'Sensor offline' && !p.alarm)).toBe(true);
  });
});
