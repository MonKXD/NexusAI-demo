import { expect, test, type Browser, type Page } from '@playwright/test';
import { signInOk } from './helpers';
import { writeDoc } from './seed';

async function as(browser: Browser, key: string) {
  const ctx = await browser.newContext({ viewport: { width: 900, height: 900 } });
  const page = await ctx.newPage();
  await signInOk(page, key);
  return { ctx, page };
}
const open = async (page: Page) => { await page.getByRole('link', { name: '3D view' }).click(); await expect(page.getByRole('heading', { name: '3D view', level: 1 })).toBeVisible(); };
/** Where in the 3D scene one of these things can be pointed at without a panel in the way. The picker lists were removed, so tests point at the scene. */
async function spot(page: Page, ids: string[]) {
  let found: { x: number; y: number; id: string } | null = null;
  await expect(async () => {
    found = await page.evaluate((list) => {
      const t = (window as unknown as { __twin?: { screenPointOf: (id: string) => { x: number; y: number } | null } }).__twin;
      for (const id of list) {
        const p = t?.screenPointOf(id);
        if (p && document.elementFromPoint(p.x, p.y)?.tagName === 'CANVAS') return { ...p, id };
      }
      return null;
    }, ids);
    expect(found).not.toBeNull();
  }).toPass({ timeout: 15_000 });
  return found as unknown as { x: number; y: number; id: string };
}
const tap = async (page: Page, ids: string[]) => { const p = await spot(page, ids); await page.mouse.click(p.x, p.y); return p.id; };
const FLATS = ['a201', 'a101'];
const str = (s: string) => ({ stringValue: s });

