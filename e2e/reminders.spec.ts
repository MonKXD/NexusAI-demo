import { expect, test, type Browser } from '@playwright/test';
import { signInOk } from './helpers';

async function as(browser: Browser, key: string) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await signInOk(page, key);
  return { ctx, page };
}
const nav = (page: import('@playwright/test').Page, name: string | RegExp) => page.getByRole('navigation').getByRole('link', { name, exact: typeof name === 'string' });

test.describe('payment reminders and analytics (Phase 11a)', () => {
  test('accountant reminds an overdue flat, the resident sees the notice, and the message can be copied', async ({ browser }, info) => {
    const title = `Old charge ${info.project.name} ${Date.now()}`;
    const a = await as(browser, 'accountant');
    await a.ctx.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
    await nav(a.page, 'Invoices').click();
    await a.page.getByLabel('Flat', { exact: true }).fill('A-1');
    await a.page.getByLabel('What is it for?').fill(title);
    await a.page.getByLabel('Charge amount (₹)').fill('640');
    await a.page.getByLabel('Charge due date').fill('2020-01-05');
    await a.page.getByRole('button', { name: 'Add charge' }).click();
    await expect(a.page.locator('p[role="status"]').first()).toContainText('Charge added to flat A-1.');

    await nav(a.page, 'Reminders').click();
    await expect(a.page.getByRole('heading', { name: 'Reminders', level: 1 })).toBeVisible();
    const row = a.page.getByRole('listitem').filter({ hasText: 'Flat A-1' }).filter({ hasText: title });
    await expect(row).toBeVisible();
    await expect(row.getByText('Overdue')).toBeVisible();
    await row.getByRole('button', { name: 'Send notice to flat A-1' }).click();
    await expect(row.getByRole('status')).toContainText(/Notice sent|Already reminded today/);
    await expect(row.getByText('Reminded today', { exact: true })).toBeVisible();

    await row.getByRole('button', { name: 'Copy message for flat A-1' }).click();
    await expect(row.getByRole('button', { name: 'Copy message for flat A-1' })).toHaveText('Copied');

    const r = await as(browser, 'resident');
    await nav(r.page, /^Alerts/).click();
    await expect(r.page.getByText(/Payment overdue/).first()).toBeVisible();
    await r.page.getByText(/Payment overdue/).first().click();
    await expect(r.page).toHaveURL(/\/payments$/);
    await a.ctx.close(); await r.ctx.close();
  });

  test('a flat with nothing owed is not listed, and the admin can open reminders from Home', async ({ browser }) => {
    const ad = await as(browser, 'admin1');
    await ad.page.getByRole('link', { name: 'Reminders' }).click();
    await expect(ad.page.getByRole('heading', { name: 'Reminders', level: 1 })).toBeVisible();
    await expect(ad.page.getByText('Flat B-9')).toHaveCount(0);
    await ad.ctx.close();
  });

  test('the accountant can tick flats and send only to the ticked ones', async ({ browser }, info) => {
    const title = `Tick charge ${info.project.name} ${Date.now()}`;
    const a = await as(browser, 'accountant');
    await nav(a.page, 'Invoices').click();
    await a.page.getByLabel('Flat', { exact: true }).fill('A-1');
    await a.page.getByLabel('What is it for?').fill(title);
    await a.page.getByLabel('Charge amount (₹)').fill('310');
    await a.page.getByLabel('Charge due date').fill('2020-02-05');
    await a.page.getByRole('button', { name: 'Add charge' }).click();
    await expect(a.page.locator('p[role="status"]').first()).toContainText('Charge added to flat A-1.');
    await nav(a.page, 'Reminders').click();
    const send = a.page.getByRole('button', { name: /^Send notice to ticked/ });
    await expect(send).toBeDisabled();
    await a.page.getByRole('checkbox', { name: 'Tick flat A-1', exact: true }).check();
    await expect(send).toBeEnabled();
    await expect(send).toContainText('(1)');
    await a.page.getByRole('checkbox', { name: 'Tick flat A-1', exact: true }).uncheck();
    await expect(send).toBeDisabled();
    await a.page.getByRole('button', { name: 'Tick all' }).click();
    await send.click();
    await expect(a.page.getByRole('status').filter({ hasText: /Notice sent|Already reminded today/ }).first()).toBeVisible();
    await a.ctx.close();
  });

  test('analytics shows the payment summary and makes a PDF', async ({ browser }) => {
    const a = await as(browser, 'accountant');
    await a.page.getByRole('link', { name: 'Analytics' }).click();
    await expect(a.page.getByRole('heading', { name: 'Analytics', level: 1 })).toBeVisible();
    await expect(a.page.getByRole('heading', { name: 'Maintenance payments' })).toBeVisible();
    await expect(a.page.getByRole('heading', { name: 'Complaints' })).toHaveCount(0); // admin only
    await a.page.getByRole('button', { name: 'Last 12 months' }).click();
    await expect(a.page.getByRole('button', { name: 'Last 12 months' })).toHaveAttribute('aria-pressed', 'true');
    await expect(a.page.getByRole('list', { name: /last 12 months/ }).or(a.page.getByText('No bills in the last 12 months.'))).toBeVisible();
    const [dl] = await Promise.all([a.page.waitForEvent('download'), a.page.getByRole('button', { name: 'Download PDF' }).click()]);
    expect(dl.suggestedFilename()).toMatch(/^nexus-report-\d{8}\.pdf$/);
    await a.ctx.close();

    const ad = await as(browser, 'admin1');
    await ad.page.getByRole('link', { name: 'Analytics' }).click();
    await expect(ad.page.getByRole('heading', { name: 'Complaints' })).toBeVisible();
    await ad.ctx.close();
  });
});
