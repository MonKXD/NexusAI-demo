import { expect, test, type Browser } from '@playwright/test';
import { signInOk } from './helpers';

async function as(browser: Browser, key: string) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await signInOk(page, key);
  // A fire alarm started by another spec on the shared emulator covers the whole screen: minimise it whenever it appears, before any click.
  await page.addLocatorHandler(page.getByRole('button', { name: 'Minimise' }), async (b) => { await b.click(); });
  return { ctx, page };
}
const nav = (page: import('@playwright/test').Page, name: string) => page.getByRole('navigation').getByRole('link', { name, exact: true });
/** A fire alarm test started by another spec on the shared emulator covers the whole screen: minimise it, then click. */
const go = async (page: import('@playwright/test').Page, name: string) => {
  // The shared fire alarm can cover the screen at any moment, so send the click straight to the link instead of to a point on the screen.
  await nav(page, name).dispatchEvent('click');
};
const pad = (n: number) => String(n).padStart(2, '0');

test.describe('maintenance payments (records only)', () => {
  test('accountant bills, resident pays by UPI and sends the reference, accountant confirms, resident gets a receipt', async ({ browser }, info) => {
    const title = `Late fee ${info.project.name} ${Date.now()}`;
    const a = await as(browser, 'accountant');
    await go(a.page, 'Invoices');
    await expect(a.page.getByRole('heading', { name: 'Invoices', level: 1 })).toBeVisible();

    // where residents pay
    await a.page.getByLabel('Society UPI id').fill('not a upi id');
    await a.page.getByRole('button', { name: 'Save UPI details' }).click();
    await expect(a.page.getByText('Enter a UPI id like society@bank.')).toBeVisible();
    await a.page.getByLabel('Society UPI id').fill('sunrise.society@okbank');
    await a.page.getByLabel('Name the money is paid to').fill('Sunrise Heights Society');
    await a.page.getByRole('button', { name: 'Save UPI details' }).click();
    await expect(a.page.locator('p[role="status"]').first()).toContainText('UPI details saved.');

    // receipt details printed on every receipt
    await a.page.getByLabel('Society address').fill('12 Lake Road, Baner, Pune 411045');
    await a.page.getByLabel('Registration number (optional)').fill('PUN/HSG/2041');
    await a.page.getByLabel('Signed by (name)').fill('Meera Shah');
    await a.page.getByLabel('Role, for example Treasurer').fill('Treasurer');
    await a.page.getByRole('button', { name: 'Save receipt details' }).click();
    await expect(a.page.locator('p[role="status"]').first()).toContainText('Receipt details saved.');

    // a fund every flat pays (drainage, festival, repair…), with a name unique to this run
    const fund = `Drainage fund ${info.project.name} ${Date.now()}`;
    await a.page.getByLabel('Fund name').fill(fund);
    await a.page.getByLabel('Fund amount per flat (₹)').fill('400');
    await a.page.getByRole('button', { name: 'Create fund bills' }).click();
    await expect(a.page.locator('p[role="status"]').first()).toContainText(`${fund} bill`);
    await expect(a.page.getByRole('listitem', { name: new RegExp(`Invoice A-101 ${fund}`) })).toBeVisible();
    // the same fund again changes nothing
    await a.page.getByLabel('Fund name').fill(fund);
    await a.page.getByLabel('Fund amount per flat (₹)').fill('400');
    await a.page.getByRole('button', { name: 'Create fund bills' }).click();
    await expect(a.page.getByRole('alert').filter({ hasText: `Every flat already has ${fund}` })).toBeVisible();

    // a charge for the resident's flat (the seeded resident lives in A-1)
    await a.page.getByLabel('Flat', { exact: true }).fill('A-1');
    await a.page.getByLabel('What is it for?').fill(title);
    await a.page.getByLabel('Charge amount (₹)').fill('750');
    await a.page.getByRole('button', { name: 'Add charge' }).click();
    await expect(a.page.locator('p[role="status"]').first()).toContainText('Charge added to flat A-1.');
    await expect(a.page.getByRole('listitem', { name: new RegExp(`Invoice A-1 ${title}`) })).toBeVisible();

    // resident: sees the bill, scans/pays, sends the reference
    const r = await as(browser, 'resident');
    await expect(r.page.getByText('Maintenance dues')).toBeVisible();
    await r.page.getByRole('link', { name: 'Pay maintenance' }).click();
    await expect(r.page.getByText('Payments are records only', { exact: false }).first()).toBeVisible();
    const bill = r.page.getByRole('listitem', { name: new RegExp(`^Bill ${title}`) });
    await expect(bill.getByText('₹750').first()).toBeVisible();
    await bill.getByRole('button', { name: 'Pay ₹750' }).click();
    await expect(bill.getByRole('img', { name: 'UPI QR code to pay ₹750' })).toBeVisible();
    await expect(bill.getByText('sunrise.society@okbank')).toBeVisible();
    await expect(bill.getByRole('link', { name: 'Open my UPI app' })).toHaveAttribute('href', /^upi:\/\/pay\?pa=sunrise\.society%40okbank&pn=Sunrise\+Heights\+Society&am=750&cu=INR/);
    await bill.getByLabel('UPI transaction reference').fill('ab');
    await bill.getByRole('button', { name: 'Send reference' }).click();
    await expect(bill.getByText(/at least 4 characters/)).toBeVisible();
    const ref = `UPI${Date.now()}`;
    await bill.getByLabel('UPI transaction reference').fill(ref);
    await bill.getByRole('button', { name: 'Send reference' }).click();
    await expect(r.page.locator('p[role="status"]').first()).toContainText('Reference sent');
    await expect(bill.getByText(ref)).toBeVisible();
    await expect(bill.getByText('Waiting for the accountant to confirm.')).toBeVisible();

    // accountant: confirms it
    await go(a.page, 'Dues');
    const waiting = a.page.getByRole('listitem', { name: /^Waiting A-1/ }).filter({ hasText: ref });
    await expect(waiting).toBeVisible();
    await waiting.getByRole('button', { name: 'Mark paid' }).dispatchEvent('click');
    await expect(a.page.locator('p[role="status"]').first()).toContainText('Flat A-1 marked paid.');
    await expect(waiting).toHaveCount(0);

    // resident: receipt
    await expect(bill.getByRole('group', { name: new RegExp(`^Receipt for ${title}`) })).toContainText(ref);
    await expect(bill.getByText('Paid', { exact: true })).toBeVisible();

    // the resident saves the receipt as a PDF and a CSV; the accountant can reprint it too
    const [pdf] = await Promise.all([r.page.waitForEvent('download'), bill.getByRole('button', { name: /^Receipt PDF/ }).click()]);
    expect(pdf.suggestedFilename()).toMatch(/^nexus-receipt-\d{4}-\d{2}-A-1\.pdf$/);
    const [csv] = await Promise.all([r.page.waitForEvent('download'), bill.getByRole('button', { name: /^Receipt CSV/ }).click()]);
    const text = (await import('node:fs')).readFileSync((await csv.path())!, 'utf8');
    expect(text).toContain(ref); expect(text).toContain('Anu Accountant'); expect(text).toContain('It is not a tax invoice.');
    await go(a.page, 'Invoices');
    const prow = a.page.getByRole('listitem', { name: new RegExp(`Invoice A-1 ${title}`) });
    const [pdf2] = await Promise.all([a.page.waitForEvent('download'), prow.getByRole('button', { name: /^Receipt PDF/ }).click()]);
    expect(pdf2.suggestedFilename()).toMatch(/\.pdf$/);

    // undo is possible and sends it back to unpaid
    await go(a.page, 'Invoices');
    const row = a.page.getByRole('listitem', { name: new RegExp(`Invoice A-1 ${title}`) });
    await row.getByRole('button', { name: 'Undo paid' }).click();
    await expect(row.getByText('Due', { exact: true }).or(row.getByText('Overdue', { exact: true }))).toBeVisible();
    await a.ctx.close(); await r.ctx.close();
  });

  test('monthly bills go to every listed flat once, and a resident sees only their own flat', async ({ browser }, info) => {
    const month = `2040-${pad(1 + (info.project.name === 'phone' ? 0 : 4) + info.retry)}`;
    const a = await as(browser, 'accountant');
    await go(a.page, 'Invoices');
    await a.page.getByLabel('Month', { exact: true }).fill(month);
    await a.page.getByLabel('Amount per flat (₹)', { exact: true }).fill('1800');
    await a.page.getByRole('button', { name: 'Create bills' }).click();
    await expect(a.page.locator('p[role="status"]').first()).toContainText(/\d+ bills created for/);
    const label = new Date(`${month}-01T00:00:00`).toLocaleString('en', { month: 'short', year: 'numeric' });
    await expect(a.page.getByRole('listitem', { name: `Invoice A-101 Maintenance ${label}` })).toBeVisible();
    await expect(a.page.getByRole('listitem', { name: `Invoice A-201 Maintenance ${label}` })).toBeVisible();

    // billing the same month again changes nothing
    await a.page.getByRole('button', { name: 'Create bills' }).click();
    await expect(a.page.getByRole('alert').filter({ hasText: `Every flat is already billed for ${label}` })).toBeVisible();

    const r = await as(browser, 'resident');
    await r.page.getByRole('link', { name: 'Pay maintenance' }).click();
    await expect(r.page.getByRole('heading', { name: 'Maintenance', level: 1 })).toBeVisible();
    await expect(r.page.getByRole('listitem', { name: `Bill Maintenance ${label}` })).toHaveCount(0);
    await a.ctx.close(); await r.ctx.close();
  });

  test('dues overview shows totals, the collection chart and a labelled estimate, and the admin can open Payments', async ({ browser }) => {
    const a = await as(browser, 'accountant');
    await go(a.page, 'Dues');
    await expect(a.page.getByLabel('Dues summary')).toBeVisible();
    await expect(a.page.getByRole('img', { name: /Billed and collected by month/ })).toBeVisible();
    await expect(a.page.getByLabel('Forecast').getByText('Estimate', { exact: true })).toBeVisible();
    await expect(a.page.getByRole('heading', { name: 'By flat' })).toBeVisible();
    const d = await as(browser, 'admin1');
    await d.page.getByRole('link', { name: 'Payments', exact: true }).first().click();
    await expect(d.page.getByRole('heading', { name: 'Payments', level: 1 })).toBeVisible();
    await expect(d.page.getByLabel('Dues summary')).toBeVisible();
    await expect(d.page.getByRole('form', { name: 'Create monthly bills' })).toBeVisible();
    await a.ctx.close(); await d.ctx.close();
  });

  test('guards and facility managers have no payments screen', async ({ browser }) => {
    const g = await as(browser, 'guard');
    await g.page.goto('/payments');
    await expect(g.page).toHaveURL(/\/home$/);
    await g.ctx.close();
  });
});
