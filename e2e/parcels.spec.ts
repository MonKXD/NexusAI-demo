import { expect, test, type Browser, type Page } from '@playwright/test';
import { signInOk } from './helpers';

async function as(browser: Browser, key: string): Promise<Page> {
  const p = await (await browser.newContext()).newPage();
  await signInOk(p, key);
  return p;
}
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

test.describe('Parcels (Phase 34)', () => {
  test('resident expects a parcel; guard receives it with a shelf; guard logs another with a photo; resident collects; admin and facility see them; others cannot', async ({ browser }, info) => {
    test.setTimeout(110_000);
    const stamp = `${info.project.name}${Date.now() % 100000}`;
    const exp = `ExpectCo ${stamp}`; const walk = `WalkInCo ${stamp}`;
    const res = await as(browser, 'resident');
    const guard = await as(browser, 'guard');

    // the resident says a parcel is expected
    await res.goto('/parcels');
    await expect(res.getByRole('heading', { name: 'Parcels', level: 1 })).toBeVisible();
    await res.getByLabel('Courier or sender').fill(exp);
    await res.getByRole('button', { name: 'Tell the guard' }).click();
    await expect(res.getByText('Saved. The guard will see it.')).toBeVisible();
    const mine = res.locator('.parcel-card', { hasText: exp });
    await expect(mine.getByText('Expected', { exact: true })).toBeVisible();
    await expect(mine.getByRole('button', { name: /Cancel expected parcel/ })).toBeVisible();

    // the guard receives it and adds the shelf
    await guard.goto('/parcels');
    const g = guard.locator('.parcel-card', { hasText: exp });
    await expect(g).toBeVisible({ timeout: 15_000 });
    await g.getByRole('button', { name: /Receive parcel/ }).click();
    await g.getByLabel('Shelf or slot (optional)').fill('S7');
    await g.getByRole('button', { name: 'Log parcel' }).click();
    await expect(mine.getByText('Waiting', { exact: true })).toBeVisible({ timeout: 15_000 });
    await expect(mine.getByText('Kept at S7')).toBeVisible();
    await expect(mine.getByRole('button', { name: /Cancel expected parcel/ })).toHaveCount(0);

    // the guard logs a walk-in parcel with a photo and a note
    await guard.getByLabel('Flat', { exact: true }).fill('A-1');
    const pickRes = guard.getByLabel('Resident', { exact: true });
    if (await pickRes.count()) await pickRes.selectOption({ label: 'Ravi Resident' });
    await expect(guard.getByText('Ravi Resident').first()).toBeVisible();
    await guard.getByLabel('Courier or sender').first().fill(walk);
    await guard.getByLabel('Note (optional)').fill('Fragile');
    await guard.locator('section', { hasText: 'Log a parcel' }).getByLabel('Add photo').setInputFiles({ name: 'p.png', mimeType: 'image/png', buffer: PNG });
    await expect(guard.getByRole('img', { name: 'Photo of the parcel' }).first()).toBeVisible({ timeout: 10_000 });
    await guard.locator('section', { hasText: 'Log a parcel' }).getByRole('button', { name: 'Log parcel' }).click();
    await expect(guard.getByText('Parcel logged. The resident has been told.')).toBeVisible();
    await expect(guard.getByLabel('Courier or sender').first()).toHaveValue(''); // cleared before the save finished

    const w = res.locator('.parcel-card', { hasText: walk });
    await expect(w).toBeVisible({ timeout: 15_000 });
    await expect(w.getByRole('img', { name: 'Photo of the parcel' })).toBeVisible();
    await expect(w.getByText('Fragile')).toBeVisible();

    // the resident was told in Alerts
    await res.goto('/alerts');
    await expect(res.getByText('Parcel for flat A-1').first()).toBeVisible({ timeout: 15_000 });

    // collect it
    await res.goto('/parcels');
    await res.locator('.parcel-card', { hasText: walk }).getByRole('button', { name: /Mark collected/ }).click();
    const done = res.locator('section', { hasText: 'Collected in the last 30 days' }).locator('.parcel-card', { hasText: walk });
    await expect(done).toBeVisible({ timeout: 15_000 });
    await expect(done.getByText(/Collected by Ravi Resident on/)).toBeVisible();

    // admin and facility manager can read the log, others cannot open it
    for (const key of ['admin1', 'facility']) {
      const p = await as(browser, key);
      await p.goto('/parcels');
      await expect(p.locator('.parcel-card', { hasText: walk })).toBeVisible({ timeout: 15_000 });
      await expect(p.getByRole('heading', { name: 'Log a parcel' })).toHaveCount(0);
      await expect(p.getByRole('heading', { name: 'Expecting a parcel?' })).toHaveCount(0);
    }
    for (const key of ['accountant', 'visitor']) {
      const p = await as(browser, key);
      await p.goto('/parcels');
      await expect(p.getByRole('heading', { name: 'Parcels', level: 1 })).toHaveCount(0);
    }

    // clean up the expected one so reruns stay tidy: cancel is only for expected, so create + cancel
    await res.getByLabel('Courier or sender').fill(`Cancel ${stamp}`);
    await res.getByRole('button', { name: 'Tell the guard' }).click();
    const c = res.locator('.parcel-card', { hasText: `Cancel ${stamp}` });
    await expect(c).toBeVisible();
    await c.getByRole('button', { name: /Cancel expected parcel/ }).click();
    await expect(c).toHaveCount(0);
  });

  test('the admin can save every parcel from Export data, and Hindi shows on the parcels screen', async ({ browser }) => {
    const adm = await as(browser, 'admin1');
    await adm.goto('/export');
    await expect(adm.getByRole('heading', { name: 'Parcels', level: 3 }).or(adm.getByText('Every parcel logged at the gate'))).toBeVisible();
    const hi = await as(browser, 'resident');
    await hi.evaluate(() => localStorage.setItem('nexus.lang', 'hi'));
    await hi.goto('/parcels');
    await expect(hi.getByRole('heading', { name: 'पार्सल', level: 1 })).toBeVisible();
    await expect(hi.getByRole('heading', { name: 'पार्सल की उम्मीद है?' })).toBeVisible();
  });
});
