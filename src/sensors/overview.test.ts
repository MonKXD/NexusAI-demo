import { describe, expect, it } from 'vitest';
import { summariseDevices } from './overview';

const doc = (o: Record<string, unknown> = {}) => ({ deviceId: 'd', uptimeMs: 5, demo: true, fireDetected: false, ...o });
const NOW = 1_000_000;

describe('summariseDevices', () => {
  it('counts nothing when there are no devices', () => {
    expect(summariseDevices([], NOW)).toEqual({ live: 0, offline: 0, fire: 0 });
  });
  it('counts a recent upload as live, a fire only when live and true', () => {
    const r = summariseDevices([
      { societyId: 'a', data: doc(), receivedAt: NOW - 5_000 },
      { societyId: 'b', data: doc({ fireDetected: true }), receivedAt: NOW - 1_000 },
    ], NOW);
    expect(r).toEqual({ live: 2, offline: 0, fire: 1 });
  });
  it('a stale fire reading is offline, not a fire and not safe', () => {
    const r = summariseDevices([{ societyId: 'a', data: doc({ fireDetected: true }), receivedAt: NOW - 120_000 }], NOW);
    expect(r).toEqual({ live: 0, offline: 1, fire: 0 });
  });
  it('a null fire value is not a fire', () => {
    expect(summariseDevices([{ societyId: 'a', data: doc({ fireDetected: null }), receivedAt: NOW }], NOW).fire).toBe(0);
  });
  it('ignores unreadable payloads and unstamped writes', () => {
    const r = summariseDevices([
      { societyId: 'a', data: { nonsense: true }, receivedAt: NOW },
      { societyId: 'b', data: doc(), receivedAt: null },
    ], NOW);
    expect(r).toEqual({ live: 0, offline: 0, fire: 0 });
  });
});
