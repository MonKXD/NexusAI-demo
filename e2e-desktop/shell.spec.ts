import { _electron as electron, expect, test } from '@playwright/test';

test('the desktop shell opens the app, reads the local board, refuses the internet, and hides to the tray', async () => {
  const app = await electron.launch({ args: ['.', ...(process.platform === 'linux' ? ['--no-sandbox'] : [])] });
  const page = await app.firstWindow();
  await page.waitForLoadState('domcontentloaded');

  expect(page.url()).toMatch(/^app:\/\/app\//);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 20_000 });

  // The page gets only the small bridge, no Node.
  expect(await page.evaluate(() => Object.keys((window as any).nexusDesktop).sort())).toEqual(['fetchReadings', 'raiseWindow']);
  expect(await page.evaluate(() => typeof (window as any).require)).toBe('undefined');

  // Local board: allowed. Internet and odd addresses: refused.
  const ok = await page.evaluate(() => (window as any).nexusDesktop.fetchReadings('http://127.0.0.1:8095/readings'));
  expect(ok).toMatchObject({ demo: true });
  expect(await page.evaluate(() => (window as any).nexusDesktop.fetchReadings('http://example.com/readings'))).toBeNull();
  expect(await page.evaluate(() => (window as any).nexusDesktop.fetchReadings('file:///etc/passwd'))).toBeNull();

  // Unknown routes still load the app (single page app fallback), and path tricks do not escape the app folder.
  const code = await page.evaluate(async () => (await fetch('app://app/..%2f..%2fpackage.json')).status);
  expect([404, 200]).toContain(code);
  expect(await page.evaluate(async () => (await (await fetch('app://app/..%2f..%2fpackage.json')).text()).includes('"electron-builder"'))).toBe(false);

  // Closing the window hides it; the app keeps running.
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close());
  const state = await app.evaluate(({ BrowserWindow }) => ({ n: BrowserWindow.getAllWindows().length, visible: BrowserWindow.getAllWindows()[0].isVisible() }));
  expect(state).toEqual({ n: 1, visible: false });
  await app.evaluate(({ app: a }) => { a.exit(0); });
});
