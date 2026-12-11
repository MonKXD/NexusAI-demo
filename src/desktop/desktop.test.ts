import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { pollOnce } from '../sensors/SensorProvider';

const { isAllowedSensorUrl } = createRequire(import.meta.url)('../../electron/local-address.cjs') as { isAllowedSensorUrl: (u: string) => boolean };

describe('desktop shell: which addresses the page may read', () => {
  it.each(['http://192.168.4.1/readings', 'http://192.168.1.50/readings', 'http://10.0.0.7:8080/readings', 'http://172.16.3.2/readings', 'http://localhost:8080/readings', 'http://127.0.0.1:8080/readings'])('allows %s', (u) => {
    expect(isAllowedSensorUrl(u)).toBe(true);
  });
  it.each([
    'http://example.com/readings', 'https://192.168.4.1/readings', 'http://8.8.8.8/readings', 'http://172.32.0.1/', 'http://192.169.0.1/',
    'http://user:pw@192.168.4.1/', 'http://192.168.4.1.evil.com/', 'http://999.168.4.1/', 'file:///etc/passwd', 'not a url', '',
  ])('refuses %s', (u) => {
    expect(isAllowedSensorUrl(u)).toBe(false);
  });
});

describe('desktop shell: safe window settings', () => {
  const main = readFileSync('electron/main.cjs', 'utf8');
  it('keeps the page sandboxed and cut off from Node', () => {
    expect(main).toMatch(/contextIsolation: true/);
    expect(main).toMatch(/nodeIntegration: false/);
    expect(main).toMatch(/sandbox: true/);
    expect(main).not.toMatch(/webSecurity: false/);
  });
  it('closing hides to the tray instead of quitting', () => {
    expect(main).toMatch(/e\.preventDefault\(\);[^\n]*\n\s*win\.hide\(\)/);
  });
});

describe('reading sensors through the desktop shell', () => {
  afterEach(() => { delete window.nexusDesktop; vi.unstubAllGlobals(); });
  it('uses the shell instead of fetch when it exists', async () => {
    const fetchReadings = vi.fn().mockResolvedValue({ deviceId: 'd', uptimeMs: 5, demo: true, fireDetected: false });
    window.nexusDesktop = { fetchReadings, raiseWindow: vi.fn() };
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const r = await pollOnce('http://192.168.4.1/readings');
    expect(fetchReadings).toHaveBeenCalledWith('http://192.168.4.1/readings');
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(r?.fireDetected).toBe(false);
  });
  it('a refused or failed read is "no new reading", never made-up data', async () => {
    window.nexusDesktop = { fetchReadings: vi.fn().mockResolvedValue(null), raiseWindow: vi.fn() };
    expect(await pollOnce('http://example.com/')).toBeNull();
  });
});
