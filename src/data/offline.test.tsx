import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OfflineBanner } from '../components/OfflineBanner';
import { commitOfflineSafe, onSyncProblem } from './service';

vi.mock('../firebase/config', () => ({ getFirebase: () => ({}), firebaseConfigured: true, useEmulator: false }));
let online = true;
vi.mock('./NoticesProvider', () => ({ useOnline: () => online }));

const setNavigatorOnline = (v: boolean) => Object.defineProperty(navigator, 'onLine', { value: v, configurable: true });
afterEach(() => { setNavigatorOnline(true); vi.useRealTimers(); });

describe('commitOfflineSafe', () => {
  it('waits for the server when online', async () => {
    setNavigatorOnline(true);
    let resolve!: () => void;
    const commit = vi.fn(() => new Promise<void>((r) => { resolve = r; }));
    let done = false;
    const p = commitOfflineSafe({ commit }, 'x').then(() => { done = true; });
    await Promise.resolve();
    expect(done).toBe(false);
    resolve();
    await p;
    expect(done).toBe(true);
  });
  it('does not hang when offline: the write stays queued on the device', async () => {
    setNavigatorOnline(false);
    const commit = vi.fn(() => new Promise<void>(() => {})); // never settles while offline
    await expect(commitOfflineSafe({ commit }, 'x')).resolves.toBeUndefined();
    expect(commit).toHaveBeenCalledTimes(1);
  });
  it('tells the person if a queued write is refused after reconnecting', async () => {
    setNavigatorOnline(false);
    const seen: string[] = [];
    const off = onSyncProblem((m) => seen.push(m));
    const commit = vi.fn(() => Promise.reject({ code: 'permission-denied' }));
    await commitOfflineSafe({ commit }, 'Your complaint "Lift" could not be sent');
    await Promise.resolve(); await Promise.resolve();
    expect(seen[0]).toMatch(/could not be sent: you are not allowed/);
    off();
  });
  it('online errors are thrown to the caller, not swallowed', async () => {
    setNavigatorOnline(true);
    await expect(commitOfflineSafe({ commit: () => Promise.reject(new Error('boom')) }, 'x')).rejects.toThrow('boom');
  });
});

describe('offline banner', () => {
  beforeEach(() => { vi.useFakeTimers(); online = true; });
  it('stays hidden while online', () => {
    render(<OfflineBanner />);
    act(() => { vi.advanceTimersByTime(5000); });
    expect(screen.queryByTestId('offline-banner')).not.toBeInTheDocument();
  });
  it('appears only after being offline for a moment, and says what still works', () => {
    online = false;
    render(<OfflineBanner />);
    expect(screen.queryByTestId('offline-banner')).not.toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(1600); });
    expect(screen.getByTestId('offline-banner')).toHaveTextContent(/saved on this device/i);
  });
});
