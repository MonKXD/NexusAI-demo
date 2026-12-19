import { expect, test, type Browser } from '@playwright/test';
import { signInOk } from './helpers';

async function as(browser: Browser, key: string, tour = false) {
  const ctx = await browser.newContext();
  if (tour) await ctx.addInitScript(() => localStorage.setItem('nexus.tour.test', '1'));
  const page = await ctx.newPage();
  await signInOk(page, key);
  return { ctx, page };
}

test.describe('audit log and welcome tour', () => {
  test('the admin sees who changed a limit; a resident has no audit screen', async ({ browser }) => {
    const a = await as(browser, 'admin1');
    await a.page.getByRole('link', { name: 'Electricity', exact: true }).click();
    await a.page.getByLabel('Power limit (W)').fill('7000');
    await a.page.getByRole('button', { name: 'Save limit' }).click();
    await expect(a.page.getByText('Power limit saved.')).toBeVisible();
    await a.page.goto('/audit');
    await expect(a.page.getByRole('heading', { name: 'Audit', level: 1 })).toBeVisible();
    await expect(a.page.getByText('Changed the power limit').first()).toBeVisible();
    await a.ctx.close();

    const r = await as(browser, 'resident');
    await r.page.goto('/audit');
    await expect(r.page.getByRole('heading', { name: 'Audit', level: 1 })).toHaveCount(0);
    await r.ctx.close();
  });

  test('the welcome tour shows once, then More can show it again', async ({ browser }) => {
    const r = await as(browser, 'resident', true);
    const tour = r.page.getByRole('dialog', { name: 'Welcome tour' });
    await expect(tour).toBeVisible();
    await expect(tour).toContainText('only while the app is open');
    await tour.getByRole('button', { name: 'Got it' }).click();
    await expect(tour).toHaveCount(0);
    await r.page.reload();
    await expect(r.page.getByRole('navigation')).toBeVisible();
    await expect(tour).toHaveCount(0);
    await r.page.getByRole('navigation').getByRole('link', { name: 'More', exact: true }).click();
    await r.page.getByRole('button', { name: 'Show the welcome tour again' }).click();
    await expect(tour).toBeVisible();
    await r.ctx.close();
  });
});
