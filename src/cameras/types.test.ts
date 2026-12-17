import { describe, expect, it } from 'vitest';
import { cameraOnline, cleanCode, isCode, isStale, newCode, offlineCameraAlert, ONLINE_MS, STALE_CALL_MS, type Camera } from './types';

describe('pairing codes', () => {
  it('are six digits and keep leading zeros', () => {
    expect(newCode(() => new Uint32Array([42]))).toBe('000042');
    expect(newCode(() => new Uint32Array([123456]))).toBe('123456');
    for (let i = 0; i < 50; i++) expect(isCode(newCode())).toBe(true);
  });
  it('skip values that would bias the digits', () => {
    const seq = [4_294_967_295, 7];
    expect(newCode(() => new Uint32Array([seq.shift()!]))).toBe('000007');
  });
  it('are cleaned and checked', () => {
    expect(cleanCode(' 12 34-56 789')).toBe('123456');
    expect(isCode('12345')).toBe(false);
    expect(isCode('1234567')).toBe(false);
    expect(isCode('12a456')).toBe(false);
  });
});
describe('isStale', () => {
  it('is true only for a known old call', () => {
    expect(isStale(null, 1e12)).toBe(false);
    expect(isStale(1e12 - STALE_CALL_MS, 1e12)).toBe(false);
    expect(isStale(1e12 - STALE_CALL_MS - 1, 1e12)).toBe(true);
  });
});

const cam = (o: Partial<Camera> = {}): Camera => ({ id: 'c', name: 'Gate', location: '', cameraUid: 'u', pairCode: '', lastSeen: null, ...o });
describe('camera status', () => {
  const now = 1e12;
  it('is online only with a paired phone and a recent sign of life', () => {
    expect(cameraOnline(cam({ lastSeen: now - 1000 }), now)).toBe(true);
    expect(cameraOnline(cam({ lastSeen: now - ONLINE_MS - 1 }), now)).toBe(false);
    expect(cameraOnline(cam({ lastSeen: null }), now)).toBe(false);
    expect(cameraOnline(cam({ cameraUid: '', lastSeen: now }), now)).toBe(false);
  });
  it('raises one notice for cameras that were sending and went quiet, not for stopped, unpaired or never-started ones', () => {
    const quiet = cam({ lastSeen: now - 20 * 60_000 });
    expect(offlineCameraAlert([quiet], now)).toMatchObject({ kind: 'cameraOffline', type: 'cameraAlert', title: 'A camera is offline' });
    expect(offlineCameraAlert([quiet, cam({ id: 'd', name: 'Lobby', lastSeen: now - 30 * 60_000 })], now)?.title).toBe('2 cameras are offline');
    expect(offlineCameraAlert([cam({ lastSeen: null }), cam({ cameraUid: '', lastSeen: now - 99 * 60_000 }), cam({ lastSeen: now - 1000 })], now)).toBeNull();
  });
});

import { snapshotName } from './snapshot';
describe('snapshotName', () => {
  it('makes a safe file name', () => {
    expect(snapshotName('Main gate / Block A!', new Date(2030, 0, 2, 14, 5, 9))).toBe('camera-main-gate-block-a-20300102-140509.png');
    expect(snapshotName('???', new Date(2030, 11, 31, 0, 0, 0))).toBe('camera-camera-20301231-000000.png');
  });
});
