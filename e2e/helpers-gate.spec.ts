import { expect, test, type Browser, type Page } from '@playwright/test';
import { signInOk } from './helpers';

async function as(browser: Browser, key: string): Promise<Page> {
  const p = await (await browser.newContext()).newPage();
  await signInOk(p, key);
  return p;
}

test.describe('Domestic helpers (Phase 21)', () => {
  test('resident adds a helper, guard logs IN, resident is told and counts the day; stop blocks; admin sees all', async ({ browser }, info) => {
    const name = `Sunita ${info.project.name} ${Date.now() % 100000}`;
    const res = await as(browser, 'resident');
    await res.goto('/helpers');
    await expect(res.getByRole('heading', { name: 'Helpers', level: 1 })).toBeVisible();
    await res.getByLabel('Name', { exact: true }).fill(name);
    await res.getByRole('combobox', { name: 'Type' }).selectOption({ label: 'Cook' });
    await res.getByRole('button', { name: 'Add and get code' }).click();
    const card = res.locator('.helper-card', { hasText: name });
    await expect(card).toBeVisible();
    const code = (await card.locator('.helper-code').innerText()).replace(/\D/g, '');
    expect(code).toMatch(/^\d{6}$/);
    await expect(card.getByText('Days present this month:')).toContainText('0');

    const guard = await as(browser, 'guard');
    await guard.goto('/helpers');
    await guard.getByLabel('Pass code').fill(code.slice(0, 3) + ' ' + code.slice(3));
    await guard.getByRole('button', { name: 'Check code' }).click();
    await expect(guard.getByText(name)).toBeVisible();
    await guard.getByRole('button', { name: 'Log IN' }).click();
    await expect(guard.getByText('Logged IN')).toBeVisible();

    await expect(card.getByText('Days present this month:')).toContainText('1');
    await res.goto('/alerts');
    await expect(res.getByText(`${name} (Cook) has arrived`)).toBeVisible();
    await res.goto('/helpers');

    await card.getByRole('button', { name: `Stop ${name}` }).click();
    await expect(card.getByText('Stopped', { exact: true })).toBeVisible();
    // the stop reaches the server a moment after the chip changes, so ask again until the guard sees it
    await expect(async () => {
      await guard.getByLabel('Pass code').fill(code);
      await guard.getByRole('button', { name: 'Check code' }).click();
      await expect(guard.getByText('Do not let in')).toBeVisible({ timeout: 1500 });
    }).toPass({ timeout: 15000 });
    await expect(guard.getByRole('button', { name: 'Log IN' })).toHaveCount(0);
    await guard.getByRole('button', { name: 'Record this refusal' }).click();
    await expect(guard.getByText('Refusal recorded')).toBeVisible();

    const admin = await as(browser, 'admin1');
    await admin.goto('/helpers');
    await expect(admin.getByText(new RegExp(`${name}.*Cook`))).toBeVisible();
    await expect(admin.getByText(code)).toHaveCount(0);
  });

  test('an unknown code is refused and cannot be logged in; a visitor has no page', async ({ browser }) => {
    const guard = await as(browser, 'guard');
    await guard.goto('/helpers');
    await guard.getByLabel('Pass code').fill('12');
    await guard.getByRole('button', { name: 'Check code' }).click();
    await expect(guard.getByText('Enter the 6-digit pass code.')).toBeVisible();
    await guard.getByLabel('Pass code').fill('000001');
    await guard.getByRole('button', { name: 'Check code' }).click();
    await expect(guard.getByText('No helper has this code.')).toBeVisible();
    await expect(guard.getByRole('button', { name: 'Log IN' })).toHaveCount(0);
    const v = await as(browser, 'visitor');
    await v.goto('/helpers');
    await expect(v.getByRole('heading', { name: 'Helpers', level: 1 })).toHaveCount(0);
  });
});
