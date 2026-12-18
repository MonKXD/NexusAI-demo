import { expect, test, type Browser } from '@playwright/test';
import { signInOk } from './helpers';
import { writeDoc } from './seed';

async function as(browser: Browser, key: string) {
  const ctx = await browser.newContext({ permissions: ['camera'] });
  const page = await ctx.newPage();
  await signInOk(page, key);
  return { ctx, page };
}

test.describe('cameras (live video between two browsers, fake camera)', () => {
  test('the admin adds and pairs a camera, a phone shares, a guard watches live, and the code works once', async ({ browser }, info) => {
    const name = `Gate ${info.project.name} ${Date.now()}`;
    const a = await as(browser, 'admin1');
    await a.page.goto('/cameras');
    await a.page.getByLabel('Camera name').fill(name);
    await a.page.getByRole('button', { name: 'Add camera' }).click();
    const card = a.page.getByRole('listitem', { name: `Camera ${name}` });
    await expect(card).toBeVisible();
    await expect(card.getByRole('button', { name: 'Watch live' })).toBeDisabled();
    await card.getByRole('button', { name: 'New pairing code' }).click();
    const code = (await card.locator('.pass-code').innerText()).trim();
    expect(code).toMatch(/^\d{6}$/);

    // The phone: a wrong code is refused with plain words, the right one pairs.
    const p = await as(browser, 'resident');
    await p.page.goto('/camera-phone');
    await p.page.getByLabel('6-digit pairing code').fill('12');
    await p.page.getByRole('button', { name: 'Pair', exact: true }).click();
    await expect(p.page.getByRole('alert')).toContainText('Type the 6 digits');
    await p.page.getByLabel('6-digit pairing code').fill(code === '000000' ? '000001' : '000000');
    await p.page.getByRole('button', { name: 'Pair', exact: true }).click();
    await expect(p.page.getByRole('alert')).toContainText('wrong, already used or has expired');
    await p.page.getByLabel('6-digit pairing code').fill(code);
    await p.page.getByRole('button', { name: 'Pair', exact: true }).click();
    await expect(p.page.getByRole('heading', { name: `This phone is the camera "${name}"` })).toBeVisible();

    // The same code cannot be used by someone else.
    const other = await as(browser, 'maintenance');
    await other.page.goto('/camera-phone');
    await other.page.getByLabel('6-digit pairing code').fill(code);
    await other.page.getByRole('button', { name: 'Pair', exact: true }).click();
    await expect(other.page.getByRole('alert')).toContainText('already used');

    await p.page.getByLabel('Which camera on this phone').selectOption('user');
    await p.page.getByRole('button', { name: 'Start sharing' }).click();
    await expect(p.page.getByRole('status').filter({ hasText: 'Sharing. 0 watching now.' })).toBeVisible();

    // A guard watches live: real video frames arrive.
    const g = await as(browser, 'guard');
    await g.page.goto('/cameras');
    await g.page.getByRole('listitem', { name: `Camera ${name}` }).getByRole('button', { name: 'Watch live' }).click();
    const live = g.page.getByRole('region', { name: `Live view of ${name}` });
    await expect(live.getByRole('status')).toHaveText('Live', { timeout: 20_000 });
    await expect.poll(() => g.page.locator('video.cam-video').evaluate((v: HTMLVideoElement) => v.videoWidth), { timeout: 15_000 }).toBeGreaterThan(0);
    await expect(p.page.getByRole('status').filter({ hasText: 'Sharing. 1 watching now.' })).toBeVisible({ timeout: 15_000 });
    // Motion watch: the fake camera has a moving picture, so a high-sensitivity watch sees it and tells the watcher.
    await live.getByLabel('Motion watch').check();
    await live.getByLabel('How sensitive').selectOption('high');
    await expect(live.getByRole('alert')).toContainText('Motion seen at', { timeout: 20_000 });

    // Save a picture to this device, and go full screen.
    const dl = g.page.waitForEvent('download');
    await live.getByRole('button', { name: 'Save picture' }).click();
    expect((await dl).suggestedFilename()).toMatch(/^camera-gate-.*-\d{8}-\d{6}\.png$/);
    await live.getByRole('button', { name: 'Full screen' }).click();
    await expect.poll(() => g.page.evaluate(() => document.fullscreenElement !== null)).toBe(true);
    await live.getByRole('button', { name: 'Exit full screen' }).click();
    await expect.poll(() => g.page.evaluate(() => document.fullscreenElement !== null)).toBe(false);
    await live.getByRole('button', { name: 'Stop watching' }).click();
    await expect(p.page.getByRole('status').filter({ hasText: 'Sharing. 0 watching now.' })).toBeVisible({ timeout: 15_000 });

    // The dashboard shows every online camera by itself.
    await g.page.getByRole('button', { name: 'Dashboard: all cameras' }).click();
    const tile = g.page.getByRole('region', { name: `Live view of ${name}` });
    await expect(tile.getByRole('status').first()).toHaveText('Live', { timeout: 20_000 });
    await expect.poll(() => tile.locator('video').evaluate((v: HTMLVideoElement) => v.videoWidth), { timeout: 15_000 }).toBeGreaterThan(0);

    // The phone stops sharing: the camera shows as offline at once.
    await p.page.getByRole('button', { name: 'Stop sharing' }).click();
    const off = g.page.getByRole('region', { name: `${name} is not showing` });
    await expect(off).toBeVisible({ timeout: 20_000 });
    await expect(off.getByText('Offline')).toBeVisible();
    await a.page.reload();
    await expect(card.getByText('Offline', { exact: true })).toBeVisible();

    // The admin unpairs: the phone is told, and Watch live is off again.
    await card.getByRole('button', { name: 'Unpair phone' }).click();
    await expect(card.getByText('No phone paired')).toBeVisible();
    await expect(card.getByRole('button', { name: 'Watch live' })).toBeDisabled();
    await a.ctx.close(); await p.ctx.close(); await other.ctx.close(); await g.ctx.close();
  });

  test('a resident has no Cameras screen, and only the admin sees the add form', async ({ browser }) => {
    const r = await as(browser, 'resident');
    await r.page.goto('/cameras');
    await expect(r.page.getByRole('heading', { name: 'Cameras', level: 1 })).toHaveCount(0);
    const f = await as(browser, 'facility');
    await f.page.goto('/cameras');
    await expect(f.page.getByRole('heading', { name: 'Cameras', level: 1 })).toBeVisible();
    await expect(f.page.getByRole('form', { name: 'Add a camera' })).toHaveCount(0);
    await expect(f.page.getByRole('button', { name: 'New pairing code' })).toHaveCount(0);
    await r.ctx.close(); await f.ctx.close();
  });

  test('a camera-offline notice reaches the admin and opens the Cameras screen', async ({ browser }, info) => {
    const str = (v: string) => ({ stringValue: v });
    const title = `A camera is offline ${info.project.name}`;
    await writeDoc(`societies/s1/notifications/cam-${info.project.name}-${Date.now()}`, { audience: str('role:societyAdmin'), type: str('cameraAlert'), title: str(title), body: str('Test notice'), complaintId: str(''), by: str('seed'), readBy: { arrayValue: {} }, createdAt: { timestampValue: new Date().toISOString() } });
    const a = await as(browser, 'admin1');
    await a.page.getByRole('navigation').getByRole('link', { name: /^Alerts/ }).click();
    await a.page.getByRole('link', { name: new RegExp(title) }).first().click();
    await expect(a.page).toHaveURL(/\/cameras$/);
    await a.ctx.close();
  });
});
