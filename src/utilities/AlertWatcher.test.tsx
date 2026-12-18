import { render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Reading } from '../sensors/types';

const raise = vi.fn();
let limit: number | null = null;
let tankLow: number | null = null;
let boards: unknown[] = [];
let cameras: unknown[] = [];
let history: unknown[] = [];
let sensors: unknown = null;
let role = 'resident';
vi.mock('./service', () => ({ raiseAlert: (...a: unknown[]) => raise(...a), watchLimits: (_m: unknown, cb: (l: unknown) => void) => { cb({ powerLimitW: limit, tankLowPct: tankLow, tankFullPct: null, dropPoints: 15, nightFlowLpm: 0.5, quietStart: 0, quietEnd: 5 }); return () => {}; }, watchBoards: (_m: unknown, cb: (b: unknown[]) => void) => { cb(boards); return () => {}; }, watchHistory: (_m: unknown, _h: number, cb: (h: unknown[]) => void) => { cb(history); return () => {}; } }));
vi.mock('../cameras/service', () => ({ watchCameras: (_m: unknown, cb: (b: unknown[]) => void) => { cb(cameras); return () => {}; } }));
vi.mock('../sensors/SensorProvider', () => ({ useSensors: () => sensors }));
vi.mock('../auth/AuthProvider', () => ({ useAuthOptional: () => ({ state: { phase: 'in', profile: { uid: 'u1', societyId: 's1', status: 'active', role } } }) }));
import { AlertWatcher } from './AlertWatcher';

const rd = (o: Partial<Reading> = {}): Reading => ({ deviceId: 'd', uptimeMs: 1, demo: false, voltage: null, current: null, power: null, energy: null, flowRate: null, totalWater: null, pressure: null, tankLevel: null, turbidityVoltage: null, fireDetected: false, ...o });
const live = (reading: Reading, lastSeen: number) => ({ state: 'live', reading, lastSeen, source: 'cloud' });

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2030-01-02T14:00:00')); raise.mockClear(); limit = null; tankLow = null; boards = []; cameras = []; history = []; role = 'resident'; });
afterEach(() => vi.useRealTimers());

function feed(levels: (Partial<Reading>)[], gapMs: number, demo = false) {
  const { rerender } = render(<AlertWatcher />);
  for (const l of levels) {
    sensors = live(rd({ ...l, demo }), Date.now());
    rerender(<AlertWatcher />);
    vi.setSystemTime(Date.now() + gapMs);
  }
}

describe('AlertWatcher', () => {
  it('raises one leak alert when live readings show the tank falling fast, and only once an hour', () => {
    feed([{ tankLevel: 80 }, { tankLevel: 75 }, { tankLevel: 70 }, { tankLevel: 65 }, { tankLevel: 60 }, { tankLevel: 55 }], 120_000);
    expect(raise).toHaveBeenCalledTimes(1);
    expect(raise.mock.calls[0][1]).toMatchObject({ kind: 'tankDrop', type: 'leakAlert' });
  });
  it('raises a power alert after three readings over the limit set by the admin', () => {
    limit = 3000;
    feed([{ power: 3500 }, { power: 3600 }, { power: 3700 }], 15_000);
    expect(raise).toHaveBeenCalledTimes(1);
    expect(raise.mock.calls[0][1]).toMatchObject({ kind: 'powerLimit', type: 'powerAlert' });
  });
  it('stays silent for DEMO readings, a stable tank, no limit, or no live reading', () => {
    feed([{ tankLevel: 80 }, { tankLevel: 60 }, { tankLevel: 40 }, { tankLevel: 20 }, { tankLevel: 10 }, { tankLevel: 5 }], 120_000, true);
    feed([{ tankLevel: 80 }, { tankLevel: 80 }, { tankLevel: 79 }, { tankLevel: 79 }, { tankLevel: 79 }, { tankLevel: 78 }], 120_000);
    feed([{ power: 9000 }, { power: 9000 }, { power: 9000 }], 15_000);
    sensors = { state: 'offline', reading: null, lastSeen: Date.now() };
    render(<AlertWatcher />);
    expect(raise).not.toHaveBeenCalled();
  });
  it('does nothing for a visitor', () => {
    role = 'visitor';
    feed([{ tankLevel: 80 }, { tankLevel: 75 }, { tankLevel: 70 }, { tankLevel: 65 }, { tankLevel: 60 }, { tankLevel: 55 }], 120_000);
    expect(raise).not.toHaveBeenCalled();
  });
  it('raises a tank low alert at the level the admin set', () => {
    tankLow = 20;
    feed([{ tankLevel: 18 }, { tankLevel: 17 }, { tankLevel: 16 }], 15_000);
    expect(raise.mock.calls.map((c) => c[1].kind)).toEqual(['tankLow']);
  });
  it('the admin\'s app tells about a board that went quiet; a resident\'s app does not', () => {
    boards = [{ id: 'b1', label: 'Tank room', lastSeen: Date.now() - 20 * 60_000, demo: false, retired: false }];
    role = 'societyAdmin';
    render(<AlertWatcher />);
    expect(raise).toHaveBeenCalledTimes(1);
    expect(raise.mock.calls[0][1]).toMatchObject({ kind: 'boardOffline', type: 'deviceAlert' });
    raise.mockClear(); role = 'resident';
    render(<AlertWatcher />);
    expect(raise).not.toHaveBeenCalled();
  });
  it('does not mention hidden, demo or never-reported boards', () => {
    boards = [{ id: 'b1', label: 'A', lastSeen: Date.now() - 20 * 60_000, demo: false, retired: true }, { id: 'b2', label: 'B', lastSeen: Date.now() - 20 * 60_000, demo: true, retired: false }, { id: 'b3', label: 'C', lastSeen: null, demo: false, retired: false }];
    role = 'facility';
    render(<AlertWatcher />);
    expect(raise).not.toHaveBeenCalled();
  });
  it('the admin\'s app tells about a camera phone that went quiet, once; a resident\'s app does not', () => {
    cameras = [{ id: 'c1', name: 'Main gate', location: '', cameraUid: 'u9', pairCode: '', lastSeen: Date.now() - 20 * 60_000 }];
    role = 'societyAdmin';
    render(<AlertWatcher />);
    expect(raise).toHaveBeenCalledTimes(1);
    expect(raise.mock.calls[0][1]).toMatchObject({ kind: 'cameraOffline', type: 'cameraAlert' });
    raise.mockClear(); role = 'resident';
    render(<AlertWatcher />);
    expect(raise).not.toHaveBeenCalled();
  });

  it("the admin's app warns that the tank may run low soon, from a falling real history; a resident's app and demo history do not", () => {
    const fall = (demo: boolean) => Array.from({ length: 8 }, (_, i) => ({ t: Date.now() - (7 - i) * 900_000, power: null, energy: null, totalWater: null, tankLevel: 60 - i * 2.5, flowRate: null, demo }));
    tankLow = 40;
    role = 'resident'; history = fall(false);
    const a = render(<AlertWatcher />); a.unmount();
    expect(raise).not.toHaveBeenCalled();
    role = 'societyAdmin'; history = fall(true);
    const b = render(<AlertWatcher />); b.unmount();
    expect(raise).not.toHaveBeenCalled();
    history = fall(false);
    render(<AlertWatcher />);
    expect(raise).toHaveBeenCalledTimes(1);
    expect(raise.mock.calls[0][1]).toMatchObject({ kind: 'tankSoon', type: 'tankSoon' });
  });
});
