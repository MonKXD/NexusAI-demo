import { expect, test } from '@playwright/test';
import { signInOk } from './helpers';

test.describe('problem report', () => {
  test('a window error is recorded privately, with the email removed, and can be cleared', async ({ page }) => {
    await signInOk(page, 'resident');
    await page.goto('/more');
    await expect(page.getByText('No problems recorded.')).toBeVisible();
    await page.evaluate(() => { setTimeout(() => { throw new Error('Could not load for jane.doe@example.com at https://x.test/a?token=secret123'); }, 0); });
    const card = page.getByRole('region', { name: 'Problem report' });
    await expect(card.getByText(/Could not load for \[email\]/)).toBeVisible();
    await expect(card).not.toContainText('jane.doe');
    await expect(card).not.toContainText('secret123');
    await expect(card.getByRole('button', { name: 'Copy report' })).toBeEnabled();
    await card.getByRole('button', { name: 'Clear' }).click();
    await expect(page.getByText('No problems recorded.')).toBeVisible();
  });

  test('an unhandled promise problem is also recorded', async ({ page }) => {
    await signInOk(page, 'resident');
    await page.goto('/more');
    await page.evaluate(() => { void Promise.reject(new Error('Sync failed')); });
    await expect(page.getByRole('region', { name: 'Problem report' }).getByText(/Sync failed/)).toBeVisible();
  });
});
