import { describe, expect, it } from 'vitest';
import type { Reading } from '../sensors/types';
import { sensorHints } from './hardware';

const full: Reading = { deviceId: 'b', uptimeMs: 1, demo: false, voltage: 230, current: 1, power: 200, energy: 3, flowRate: 0, totalWater: 10, pressure: 2, tankLevel: 50, turbidityVoltage: 2, fireDetected: false };

describe('sensorHints', () => {
  it('gives no hints when everything reports or the board is not live', () => {
    expect(sensorHints(full, true)).toEqual({});
    expect(sensorHints({ ...full, tankLevel: null }, false)).toEqual({});
    expect(sensorHints(null, true)).toEqual({});
  });
  it('points at the wiring of a sensor that is silent while the board is live', () => {
    const h = sensorHints({ ...full, tankLevel: null, pressure: null }, true);
    expect(h.tankLevel).toMatch(/ultrasonic/);
    expect(h.pressure).toMatch(/pin 34/);
    expect(h.power).toBeUndefined();
  });
  it('tells a whole missing group from one missing value', () => {
    expect(sensorHints({ ...full, voltage: null, current: null, power: null, energy: null }, true).power).toMatch(/No electricity values at all/);
    expect(sensorHints({ ...full, current: null }, true).current).toMatch(/Only this value/);
  });
});
