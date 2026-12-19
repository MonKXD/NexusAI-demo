import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const plist = readFileSync('ios/App/App/Info.plist', 'utf8');

describe('iOS permissions and network rules', () => {
  it('explains why the camera, the photo picker and the local network are used', () => {
    for (const key of ['NSCameraUsageDescription', 'NSPhotoLibraryUsageDescription', 'NSLocalNetworkUsageDescription']) {
      expect(plist, key).toMatch(new RegExp(`<key>${key}</key>\\s*<string>[^<]{20,}</string>`));
    }
  });
  it('allows plain http only on the local network, never everywhere', () => {
    expect(plist).toMatch(/<key>NSAllowsLocalNetworking<\/key>\s*<true\/>/);
    expect(plist).not.toContain('NSAllowsArbitraryLoads');
  });
  it('asks for no microphone, location, contacts or background modes (none are used)', () => {
    for (const key of ['NSMicrophoneUsageDescription', 'NSLocationWhenInUseUsageDescription', 'NSContactsUsageDescription', 'UIBackgroundModes']) expect(plist).not.toContain(key);
  });
  it('uses the same app id as Android', () => {
    expect(readFileSync('ios/App/App.xcodeproj/project.pbxproj', 'utf8')).toContain('PRODUCT_BUNDLE_IDENTIFIER = app.nexusai.society;');
  });
});