test.describe('3D view (Phase 11c)', () => {
  test('a resident sees the 3D view, picks a flat and sees names, but no dues colours or society sensors', async ({ browser }, info) => {
    const who = `Twin ${info.project.name} ${Date.now()}`;
    await writeDoc(`societies/s1/directory/twin-${info.project.name}-${Date.now()}`, { name: str(who), flat: str('A-201'), role: str('resident') });
    const r = await as(browser, 'resident');
    await open(r.page);
    await expect(r.page.locator('.twin-canvas[data-ready="true"]')).toBeVisible();
    await expect(r.page.locator('.twin-canvas canvas')).toBeVisible();
    const id = await tap(r.page, FLATS);
    const card = r.page.getByRole('region', { name: `Card for Flat ${id === 'a201' ? 'A-201' : 'A-101'}` });
    await expect(card.getByText(id === 'a201' ? 'Tower A · Floor 2' : 'Tower A · Floor 1')).toBeVisible();
    if (id === 'a201') await expect(card.getByText(who)).toBeVisible();
    await expect(card.getByText('Maintenance:')).toHaveCount(0);
    await expect(r.page.getByRole('heading', { name: 'Society-wide live status' })).toHaveCount(0);
    await expect(r.page.getByLabel('Colour key').getByText('Your flat')).toBeVisible();
    await card.getByRole('button', { name: 'Close card' }).click();
    await expect(card).toHaveCount(0);
    await r.ctx.close();
  });

  test('facilities: an amenity card shows live status and a link; gates are for the admin only; the tank level is admin only', async ({ browser }, info) => {
    const int = (n: number) => ({ integerValue: String(n) });
    const bool = (b: boolean) => ({ booleanValue: b });
    const own = `${info.project.name}${info.repeatEachIndex || ''}`; // each copy of this test has its own records
    const name = `Twin Hall ${info.project.name} ${Date.now()}`;
    await writeDoc(`societies/s1/amenities/twinfac-${own}`, { name: str(name), openTime: str('00:00'), closeTime: str('23:59'), slotMinutes: int(60), capacity: int(4), active: bool(true) });
    await writeDoc(`societies/s1/gates/twingate-${own}`, { name: str(`Twin Gate ${info.project.name}`), location: str('North'), demo: bool(true), boardId: str(''), state: str('closed'), command: str(''), commandBy: str(''), commandLog: str(''), createdBy: str('x') });
    const r = await as(browser, 'resident');
    await open(r.page);
    await expect(r.page.locator('.twin-canvas[data-ready="true"]')).toBeVisible();
    const amen = `fac:amenity:twinfac-${own}`, gate = `fac:gate:twingate-${own}`;
    const known = (page: Page, id: string) => page.evaluate((i) => !!(window as unknown as { __twin?: { screenPointOf: (id: string) => unknown } }).__twin?.screenPointOf(i), id);
    await expect(async () => expect(await known(r.page, amen)).toBe(true)).toPass({ timeout: 10_000 });
    expect(await known(r.page, gate)).toBe(false); // residents cannot read gates, so none is drawn
    const card = r.page.getByRole('region', { name: `Card for ${name}` });
    // Another test may add or remove an amenity between finding the spot and tapping it, which moves the whole row: then find it again.
    await expect(async () => { await tap(r.page, [amen]); await expect(card).toBeVisible({ timeout: 2000 }); }).toPass({ timeout: 30_000 });
    await expect(card.getByText('Live')).toBeVisible();
    await expect(card.getByText(/Open now/)).toBeVisible();
    await expect(card.getByText(/^Hours 00:00–23:59/)).toBeVisible();
    await expect(card.getByRole('link', { name: 'Open Amenities to book' })).toBeVisible();
    await expect(r.page.getByText('The live level is shown to the admin only.')).toHaveCount(0);
    await r.ctx.close();
    const a = await as(browser, 'admin1');
    await open(a.page);
    await expect(a.page.locator('.twin-canvas[data-ready="true"]')).toBeVisible({ timeout: 30_000 }); // drawn without a graphics card here, so it can be slow
    await expect(async () => expect(await known(a.page, gate)).toBe(true)).toPass({ timeout: 10_000 });
    await expect(async () => {
      const hov = await spot(a.page, [amen]);
      await a.page.mouse.move(hov.x + 1, hov.y); await a.page.mouse.move(hov.x, hov.y);
      await expect(a.page.locator('.twin-tip')).toContainText(name, { timeout: 1500 });
    }).toPass({ timeout: 30_000 });
    await expect(a.page.locator('.twin-tip')).toContainText(/Open now/);
    await a.ctx.close();
  });

  test('a keyboard list picks a flat or a facility, and light mode can be switched on and off', async ({ browser }) => {
    const r = await as(browser, 'resident');
    await open(r.page);
    await expect(r.page.locator('.twin-canvas[data-ready="true"]')).toBeVisible();
    await r.page.getByText('Pick from a list (keyboard)').click();
    await r.page.getByRole('combobox', { name: 'Choose a flat' }).selectOption({ label: 'A-201 (floor 2)' });
    await expect(r.page.getByRole('region', { name: 'Card for Flat A-201' })).toBeVisible();
    const mode = r.page.getByRole('button', { name: /Light mode|Full detail/ });
    const before = await mode.getAttribute('aria-pressed');
    await mode.click();
    await expect(mode).toHaveAttribute('aria-pressed', before === 'true' ? 'false' : 'true');
    await expect(r.page.locator('.twin-canvas canvas')).toBeVisible();
    await r.ctx.close();
  });

  test('tapping a flat in the 3D scene opens its card', async ({ browser }) => {
    const r = await as(browser, 'resident');
    await open(r.page);
    await expect(r.page.locator('.twin-canvas[data-ready="true"]')).toBeVisible();
    // Other tests add towers at the same time, so the flat may sit under a panel: use whichever of these is in the open.
    await expect(async () => {
      const pt = await r.page.evaluate(() => {
        const t = (window as unknown as { __twin?: { screenPointOf: (id: string) => { x: number; y: number } | null } }).__twin;
        for (const id of ['a201', 'a101']) {
          const p = t?.screenPointOf(id);
          if (p && document.elementFromPoint(p.x, p.y)?.tagName === 'CANVAS') return { ...p, id };
        }
        return null;
      });
      expect(pt).not.toBeNull();
      await r.page.mouse.click(pt!.x, pt!.y);
      await expect(r.page.getByRole('region', { name: `Card for Flat ${pt!.id === 'a201' ? 'A-201' : 'A-101'}` })).toBeVisible({ timeout: 1500 });
    }).toPass({ timeout: 15_000 });
    await r.ctx.close();
  });

  test('the admin also sees dues colours, the maintenance state of a flat, and the society-wide live status', async ({ browser }) => {
    const a = await as(browser, 'admin1');
    await open(a.page);
    await expect(a.page.getByRole('heading', { name: 'Society-wide live status' })).toBeVisible();
    await expect(a.page.getByText('These sensors cover the whole society, not one flat.')).toBeVisible();
    await expect(a.page.getByLabel('Colour key').getByText('Overdue')).toBeVisible();
    const id = await tap(a.page, FLATS);
    await expect(a.page.getByRole('region', { name: `Card for Flat ${id === 'a201' ? 'A-201' : 'A-101'}` }).getByText('Maintenance:')).toBeVisible();
    // hovering another place with a mouse shows its values beside the pointer, without opening a card
    // (the camera may still be moving after the tap, so the point is found again on every try)
    await expect(async () => {
      const other = await spot(a.page, FLATS.filter((x) => x !== id));
      await a.page.mouse.move(other.x, other.y);
      await expect(a.page.locator('.twin-tip')).toContainText(/Residents:/, { timeout: 1500 });
    }).toPass({ timeout: 15_000 });
    await expect(a.page.locator('.twin-tip')).toContainText(/Maintenance:/);
    await a.ctx.close();
  });

  test('the accountant sees dues colours but not the live sensors; the guard sees neither', async ({ browser }) => {
    const acc = await as(browser, 'accountant');
    await open(acc.page);
    await expect(acc.page.getByLabel('Colour key').getByText('All paid')).toBeVisible();
    await expect(acc.page.getByRole('heading', { name: 'Society-wide live status' })).toHaveCount(0);
    const g = await as(browser, 'guard');
    await open(g.page);
    await expect(g.page.getByLabel('Colour key').getByText('All paid')).toHaveCount(0);
    await expect(g.page.getByRole('heading', { name: 'Society-wide live status' })).toHaveCount(0);
    await acc.ctx.close(); await g.ctx.close();
  });

  test('the Insight button sums up the society or the selected tower, and the admin can switch tabs and day/night', async ({ browser }) => {
    const a = await as(browser, 'admin1');
    await open(a.page);
    await a.page.getByRole('button', { name: 'Insight' }).click();
    const panel = a.page.getByRole('region', { name: 'Insight' });
    await expect(panel.getByRole('heading', { name: 'Whole society' })).toBeVisible();
    await expect(panel.getByText(/overdue/)).toBeVisible();
    await tap(a.page, FLATS);
    await expect(panel.getByRole('heading', { name: 'Tower A' })).toBeVisible();
    await a.page.getByRole('tab', { name: 'Water' }).click();
    await expect(a.page.getByRole('region', { name: 'Water' }).getByText('Tank level', { exact: true })).toBeVisible();
    await a.page.getByRole('tab', { name: 'Power' }).click();
    await expect(a.page.getByRole('region', { name: 'Power' })).toBeVisible();
    await a.page.getByRole('button', { name: 'Day' }).click();
    await expect(a.page.getByRole('button', { name: 'Night' })).toBeVisible();
    const r = await as(browser, 'resident');
    await open(r.page);
    await expect(r.page.getByRole('tab')).toHaveCount(1);
    await a.ctx.close(); await r.ctx.close();
  });

  test('the super admin has no 3D view', async ({ browser }) => {
    const s = await as(browser, 'super');
    await s.page.goto('/twin');
    await expect(s.page).toHaveURL(/\/home$/);
    await s.ctx.close();
  });
});

