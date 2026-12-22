import { expect, test, type Browser, type Page } from '@playwright/test';
import { signInOk } from './helpers';

async function as(browser: Browser, key: string): Promise<Page> {
  const p = await (await browser.newContext()).newPage();
  await signInOk(p, key);
  return p;
}
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

test.describe('Lost and found (Phase 36)', () => {
  test('resident posts a lost item with a photo; guard posts a found item and closes the resident\'s; the resident is told; facility can read but not post', async ({ browser }, info) => {
    test.setTimeout(110_000);
    const stamp = `${info.project.name}${Date.now() % 100000}`;
    const lost = `Umbrella ${stamp}`; const found = `Keys ${stamp}`;
    const res = await as(browser, 'resident');
    const guard = await as(browser, 'guard');

    await res.goto('/lost-found');
    await expect(res.getByRole('heading', { name: 'Lost and found', level: 1 })).toBeVisible();
    await res.getByRole('button', { name: 'Post item' }).click();
    await expect(res.getByRole('alert').filter({ hasText: 'Enter what the item is.' })).toBeVisible();
    await res.getByLabel('What is it?').fill(lost);
    await res.getByLabel('Description (optional)').fill('Blue, near the lift');
    await res.getByLabel('Where was it lost or found? (optional)').fill('Lobby');
    await res.getByLabel('Date (optional)').fill('2026-12-20');
    await expect(res.getByLabel('Where it is kept')).toHaveCount(0); // only for found items
    await res.locator('section', { hasText: 'Post an item' }).getByLabel('Add photo').setInputFiles({ name: 'p.png', mimeType: 'image/png', buffer: PNG });
    await expect(res.getByRole('img', { name: 'Photo of the item' }).first()).toBeVisible({ timeout: 10_000 });
    await res.getByRole('button', { name: 'Post item' }).click();
    await expect(res.getByText('Posted. Everyone has been told.')).toBeVisible();
    await expect(res.getByLabel('What is it?')).toHaveValue('');
    const mine = res.locator('.parcel-card', { hasText: lost });
    await expect(mine.getByText('Lost', { exact: true })).toBeVisible();
    await expect(mine.getByText('Lobby · 2026-12-20')).toBeVisible();
    await expect(mine.getByRole('img', { name: 'Photo of the item' })).toBeVisible();

    // the guard sees it and posts a found item that says where it is kept
    await guard.goto('/lost-found');
    const g = guard.locator('.parcel-card', { hasText: lost });
    await expect(g).toBeVisible({ timeout: 15_000 });
    await guard.getByRole('button', { name: 'I found something' }).click();
    await guard.getByLabel('What is it?').fill(found);
    await guard.getByLabel('Where it is kept').fill('Guard room shelf 2');
    await guard.getByRole('button', { name: 'Post item' }).click();
    await expect(guard.getByText('Posted. Everyone has been told.')).toBeVisible();
    await expect(guard.locator('.parcel-card', { hasText: found }).getByText('Kept at Guard room shelf 2')).toBeVisible();

    // the resident sees the found item too, but cannot close or remove the guard's post
    const theirs = res.locator('.parcel-card', { hasText: found });
    await expect(theirs).toBeVisible({ timeout: 15_000 });
    await expect(theirs.getByRole('button', { name: /Mark returned|Remove post/ })).toHaveCount(0);

    // the guard marks the resident's item returned; the resident is told
    await g.getByRole('button', { name: /^Mark returned/ }).click();
    await expect(mine.getByText(/^Returned by Gita Guard on/)).toBeVisible({ timeout: 15_000 });
    await expect(mine.getByRole('button', { name: /^Mark returned/ })).toHaveCount(0);
    await res.goto('/alerts');
    await expect(res.getByText(`Returned: ${lost}`)).toBeVisible({ timeout: 15_000 });

    // the resident can remove their own post
    await res.goto('/lost-found');
    const again = res.locator('.parcel-card', { hasText: lost });
    await again.getByRole('button', { name: /^Remove post/ }).click();
    await expect(again).toHaveCount(0);

    // facility can read the board but has no form
    const fac = await as(browser, 'facility');
    await fac.goto('/lost-found');
    await expect(fac.locator('.parcel-card', { hasText: found })).toBeVisible({ timeout: 15_000 });
    await expect(fac.getByRole('button', { name: 'Post item' })).toHaveCount(0);

    // the admin can remove the guard's post
    const admin = await as(browser, 'admin1');
    await admin.goto('/lost-found');
    const a = admin.locator('.parcel-card', { hasText: found });
    await a.getByRole('button', { name: /^Remove post/ }).click();
    await expect(a).toHaveCount(0);
  });

  test('the board and the Hindi labels', async ({ browser }) => {
    const res = await as(browser, 'resident');
    await res.evaluate(() => localStorage.setItem('nexus.lang', 'hi'));
    await res.goto('/lost-found');
    await expect(res.getByRole('heading', { name: 'खोया-पाया', level: 1 })).toBeVisible();
    await expect(res.getByRole('button', { name: 'मुझे कुछ मिला' })).toBeVisible();
  });
});
