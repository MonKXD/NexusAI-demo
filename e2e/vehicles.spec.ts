import { expect, test, type Browser, type Page } from '@playwright/test';
import { signInOk } from './helpers';

async function as(browser: Browser, key: string): Promise<Page> {
  const p = await (await browser.newContext()).newPage();
  await signInOk(p, key);
  return p;
}

test.describe('Vehicles (Phase 37)', () => {
  test('resident registers a vehicle; the guard checks the plate (and an unknown one); admin sees and removes it; the guard has no list', async ({ browser }, info) => {
    test.setTimeout(110_000);
    // a plate unique to this run, written with spaces and dashes the way people type it
    const n = String(Date.now() % 100000).padStart(5, '0');
    const letters = info.project.name === 'phone' ? 'PH' : 'LP';
    const typed = `mh 12-${letters} ${n}`; const key = `MH12${letters}${n}`;
    const res = await as(browser, 'resident');
    const guard = await as(browser, 'guard');

    await res.goto('/vehicles');
    await expect(res.getByRole('heading', { name: 'Vehicles', level: 1 })).toBeVisible();
    await res.getByRole('button', { name: 'Register vehicle' }).click();
    await expect(res.getByRole('alert').filter({ hasText: 'Enter the number plate.' })).toBeVisible();
    await res.getByLabel('Number plate').fill('ab');
    await res.getByRole('button', { name: 'Register vehicle' }).click();
    await expect(res.getByRole('alert').filter({ hasText: 'The number plate must have 4 to 12 letters and digits.' })).toBeVisible();
    await res.getByLabel('Number plate').fill(typed);
    await res.getByLabel('Vehicle type').selectOption('bike');
    await res.getByLabel('Make and model (optional)').fill('Honda Activa');
    await res.getByLabel('Colour (optional)').fill('Grey');
    await res.getByLabel('Parking slot (optional)').fill('B-14');
    await res.getByLabel('Sticker or pass number (optional)').fill('S-77');
    await res.getByRole('button', { name: 'Register vehicle' }).click();
    await expect(res.getByText('Vehicle registered.')).toBeVisible();
    await expect(res.getByLabel('Number plate')).toHaveValue('');
    const mine = res.locator('.parcel-card', { hasText: key.slice(-5) });
    await expect(mine.getByText('Honda Activa · Grey')).toBeVisible();
    await expect(mine.getByText('Parking slot: B-14 · Sticker: S-77')).toBeVisible();

    // the same plate cannot be registered twice
    await res.getByLabel('Number plate').fill(typed.toUpperCase().replace(/[ -]/g, ''));
    await res.getByRole('button', { name: 'Register vehicle' }).click();
    await expect(res.getByRole('alert').filter({ hasText: 'Is this plate already registered?' })).toBeVisible({ timeout: 15_000 });

    // the resident edits the details
    await mine.getByRole('button', { name: /^Edit/ }).click();
    await mine.getByLabel('Colour (optional)').fill('Black');
    await mine.getByRole('button', { name: 'Save changes' }).click();
    await expect(mine.getByText('Honda Activa · Black')).toBeVisible();

    // the guard checks the plate with different spacing; sees flat, owner and vehicle; no list is offered
    await guard.goto('/vehicles');
    await expect(guard.getByRole('heading', { name: 'Check a number plate' })).toBeVisible();
    await guard.getByLabel('Number plate', { exact: true }).fill(`${key.slice(0, 4)}-${key.slice(4)}`.toLowerCase());
    await guard.getByRole('button', { name: 'Check' }).click();
    const hit = guard.getByRole('status').filter({ hasText: 'Registered' });
    await expect(hit).toContainText('Flat A-1');
    await expect(hit).toContainText('Ravi Resident');
    await expect(hit).toContainText('Bike · Honda Activa · Black');
    await expect(guard.getByText('All vehicles')).toHaveCount(0);
    await guard.getByLabel('Number plate', { exact: true }).fill('ZZ99ZZ9999');
    await guard.getByRole('button', { name: 'Check' }).click();
    await expect(guard.getByText('Not registered')).toBeVisible();

    // the admin sees every vehicle and can search
    const admin = await as(browser, 'admin1');
    await admin.goto('/vehicles');
    await expect(admin.getByRole('heading', { name: 'All vehicles' })).toBeVisible();
    await admin.getByLabel('Search plate, flat or owner').fill(key);
    const a = admin.locator('.parcel-card', { hasText: key.slice(-5) });
    await expect(a).toBeVisible({ timeout: 15_000 });

    // removing it frees the slot, and the guard then sees "Not registered"
    await a.getByRole('button', { name: /^Remove vehicle/ }).click();
    await expect(a).toHaveCount(0);
    await guard.getByLabel('Number plate', { exact: true }).fill(key);
    await guard.getByRole('button', { name: 'Check' }).click();
    await expect(guard.getByText('Not registered')).toBeVisible({ timeout: 15_000 });
  });

  test('Hindi labels', async ({ browser }) => {
    const res = await as(browser, 'resident');
    await res.evaluate(() => localStorage.setItem('nexus.lang', 'hi'));
    await res.goto('/vehicles');
    await expect(res.getByRole('heading', { name: 'वाहन', level: 1 })).toBeVisible();
    await expect(res.getByRole('button', { name: 'वाहन पंजीकृत करें' })).toBeVisible();
  });
});
