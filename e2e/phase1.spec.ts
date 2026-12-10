import { expect, test } from '@playwright/test';
import { signInOk } from './helpers';

// The Phase 1 screens, now reached by signing in as a seeded test account.

test('Home shows "--" and never a safe fire status', async ({ page }) => {
  await signInOk(page, 'resident');
  await expect(page).toHaveURL(/\/home$/);
  await expect(page.getByLabel('Fire: no reading')).toHaveText('--');
  await expect(page.getByText(/^clear$/i)).toHaveCount(0);
});

test('navigation sits at the bottom on phones and at the side on laptops', async ({ page }, info) => {
  await signInOk(page, 'resident');
  const nav = page.getByRole('navigation', { name: /resident navigation/i });
  const box = await nav.boundingBox();
  const vp = page.viewportSize()!;
  if (info.project.name === 'phone') {
    expect(box!.y + box!.height).toBeGreaterThan(vp.height - 2);
    expect(box!.width).toBeGreaterThan(vp.width - 2);
  } else {
    expect(box!.x).toBeLessThan(2);
    expect(box!.width).toBeLessThan(120);
    expect(box!.height).toBeGreaterThan(vp.height - 2);
  }
});

test('every resident tab opens, and there is no demo role switcher when signed in', async ({ page }) => {
  await signInOk(page, 'resident');
  for (const t of ['Sensors', 'Complaints', 'Alerts', 'More']) {
    await page.getByRole('link', { name: new RegExp(`^${t}( \\d+ unread)?$`) }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(t);
  }
  await expect(page.getByRole('combobox', { name: 'Role' })).toHaveCount(0);
});

test('dark theme applies and is remembered', async ({ page }) => {
  await signInOk(page, 'resident');
  await page.getByRole('link', { name: 'More' }).click();
  await page.getByRole('radio', { name: 'Dark' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(bg).toBe('rgb(27, 21, 18)');
});
