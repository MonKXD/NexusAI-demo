import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const { labels } = createRequire(import.meta.url)('../../electron/platform.cjs') as { labels: (p: string) => { where: string; startLabel: string; trayIconSize: number; template: boolean; canBalloon: boolean } };

describe('desktop words per platform', () => {
  it('uses Windows words and a Windows balloon on win32', () => {
    expect(labels('win32')).toMatchObject({ startLabel: 'Start with Windows', canBalloon: true, template: false });
    expect(labels('win32').where).toMatch(/tray/);
  });
  it('uses Mac words, a small template icon and a normal notification on darwin', () => {
    const m = labels('darwin');
    expect(m).toMatchObject({ startLabel: 'Start at login', canBalloon: false, template: true, trayIconSize: 18 });
    expect(m.where).toMatch(/menu bar/);
  });
});
