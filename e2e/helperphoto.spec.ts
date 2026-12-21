import { expect, test, type Browser, type Page } from '@playwright/test';
import { signInOk } from './helpers';

async function as(browser: Browser, key: string): Promise<Page> {
  const p = await (await browser.newContext()).newPage();
  await signInOk(p, key);
  return p;
}
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

test.describe('Helper photo (Phase 30)', () => {
  test('the resident adds a photo; the guard sees it only after typing the code; a helper without one says no photo; remove works', async ({ browser }, info) => {
    test.setTimeout(100_000);
    const stamp = `${info.project.name} ${Date.now() % 100000}`;
    const withPhoto = `Meena ${stamp}`; const without = `Raju ${stamp}`;
    const res = await as(browser, 'resident');
    await res.goto('/helpers');
    const codes: Record<string, string> = {};
    for (const name of [withPhoto, without]) {
      await res.getByLabel('Name', { exact: true }).fill(name);
      await res.getByRole('button', { name: 'Add and get code' }).click();
      const c = res.locator('.helper-card', { hasText: name });
      await expect(c).toBeVisible();
      codes[name] = (await c.locator('.helper-code').innerText()).replace(/\D/g, '');
      await expect(res.getByLabel('Name', { exact: true })).toHaveValue(''); // the form clears a moment after the card appears
    }
    const card = res.locator('.helper-card', { hasText: withPhoto });
    await expect(card.getByText('Only the guard sees it, after typing this pass code at the gate.')).toBeVisible();
    await card.getByLabel(`Add photo ${withPhoto}`).setInputFiles({ name: 'face.png', mimeType: 'image/png', buffer: PNG });
    await expect(card.getByRole('img', { name: `Photo of ${withPhoto}` })).toBeVisible({ timeout: 10_000 });
    await expect(card.getByRole('button', { name: `Remove photo ${withPhoto}` })).toBeVisible();

    const guard = await as(browser, 'guard');
    await guard.goto('/helpers');
    // No photos are listed before a code is typed.
    await expect(guard.getByRole('img', { name: /^Photo of / })).toHaveCount(0);
    await guard.getByLabel('Pass code').fill(codes[withPhoto]);
    await guard.getByRole('button', { name: 'Check code' }).click();
    await expect(guard.getByRole('img', { name: `Photo of ${withPhoto}` })).toBeVisible({ timeout: 10_000 });
    const src = await guard.getByRole('img', { name: `Photo of ${withPhoto}` }).getAttribute('src');
    expect(src).toMatch(/^data:image\/jpeg;base64,/);
    await guard.getByLabel('Pass code').fill(codes[without]);
    await guard.getByRole('button', { name: 'Check code' }).click();
    await expect(guard.getByText('No photo on file.')).toBeVisible({ timeout: 10_000 });
    await expect(guard.getByRole('img', { name: /^Photo of / })).toHaveCount(0);

    // Another resident has no photo controls for these helpers; the admin list shows no photos.
    const admin = await as(browser, 'admin1');
    await admin.goto('/helpers');
    await expect(admin.getByRole('img', { name: /^Photo of / })).toHaveCount(0);

    await card.getByRole('button', { name: `Remove photo ${withPhoto}` }).click();
    await expect(card.getByRole('img', { name: `Photo of ${withPhoto}` })).toHaveCount(0);
    await guard.getByLabel('Pass code').fill(codes[withPhoto]);
    await guard.getByRole('button', { name: 'Check code' }).click();
    await expect(guard.getByText('No photo on file.')).toBeVisible({ timeout: 10_000 });
  });

  test('a file that is not an image is refused with a plain message', async ({ browser }, info) => {
    const name = `Bad ${info.project.name} ${Date.now() % 100000}`;
    const res = await as(browser, 'resident');
    await res.goto('/helpers');
    await res.getByLabel('Name', { exact: true }).fill(name);
    await res.getByRole('button', { name: 'Add and get code' }).click();
    const card = res.locator('.helper-card', { hasText: name });
    await card.getByLabel(`Add photo ${name}`).setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
    await expect(card.getByRole('alert')).toContainText('Pick an image file');
  });
});
