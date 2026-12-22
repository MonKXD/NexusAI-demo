import { expect, test, type Browser, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { signInOk } from './helpers';

async function as(browser: Browser, key: string): Promise<Page> {
  const p = await (await browser.newContext({ acceptDownloads: true })).newPage();
  await signInOk(p, key);
  return p;
}

test.describe('Monthly attendance (Phase 31)', () => {
  test('the resident saves this month as CSV and PDF; the CSV shows the day, first IN and last OUT of only their helper', async ({ browser }, info) => {
    test.setTimeout(100_000);
    const name = `Kamla ${info.project.name} ${Date.now() % 100000}`;
    const res = await as(browser, 'resident');
    await res.goto('/helpers');
    await res.getByLabel('Name', { exact: true }).fill(name);
    await res.getByRole('button', { name: 'Add and get code' }).click();
    const card = res.locator('.helper-card', { hasText: name });
    await expect(card).toBeVisible();
    const code = (await card.locator('.helper-code').innerText()).replace(/\D/g, '');

    const guard = await as(browser, 'guard');
    await guard.goto('/helpers');
    for (const [btn, done] of [['Log IN', 'Logged IN'], ['Log OUT', 'Logged OUT']]) {
      await guard.getByLabel('Pass code').fill(code);
      await guard.getByRole('button', { name: 'Check code' }).click();
      await guard.getByRole('button', { name: btn, exact: true }).click();
      await expect(guard.getByText(done)).toBeVisible();
    }

    await expect(res.getByRole('heading', { name: 'Monthly attendance' })).toBeVisible();
    await expect(res.getByRole('combobox', { name: 'Month' }).locator('option')).toHaveCount(12);
    await expect(card.getByText('Days present this month:')).toContainText('1');
    const [dl] = await Promise.all([res.waitForEvent('download'), res.getByRole('button', { name: 'Save as CSV (Excel)' }).click()]);
    expect(dl.suggestedFilename()).toMatch(/^nexus-helper-attendance-\d{4}-\d{2}\.csv$/);
    const csv = readFileSync((await dl.path())!, 'utf8');
    const today = new Date().getDate();
    const line = csv.split('\r\n').find((l) => l.startsWith(`${name},`))!;
    expect(line, 'a line for the new helper').toBeTruthy();
    expect(line.split(',')[3]).toBe('1');
    expect(line.split(',')[4]).toMatch(/^\d+:\d{2}$/); // hours
    expect(line.split(',')[4 + today]).toBe('✓');
    expect(csv).toMatch(new RegExp(`${name},\\d{4}-\\d{2}-\\d{2},[A-Z][a-z]{2},\\d{2}:\\d{2},\\d{2}:\\d{2},\\d+:\\d{2}`));
    expect(csv).not.toContain('Gita'); // no guard names, no other residents' helpers
    await expect(res.getByText('Saved. Check your downloads.')).toBeVisible();

    const [pdf] = await Promise.all([res.waitForEvent('download'), res.getByRole('button', { name: 'Save as PDF (print)' }).click()]);
    expect(pdf.suggestedFilename()).toMatch(/^nexus-helper-attendance-\d{4}-\d{2}\.pdf$/);
    const bytes = readFileSync((await pdf.path())!);
    expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');

    // An earlier month has no entries for this new helper.
    const sel = res.getByRole('combobox', { name: 'Month' });
    await sel.selectOption({ index: 1 });
    const [old] = await Promise.all([res.waitForEvent('download'), res.getByRole('button', { name: 'Save as CSV (Excel)' }).click()]);
    const oldLine = readFileSync((await old.path())!, 'utf8').split('\r\n').find((l) => l.startsWith(`${name},`))!;
    expect(oldLine.split(',')[3]).toBe('0');
  });

  test('only a resident sees it; the guard and admin do not', async ({ browser }) => {
    for (const key of ['guard', 'admin1']) {
      const p = await as(browser, key);
      await p.goto('/helpers');
      await expect(p.getByRole('heading', { name: 'Helpers', level: 1 })).toBeVisible();
      await expect(p.getByRole('heading', { name: 'Monthly attendance' })).toHaveCount(0);
    }
  });
});
