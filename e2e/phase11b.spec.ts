import { expect, test, type Browser } from '@playwright/test';
import { signInOk } from './helpers';

async function as(browser: Browser, key: string) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await signInOk(page, key);
  return { ctx, page };
}
const nav = (page: import('@playwright/test').Page, name: string) => page.getByRole('navigation').getByRole('link', { name, exact: true });

test.describe('forecasts, Google Calendar links and Gmail (Phase 11b)', () => {
  test('water shows a labelled estimate for the week and a tank estimate card', async ({ browser }) => {
    const r = await as(browser, 'resident');
    await r.page.getByRole('link', { name: 'Water', exact: true }).click();
    const week = r.page.getByRole('region', { name: /Next 7 days/ });
    await expect(week).toBeVisible();
    await expect(week.getByText('Estimate', { exact: true })).toBeVisible();
    await expect(week.getByText(/^[\d,]+ L$/)).toBeVisible(); // the seeded history is real (not demo), so there is a figure
    await expect(week.getByText(/not a promise/)).toBeVisible();
    await expect(week.getByRole('img', { name: /Estimate for the next 7 days/ })).toBeVisible();
    await expect(week.getByText('Solid bars are real days. Dashed bars are the estimate.')).toBeVisible();
    const tank = r.page.getByRole('region', { name: /Tank estimate/ });
    await expect(tank).toBeVisible();
    await expect(tank.getByText('Estimate', { exact: true })).toBeVisible();
    await r.ctx.close();
  });

  test('electricity shows the weekly estimate in kWh', async ({ browser }) => {
    const a = await as(browser, 'facility');
    await a.page.getByRole('link', { name: 'Electricity', exact: true }).click();
    const week = a.page.getByRole('region', { name: /Next 7 days/ });
    await expect(week.getByText(/^[\d,.]+ kWh$/)).toBeVisible();
    await a.ctx.close();
  });

  test('a resident can add an unpaid bill to Google Calendar', async ({ browser }, info) => {
    const title = `Cal charge ${info.project.name} ${Date.now()}`;
    const acc = await as(browser, 'accountant');
    await nav(acc.page, 'Invoices').click();
    await acc.page.getByLabel('Flat', { exact: true }).fill('A-1');
    await acc.page.getByLabel('What is it for?').fill(title);
    await acc.page.getByLabel('Charge amount (₹)').fill('420');
    await acc.page.getByLabel('Charge due date').fill('2030-03-09');
    await acc.page.getByRole('button', { name: 'Add charge' }).click();
    await expect(acc.page.locator('p[role="status"]').first()).toContainText('Charge added to flat A-1.');
    const r = await as(browser, 'resident');
    await r.page.getByRole('link', { name: 'Pay maintenance' }).click();
    const bill = r.page.getByRole('listitem', { name: new RegExp(`^Bill ${title}`) });
    const link = bill.getByRole('link', { name: /Add due date of .* to Google Calendar/ });
    await expect(link).toHaveAttribute('href', /^https:\/\/calendar\.google\.com\/calendar\/render\?action=TEMPLATE&text=Pay\+.*&dates=20300309%2F20300310/);
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', /noopener/);
    await acc.ctx.close(); await r.ctx.close();
  });

  test('a visitor pass has a calendar link without the pass code', async ({ browser }, info) => {
    const name = `Cal visitor ${info.project.name} ${Date.now()}`;
    const r = await as(browser, 'resident');
    await r.page.getByRole('link', { name: 'Visitor passes' }).click();
    await r.page.getByLabel('Visitor name').fill(name);
    await r.page.getByRole('button', { name: /^Create pass/ }).click();
    const card = r.page.getByLabel(`Gate pass for ${name}`);
    const link = card.getByRole('link', { name: `Add visit of ${name} to Google Calendar` });
    await expect(link).toHaveAttribute('href', /^https:\/\/calendar\.google\.com\/calendar\/render\?action=TEMPLATE&text=Visitor%3A\+Cal\+visitor/);
    const code = (await card.locator('code.pass-code').textContent()) ?? '';
    expect(code.length).toBeGreaterThan(3);
    expect(decodeURIComponent((await link.getAttribute('href')) ?? '')).not.toContain(code);
    await r.ctx.close();
  });

  test('e-mail with Gmail is admin only and says "not set up" until a Google client id is added', async ({ browser }, info) => {
    const title = `Mail charge ${info.project.name} ${Date.now()}`;
    const acc = await as(browser, 'accountant');
    await nav(acc.page, 'Invoices').click();
    await acc.page.getByLabel('Flat', { exact: true }).fill('A-1');
    await acc.page.getByLabel('What is it for?').fill(title);
    await acc.page.getByLabel('Charge amount (₹)').fill('150');
    await acc.page.getByLabel('Charge due date').fill('2020-03-05');
    await acc.page.getByRole('button', { name: 'Add charge' }).click();
    await expect(acc.page.locator('p[role="status"]').first()).toContainText('Charge added to flat A-1.');
    await nav(acc.page, 'Reminders').click();
    const row = acc.page.getByRole('listitem').filter({ hasText: 'Flat A-1' }).filter({ hasText: title });
    await expect(row).toBeVisible();
    await expect(row.getByText(/E-mail with Gmail/)).toHaveCount(0); // the accountant cannot see e-mail addresses
    const ad = await as(browser, 'admin1');
    await ad.page.getByRole('link', { name: 'Reminders' }).click();
    const arow = ad.page.getByRole('listitem').filter({ hasText: 'Flat A-1' }).filter({ hasText: title });
    await expect(arow.getByText('E-mail with Gmail: not set up yet (see docs/GOOGLE.md).')).toBeVisible();
    await acc.ctx.close(); await ad.ctx.close();
  });
});