test.describe('3D life (Phase 18)', () => {
  async function life(browser: Browser, reduce: boolean) {
    const ctx = await browser.newContext({ viewport: { width: 900, height: 900 }, reducedMotion: reduce ? 'reduce' : 'no-preference' });
    await ctx.addInitScript(() => { localStorage.setItem('nexus.twin.motion.test', '1'); localStorage.setItem('nexus.twin.light', '0'); });
    const page = await ctx.newPage();
    await signInOk(page, 'resident');
    await open(page);
    await expect(page.locator('.twin-canvas[data-ready="true"]')).toBeVisible();
    return { ctx, page };
  }
  const note = 'Moving cars, people, birds and water are demo decoration. They show nothing real.';

  test('moving scene is labelled demo, and turns off in Light mode', async ({ browser }) => {
    const r = await life(browser, false);
    await expect(r.page.getByRole('note').filter({ hasText: note })).toBeVisible();
    await r.page.getByRole('button', { name: /Full detail/ }).click();
    await expect(r.page.getByRole('note').filter({ hasText: note })).toHaveCount(0);
    await r.ctx.close();
  });

  test('nothing moves when the device asks for reduced motion', async ({ browser }) => {
    const r = await life(browser, true);
    await expect(r.page.getByRole('note').filter({ hasText: note })).toHaveCount(0);
    await r.ctx.close();
  });
});
