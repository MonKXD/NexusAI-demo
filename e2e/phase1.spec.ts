import { expect, test } from '@playwright/test';

test('Home shows "--" and never a safe fire status', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/home$/);
  await expect(page.getByLabel('Fire: no reading')).toHaveText('--');
  await expect(page.getByText(/^clear$/i)).toHaveCount(0);
});

test('navigation sits at the bottom on phones and at the side on laptops', async ({ page }, info) => {
  await page.goto('/home');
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

test('every tab opens and the demo role switcher changes the tabs', async ({ page }) => {
  await page.goto('/home');
  for (const t of ['Sensors', 'Complaints', 'Alerts', 'More']) {
    await page.getByRole('link', { name: t }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(t);
  }
  await page.getByRole('combobox', { name: 'Role' }).selectOption('guard');
  await expect(page.getByRole('link', { name: 'Gate' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Complaints' })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('link', { name: 'Gate' })).toBeVisible(); // remembered
});

test('dark theme applies and is remembered', async ({ page }) => {
  await page.goto('/more');
  await page.getByRole('radio', { name: 'Dark' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(bg).toBe('rgb(27, 21, 18)');
});
