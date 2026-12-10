import { describe, expect, it } from 'vitest';
import { CLOUD_STALE_MS, LOCAL_STALE_MS, chooseCurrent, fireView, fmt, freshness, metricText, nextSample, parseReading, type Reading, type Sample } from './types';

const R = (o: Partial<Reading> = {}): Reading => ({
  deviceId: 'D1', uptimeMs: 1000, demo: false, voltage: 230, current: 2, power: 460, energy: 1.2, flowRate: 4, totalWater: 100,
  pressure: 2.5, tankLevel: 70, turbidityVoltage: 3.9, fireDetected: false, ...o,
});
const S = (progressedAt: number, o: Partial<Reading> = {}): Sample => ({ reading: R(o), progressedAt });

describe('parseReading', () => {
  it('keeps real values and nulls', () => {
    const r = parseReading({ deviceId: 'X', uptimeMs: 5, demo: true, voltage: 231.5, current: null, fireDetected: null })!;
    expect(r.voltage).toBe(231.5);
    expect(r.current).toBeNull();
    expect(r.demo).toBe(true);
    expect(r.fireDetected).toBeNull();
  });
  it('turns missing, text, NaN and infinite values into null, never a default', () => {
    const r = parseReading({ uptimeMs: 1, voltage: '230', current: NaN, power: Infinity, tankLevel: undefined })!;
    expect([r.voltage, r.current, r.power, r.tankLevel]).toEqual([null, null, null, null]);
    expect(r.fireDetected).toBeNull();
  });
  it('treats fire as unknown unless it is exactly true or false', () => {
    expect(parseReading({ uptimeMs: 1, fireDetected: 'false' })!.fireDetected).toBeNull();
    expect(parseReading({ uptimeMs: 1, fireDetected: 0 })!.fireDetected).toBeNull();
    expect(parseReading({ uptimeMs: 1, fireDetected: true })!.fireDetected).toBe(true);
  });
  it('refuses junk and payloads without a usable uptime', () => {
    for (const bad of [null, undefined, 'x', 5, [], {}, { uptimeMs: 'a' }, { uptimeMs: -1 }, { uptimeMs: NaN }]) expect(parseReading(bad)).toBeNull();
  });
  it('is not demo unless demo is exactly true', () => {
    expect(parseReading({ uptimeMs: 1, demo: 'true' })!.demo).toBe(false);
  });
});

describe('freshness', () => {
  it('no sample means none', () => expect(freshness(null, 0, 10)).toBe('none'));
  it('is live up to the limit and offline after it', () => {
    expect(freshness(S(1000), 1000 + LOCAL_STALE_MS, LOCAL_STALE_MS)).toBe('live');
    expect(freshness(S(1000), 1001 + LOCAL_STALE_MS, LOCAL_STALE_MS)).toBe('offline');
  });
});

describe('nextSample', () => {
  it('first reading starts the clock now, or at the server time for cloud data', () => {
    expect(nextSample(null, R(), 5000).progressedAt).toBe(5000);
    expect(nextSample(null, R(), 5000, 1000).progressedAt).toBe(1000);
  });
  it('a changed uptime refreshes the clock', () => {
    const a = nextSample(null, R({ uptimeMs: 1 }), 1000);
    expect(nextSample(a, R({ uptimeMs: 2501 }), 3500).progressedAt).toBe(3500);
  });
  it('the same uptime again is stale data and does not refresh the clock', () => {
    const a = nextSample(null, R({ uptimeMs: 1 }), 1000);
    expect(nextSample(a, R({ uptimeMs: 1 }), 9000).progressedAt).toBe(1000);
  });
  it('a reboot (uptime goes down) counts as new data', () => {
    const a = nextSample(null, R({ uptimeMs: 90000 }), 1000);
    expect(nextSample(a, R({ uptimeMs: 500 }), 4000).progressedAt).toBe(4000);
  });
});

describe('chooseCurrent', () => {
  it('nothing seen', () => expect(chooseCurrent(null, null, 0)).toMatchObject({ state: 'none', reading: null }));
  it('uses live local data', () => {
    const c = chooseCurrent(S(1000), null, 2000);
    expect(c).toMatchObject({ state: 'live', source: 'local' });
    expect(c.reading?.power).toBe(460);
  });
  it('prefers the freshest of two live sources', () => {
    expect(chooseCurrent(S(1000), S(5000), 6000).source).toBe('cloud');
    expect(chooseCurrent(S(5500), S(5000), 6000).source).toBe('local');
  });
  it('local going stale falls back to live cloud data', () => {
    expect(chooseCurrent(S(0), S(20_000), 20_000 + LOCAL_STALE_MS + 1).source).toBe('cloud');
  });
  it('stale data is offline and exposes no reading', () => {
    const c = chooseCurrent(S(0), null, LOCAL_STALE_MS + 1);
    expect(c).toMatchObject({ state: 'offline', reading: null, source: null, lastSeen: 0 });
  });
  it('the cloud copy tolerates its slower upload rhythm', () => {
    expect(chooseCurrent(null, S(0), CLOUD_STALE_MS).state).toBe('live');
    expect(chooseCurrent(null, S(0), CLOUD_STALE_MS + 1).state).toBe('offline');
  });
});

describe('what the person is shown', () => {
  const live = (o: Partial<Reading>) => chooseCurrent(S(0, o), null, 1);
  it('fire: only a current "false" reads as no fire', () => {
    expect(fireView(live({ fireDetected: false }))).toMatchObject({ label: 'No fire detected', tone: 'ok' });
  });
  it('fire: null reads as "--", never as safe', () => {
    expect(fireView(live({ fireDetected: null }))).toMatchObject({ label: '--', tone: 'none' });
  });
  it('fire: no data at all reads as "--"', () => expect(fireView(chooseCurrent(null, null, 0)).label).toBe('--'));
  it('fire: stale data says Sensor offline, never safe', () => {
    const v = fireView(chooseCurrent(S(0, { fireDetected: false }), null, 999_999));
    expect(v).toMatchObject({ label: 'Sensor offline', tone: 'offline' });
  });
  it('fire: true is an alarm', () => expect(fireView(live({ fireDetected: true })).tone).toBe('alarm'));
  it('numbers: null is "--" and a real zero is shown as 0', () => {
    expect(fmt(null)).toBe('--');
    expect(fmt(undefined)).toBe('--');
    expect(fmt(0, 1, 'W')).toBe('0 W');
    expect(fmt(12.345, 1, 'V')).toBe('12.3 V');
  });
  it('metrics: offline hides numbers, null shows "--"', () => {
    const off = chooseCurrent(S(0), null, 999_999);
    expect(metricText(off, (r) => r.power, 0, 'W', 'Power').text).toBe('Sensor offline');
    expect(metricText(live({ power: null }), (r) => r.power, 0, 'W', 'Power')).toEqual({ text: '--', aria: 'Power: no reading' });
    expect(metricText(live({ power: 560 }), (r) => r.power, 0, 'W', 'Power').text).toBe('560 W');
  });
});
