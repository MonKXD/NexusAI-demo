import { expect, test, type Browser, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { signInOk } from './helpers';

async function as(browser: Browser, key: string): Promise<Page> {
  const p = await (await browser.newContext()).newPage();
  await signInOk(p, key);
  return p;
}
async function save(p: Page, title: string): Promise<string> {
  const dl = p.waitForEvent('download');
  await p.getByRole('button', { name: `Save as file: ${title}` }).click();
  const d = await dl;
  return readFileSync((await d.path())!, 'utf8');
}

test.describe('Export data (Phase 23)', () => {
  test('the admin saves all five files as CSV and each export is recorded', async ({ browser }) => {
    const a = await as(browser, 'admin1');
    await a.goto('/export');
    await expect(a.getByRole('heading', { name: 'Export data', level: 1 })).toBeVisible();
    const people = await save(a, 'People');
    expect(people.startsWith('\ufeffName,Flat,Role\r\n')).toBe(true);
    expect(people).toContain('Ravi Resident');
    expect(people).not.toMatch(/@e2e\.test/);
    await expect(a.getByText(/^Saved \d+ rows\.$/).first()).toBeVisible();
    expect(await save(a, 'Bills and payments')).toContain('Flat,Month,Kind,Title,Amount (Rs)');
    expect(await save(a, 'Complaints')).toContain('Title,Type,Status,Flat,Filed by,Assigned to');
    const helpers = await save(a, 'Helpers');
    expect(helpers).toContain('Name,Type,Flat,Added by,Active');
    expect(helpers).not.toMatch(/\b\d{6}\b/);
    expect(await save(a, 'Helper gate log')).toContain('When,Helper,Type,Flat,Result,Reason,Guard');
    await a.goto('/audit');
    await expect(a.getByText('Saved data to a file').first()).toBeVisible();
  });

  test('the accountant can save bills only; residents and guards have no page', async ({ browser }) => {
    const acc = await as(browser, 'accountant');
    await acc.goto('/export');
    await expect(acc.getByRole('button', { name: 'Save as file: Bills and payments' })).toBeVisible();
    await expect(acc.getByRole('button', { name: 'Save as file: People' })).toHaveCount(0);
    await expect(acc.getByRole('button', { name: 'Save as file: Complaints' })).toHaveCount(0);
    expect(await save(acc, 'Bills and payments')).toContain('Flat,Month,Kind');
    for (const key of ['resident', 'guard', 'visitor']) {
      const p = await as(browser, key);
      await p.goto('/export');
      await expect(p.getByRole('heading', { name: 'Export data', level: 1 })).toHaveCount(0);
    }
  });
});
