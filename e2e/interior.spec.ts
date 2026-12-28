import { expect, test, type Browser, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { minimiseFire, signInOk } from './helpers';

async function as(browser: Browser, key: string): Promise<Page> {
  const p = await (await browser.newContext()).newPage();
  await signInOk(p, key);
  await minimiseFire(p);
  return p;
}
type In = { where: { x: number; z: number; room: string | null }; drawn: { ratio: number; frame: number }; press: (c: string, d: boolean) => void; goTo: (r: string) => void };
const inn = <T,>(p: Page, f: (i: In) => T) => p.evaluate(`(${f.toString()})(window.__interior)`) as Promise<T>;
async function pick(p: Page, flat: string) {
  await p.goto('/twin');
  await p.getByText('Pick from a list (keyboard)').click();
  const sel = p.getByRole('combobox', { name: 'Choose a flat' });
  await expect(sel).toBeVisible({ timeout: 20_000 });
  await sel.selectOption({ label: `${flat} (floor ${flat === 'A-101' ? 1 : 2})` });
}

test.describe('Inside a flat (Phase 39)', () => {
  test('admin sets the layout, enters any flat, jumps to rooms, walks, sees readings, and exits to the same spot', async ({ browser }) => {
    test.setTimeout(100_000);
    const p = await as(browser, 'admin1');
    await pick(p, 'A-101');
    const card = p.getByRole('region', { name: /Card for/ });
    await card.getByLabel('Typical layout for this flat').selectOption('3bhk');
    await card.getByRole('button', { name: 'Enter flat' }).click();
    const view = p.getByRole('region', { name: 'Inside A-101' });
    await expect(view).toBeVisible();
    await expect(view.getByText("A typical 3 BHK layout, not this flat's real plan.")).toBeVisible();
    await expect(view.getByRole('button', { name: 'Bedroom 3' })).toBeVisible(); // a 3 BHK has three bedrooms
    await expect(p.locator('.interior-canvas[data-ready="true"]')).toBeVisible({ timeout: 20_000 });
    // readings are pinned by room, labelled as the society board's
    await view.getByText('Readings and help').click();
    await expect(view.getByText(/Fire sensor: /)).toBeVisible();
    await expect(view.getByText(/Water flow: /)).toBeVisible();
    await expect(view.getByText(/Power meter: /)).toBeVisible();
    await expect(view.getByText(/sensor board, not from this flat/)).toBeVisible();
    // the room list jumps to a room
    await view.getByRole('button', { name: 'Kitchen' }).click();
    await expect.poll(async () => (await inn(p, (i) => i.where)).room).toBe('kitchen');
    await expect(view.getByText('You are in: Kitchen')).toBeVisible();
    // no accessibility problems with the room list and readings open
    const axe = await new AxeBuilder({ page: p }).include('.interior').disableRules(['color-contrast']).analyze();
    expect(axe.violations.map((v) => v.id)).toEqual([]);
    // walking: hold W for a moment; it moves, and stays inside the flat
    const a = await inn(p, (i) => i.where);
    await p.evaluate('window.__interior.press("KeyW", true)'); await p.waitForTimeout(500); await p.evaluate('window.__interior.press("KeyW", false)');
    const b = await inn(p, (i) => i.where);
    expect(Math.hypot(b.x - a.x, b.z - a.z)).toBeGreaterThan(0.1);
    expect(b.room).not.toBeNull();
    await view.getByRole('button', { name: 'Living room' }).click();
    await expect(view.getByText('You are in: Living room')).toBeVisible();
    // standing still: the picture is sharp again and nothing is drawn, even as readings come in
    const full = await p.evaluate('Math.min(2, devicePixelRatio)');
    await expect.poll(async () => (await inn(p, (i) => i.drawn)).ratio).toBe(full);
    const drawnIn = async (ms: number) => { const f = (await inn(p, (i) => i.drawn)).frame; await p.waitForTimeout(ms); return (await inn(p, (i) => i.drawn)).frame - f; };
    await expect.poll(() => drawnIn(2000), { timeout: 15_000 }).toBe(0); // the last frames of the jump may still be coming
    // exit: the outside is still on the same flat
    await view.getByRole('button', { name: 'Exit flat' }).click();
    await expect(view).toHaveCount(0);
    await expect(card).toBeVisible();
    // layout can go back to the default
    await card.getByLabel('Typical layout for this flat').selectOption('');
    await card.getByRole('button', { name: 'Enter flat' }).click();
    await expect(p.getByRole('region', { name: 'Inside A-101' }).getByText("A typical 2 BHK layout, not this flat's real plan.")).toBeVisible();
  });

  test('the facility manager enters any flat; guard, accountant and a resident of another flat cannot', async ({ browser }) => {
    test.setTimeout(100_000);
    const f = await as(browser, 'facility');
    await pick(f, 'A-101');
    await expect(f.getByRole('button', { name: 'Enter flat' })).toBeVisible();
    await expect(f.getByLabel('Typical layout for this flat')).toHaveCount(0); // only the admin sets layouts
    for (const key of ['guard', 'accountant', 'resident']) {
      const p = await as(browser, key);
      await pick(p, 'A-101');
      await expect(p.getByRole('region', { name: /Card for/ })).toBeVisible();
      await expect(p.getByRole('button', { name: 'Enter flat' })).toHaveCount(0);
    }
  });

  test('Hindi labels inside a flat', async ({ browser }) => {
    const p = await as(browser, 'admin1');
    await p.evaluate(() => localStorage.setItem('nexus.lang', 'hi'));
    await p.goto('/twin');
    await p.locator('.twin-list summary').click();
    const sel = p.locator('.twin-list select').first();
    await expect(sel.locator('option')).not.toHaveCount(1, { timeout: 20_000 });
    await sel.selectOption({ index: 1 });
    await p.getByRole('button', { name: 'फ्लैट के अंदर जाएँ' }).click();
    await expect(p.getByRole('button', { name: 'फ्लैट से बाहर निकलें' })).toBeVisible();
    await expect(p.getByRole('button', { name: 'रसोई' })).toBeVisible();
  });
});
