import { afterEach, describe, expect, it, vi } from 'vitest';
import { FIRE_ROLES, FIRE_SLOT_MS, FIRE_TEXT, fireDocId } from './fire';
import { pushConfigured } from './config';
import { pushSupport } from './subscribe';
import { sendPush } from './send';

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe('fire notice ids', () => {
  it('give one id per role per 10 minutes', () => {
    const t = 1_700_000_000_000;
    expect(fireDocId('guard', t)).toBe(fireDocId('guard', t + 1000));
    expect(fireDocId('guard', t)).not.toBe(fireDocId('guard', t + FIRE_SLOT_MS));
    expect(fireDocId('guard', t)).not.toBe(fireDocId('resident', t));
    expect(fireDocId('guard', t)).toMatch(/^fireAlert_guard_\d+$/);
  });
  it('reach the six roles that live in a society, never visitors or devices', () => {
    expect([...FIRE_ROLES].sort()).toEqual(['accountant', 'facility', 'guard', 'maintenance', 'resident', 'societyAdmin']);
  });
  it('says fire now, in plain English, and is not claimed to be certified', () => {
    expect(FIRE_TEXT.title).toBe('FIRE DETECTED');
    expect(FIRE_TEXT.body).toMatch(/101/);
    expect(FIRE_TEXT.body).toMatch(/not a certified alarm/i);
  });
});

describe('phone alert availability', () => {
  it('is "not set up" until both public values exist', () => {
    expect(pushConfigured()).toBe(false);
    expect(pushSupport()).toBe('not-set-up');
    vi.stubEnv('VITE_PUSH_WORKER_URL', 'http://insecure.example');
    vi.stubEnv('VITE_VAPID_PUBLIC_KEY', 'B'.repeat(87));
    expect(pushConfigured()).toBe(false); // must be https
    vi.stubEnv('VITE_PUSH_WORKER_URL', 'https://nexus-push.example.workers.dev/');
    expect(pushConfigured()).toBe(true);
  });
  it('asks the iPhone user to add the app to the home screen first', () => {
    vi.stubEnv('VITE_PUSH_WORKER_URL', 'https://w.example');
    vi.stubEnv('VITE_VAPID_PUBLIC_KEY', 'B'.repeat(87));
    vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)', platform: 'iPhone', maxTouchPoints: 5 });
    expect(pushSupport()).toBe('install-first');
  });
  it('says the installed apps cannot do it', () => {
    vi.stubEnv('VITE_PUSH_WORKER_URL', 'https://w.example');
    vi.stubEnv('VITE_VAPID_PUBLIC_KEY', 'B'.repeat(87));
    vi.stubGlobal('Capacitor', undefined);
    (window as unknown as { Capacitor: unknown }).Capacitor = { isNativePlatform: () => true };
    expect(pushSupport()).toBe('app');
    delete (window as unknown as { Capacitor?: unknown }).Capacitor;
  });
});

describe('sendPush', () => {
  it('does nothing and calls nothing when the sender is not set up', async () => {
    const f = vi.fn(); vi.stubGlobal('fetch', f);
    await sendPush('s1', 'n1');
    expect(f).not.toHaveBeenCalled();
  });
});
