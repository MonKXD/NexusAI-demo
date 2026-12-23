import { expect, test, type Browser, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';
import { signInOk } from './helpers';

async function as(browser: Browser, key: string): Promise<Page> {
  const p = await (await browser.newContext()).newPage();
  await signInOk(p, key);
  return p;
}
async function open3d(p: Page) {
  await p.goto('/twin');
  await expect(p.locator('.twin-canvas[data-ready="true"]')).toBeAttached({ timeout: 30_000 });
}
const photoPanel = (p: Page) => p.getByRole('region', { name: 'Photo mode' });
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

test.describe('Photo mode (Phase 41)', () => {
  test('hides the controls, picks a camera and the time of day, saves a PNG, and Escape leaves', async ({ browser }) => {
    test.setTimeout(100_000);
    const p = await as(browser, 'admin1');
    await open3d(p);
    await expect(p.getByRole('heading', { name: '3D view', level: 1 })).toBeVisible();
    await p.getByRole('button', { name: 'Photo mode' }).click();
    const panel = photoPanel(p);
    await expect(panel).toBeVisible();
    await expect(panel.getByText('Pictures and videos are saved on this device only; nothing is uploaded.', { exact: false })).toBeVisible();
    // the screen controls are gone
    await expect(p.getByRole('heading', { name: '3D view', level: 1 })).toBeHidden();
    await expect(p.getByRole('tablist', { name: 'Views' })).toBeHidden();
    // a camera, then the time of day
    await panel.getByLabel('Camera', { exact: true }).selectOption({ label: 'A-101 (floor 1)' });
    await panel.getByLabel('Time of day').selectOption('night');
    await expect(p.locator('.twin-stage.night')).toBeVisible();
    // no red alert ring on a photo camera
    expect(await p.evaluate('window.__twin.pulsing')).toBe(false);
    await panel.getByLabel('Picture size').selectOption({ label: 'Screen size (1x)' });
    const dl = p.waitForEvent('download');
    await panel.getByRole('button', { name: 'Save picture (PNG)' }).click();
    const file = await dl;
    expect(file.suggestedFilename()).toMatch(/^nexus-3d-\d{8}-\d{6}\.png$/);
    const bytes = readFileSync((await file.path())!);
    expect([...bytes.subarray(0, 8)]).toEqual(PNG);
    expect(bytes.length).toBeGreaterThan(2000);
    await expect(panel.getByRole('status')).toContainText(/Picture saved: nexus-3d-.*\.png \(\d+ × \d+\)\./);
    // the window is as large as the screen asked for (1x)
    const dim = await p.evaluate(() => { const c = document.querySelector('.twin-canvas')!; return [c.clientWidth, c.clientHeight]; });
    const m = (await panel.getByRole('status').textContent())!.match(/\((\d+) × (\d+)\)/)!;
    expect(Math.abs(Number(m[1]) - dim[0])).toBeLessThanOrEqual(1);
    expect(Math.abs(Number(m[2]) - dim[1])).toBeLessThanOrEqual(1);
    // the camera moved and the screen is back to normal after the picture
    await expect(p.locator('.twin-canvas canvas')).toBeVisible();
    await p.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    await expect(p.getByRole('heading', { name: '3D view', level: 1 })).toBeVisible();
  });

  test('a bigger size is cut down to what the device can draw, and the largest keeps the shape', async ({ browser }) => {
    test.setTimeout(100_000);
    const p = await as(browser, 'resident');
    await open3d(p);
    await p.getByRole('button', { name: 'Photo mode' }).click();
    const panel = photoPanel(p);
    await panel.getByLabel('Picture size').selectOption({ label: 'Largest (up to 4096 px wide)' });
    const dl = p.waitForEvent('download');
    await panel.getByRole('button', { name: 'Save picture (PNG)' }).click();
    const file = await dl;
    const bytes = readFileSync((await file.path())!);
    expect([...bytes.subarray(0, 8)]).toEqual(PNG);
    const w = bytes.readUInt32BE(16), h = bytes.readUInt32BE(20);
    expect(Math.max(w, h)).toBeLessThanOrEqual(4096);
    expect(w).toBeGreaterThan(800);
    const dim = await p.evaluate(() => { const c = document.querySelector('.twin-canvas')!; return c.clientWidth / c.clientHeight; });
    expect(Math.abs(w / h - dim)).toBeLessThan(0.02);
  });

  test('the label option burns a banner into the picture, and a plain picture has none', async ({ browser }) => {
    test.setTimeout(100_000);
    const p = await as(browser, 'resident');
    await open3d(p);
    await p.getByRole('button', { name: 'Photo mode' }).click();
    const panel = photoPanel(p);
    await panel.getByLabel('Picture size').selectOption({ label: 'Screen size (1x)' });
    const save = async () => { const d = p.waitForEvent('download'); await panel.getByRole('button', { name: 'Save picture (PNG)' }).click(); return readFileSync((await (await d).path())!); };
    const plain = await save();
    await panel.getByLabel('Add a small "model, not a photo" label to the picture').check();
    const marked = await save();
    expect([...marked.subarray(0, 8)]).toEqual(PNG);
    expect(marked.readUInt32BE(16)).toBe(plain.readUInt32BE(16));
    expect(marked.readUInt32BE(20)).toBe(plain.readUInt32BE(20));
    expect(marked.equals(plain)).toBe(false);
    // no Share button here (no Share sheet in this browser) - nothing broken
    await expect(panel.getByRole('button', { name: 'Share the last picture' })).toHaveCount(await p.evaluate(() => (typeof navigator.share === 'function' && !!navigator.canShare) ? 1 : 0));
  });

  test('only the admin can save camera paths; they stay on the device and survive a reload', async ({ browser }) => {
    test.setTimeout(100_000);
    const res = await as(browser, 'resident');
    await open3d(res);
    await res.getByRole('button', { name: 'Photo mode' }).click();
    await expect(photoPanel(res).getByText('Camera paths on this device')).toBeHidden();
    await expect(photoPanel(res).getByRole('button', { name: 'Record fly-through' })).toBeVisible(); // everyone can record the built-in path

    const p = await as(browser, 'admin1');
    await open3d(p);
    await p.getByRole('button', { name: 'Photo mode' }).click();
    const panel = photoPanel(p);
    await panel.getByText('Camera paths on this device').click();
    await panel.getByRole('button', { name: 'Save path' }).click();
    await expect(panel.getByRole('status')).toHaveText('Give the path a name.');
    await panel.getByLabel('Path name').fill('Front walk');
    await panel.getByRole('button', { name: 'Save path' }).click();
    await expect(panel.getByRole('status')).toHaveText('Add at least 2 camera points.');
    const add = panel.getByRole('button', { name: 'Add this view as a point' });
    await panel.getByLabel('Camera', { exact: true }).selectOption({ label: 'Whole society' });
    const before = await p.evaluate('window.__twin.getView()') as { pos: number[] };
    await add.click();
    await panel.getByLabel('Camera', { exact: true }).selectOption({ label: 'A-101 (floor 1)' });
    await expect.poll(async () => ((await p.evaluate('window.__twin.getView()')) as { pos: number[] }).pos[2]).not.toBe(before.pos[2]);
    await add.click();
    await expect(panel.getByText('Points so far: 2')).toBeVisible();
    await panel.getByLabel('Length in seconds').selectOption('6');
    await panel.getByRole('button', { name: 'Save path' }).click();
    await expect(panel.getByRole('status')).toHaveText('Path saved on this device.');
    await expect(panel.getByText('Front walk · 2 points')).toBeVisible();
    // a path with the same name is refused
    await add.click(); await add.click();
    await panel.getByLabel('Path name').fill('front walk');
    await panel.getByRole('button', { name: 'Save path' }).click();
    await expect(panel.getByRole('status')).toHaveText('A path with that name already exists.');
    // its first and last frames are camera choices, and going to the start puts the camera back
    await panel.getByLabel('Camera', { exact: true }).selectOption({ label: 'Path Front walk, start' });
    await expect.poll(async () => ((await p.evaluate('window.__twin.getView()')) as { pos: number[] }).pos[2]).toBeCloseTo(before.pos[2], 1);
    // reload: still there, in the camera choices and the path list
    await p.reload();
    await expect(p.locator('.twin-canvas[data-ready="true"]')).toBeAttached({ timeout: 30_000 });
    await p.getByRole('button', { name: 'Photo mode' }).click();
    await expect(photoPanel(p).getByLabel('Camera path')).toContainText('Front walk (6 seconds)');
    await photoPanel(p).getByText('Camera paths on this device').click();
    await photoPanel(p).getByRole('button', { name: 'Delete path Front walk' }).click();
    await expect(photoPanel(p).getByText('Front walk · 2 points')).toBeHidden();
    expect(await p.evaluate(() => JSON.parse(localStorage.getItem('nexus.twin.paths') || '[]').length)).toBe(0);
  });

  test('records the fly-through to a video file, shows progress, and can be cancelled', async ({ browser }) => {
    test.setTimeout(150_000);
    const p = await as(browser, 'admin1');
    await open3d(p);
    await p.getByRole('button', { name: 'Photo mode' }).click();
    const panel = photoPanel(p);
    if (!(await p.evaluate('window.__twin.canRecord'))) { await expect(panel.getByText('This browser cannot record video.', { exact: false })).toBeVisible(); test.skip(true, 'this browser cannot record video'); }
    const start = (await p.evaluate('window.__twin.getView()')) as { pos: number[] };
    // cancel first: nothing is saved and the camera comes back
    let saved = 0; p.on('download', () => { saved++; });
    await panel.getByRole('button', { name: 'Record fly-through' }).click();
    const bar = panel.getByRole('progressbar', { name: 'Recording progress' });
    await expect(bar).toBeVisible();
    await expect.poll(async () => Number(await bar.getAttribute('value'))).toBeGreaterThan(0);
    await panel.getByRole('button', { name: 'Cancel' }).click();
    await expect(panel.getByRole('status')).toHaveText('Recording cancelled. Nothing was saved.');
    await expect(bar).toBeHidden();
    expect(saved).toBe(0);
    const back = (await p.evaluate('window.__twin.getView()')) as { pos: number[] };
    expect(back.pos[0]).toBeCloseTo(start.pos[0], 1); expect(back.pos[1]).toBeCloseTo(start.pos[1], 1);
    // now to the end
    const dl = p.waitForEvent('download', { timeout: 60_000 });
    await panel.getByRole('button', { name: 'Record fly-through' }).click();
    const file = await dl;
    expect(file.suggestedFilename()).toMatch(/^nexus-flythrough-\d{8}-\d{6}\.(webm|mp4)$/);
    expect(readFileSync((await file.path())!).length).toBeGreaterThan(1500);
    await expect(panel.getByRole('status')).toContainText(/Video saved: nexus-flythrough-/);
    await expect(panel.getByRole('button', { name: 'Record fly-through' })).toBeEnabled();
  });

  test('has no accessibility problems and shows Hindi labels', async ({ browser }) => {
    test.setTimeout(100_000);
    const p = await as(browser, 'admin1');
    await p.evaluate(() => localStorage.setItem('nexus.lang', 'hi'));
    await open3d(p);
    await p.getByRole('button', { name: 'फोटो मोड' }).click();
    const panel = p.getByRole('region', { name: 'फोटो मोड' });
    await expect(panel.getByRole('button', { name: 'तस्वीर सहेजें (PNG)' })).toBeVisible();
    await expect(panel.getByRole('button', { name: 'फ्लाई-थ्रू रिकॉर्ड करें' })).toBeVisible();
    await panel.getByText('इस डिवाइस पर कैमरा पथ').click();
    const axe = await new AxeBuilder({ page: p }).include('.photo-panel').disableRules(['color-contrast']).analyze();
    expect(axe.violations.map((v) => v.id)).toEqual([]);
  });
});
