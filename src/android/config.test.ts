import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const xml = readFileSync('android/app/src/main/res/xml/network_security_config.xml', 'utf8').replace(/<!--[\s\S]*?-->/g, '');
const manifest = readFileSync('android/app/src/main/AndroidManifest.xml', 'utf8');

describe('Android network rules', () => {
  it('blocks plain http by default', () => {
    expect(xml).toMatch(/<base-config cleartextTrafficPermitted="false"/);
  });
  it('allows plain http only to the sensor hotspot address and localhost', () => {
    const domains = [...xml.matchAll(/<domain[^>]*>([^<]+)<\/domain>/g)].map((m) => m[1]);
    expect(domains.sort()).toEqual(['192.168.4.1', 'localhost']);
  });
  it('uses the rules file and does not turn cleartext on app-wide', () => {
    expect(manifest).toContain('android:networkSecurityConfig="@xml/network_security_config"');
    expect(manifest).not.toContain('usesCleartextTraffic="true"');
  });
  it('does not let Android back up app data (it holds the signed-in session)', () => {
    expect(manifest).toContain('android:allowBackup="false"');
  });
});
