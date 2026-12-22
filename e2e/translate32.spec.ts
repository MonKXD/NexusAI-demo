import { expect, test } from '@playwright/test';
import { signInOk } from './helpers';

test.describe('Translations of the Phase 28-31 screens (Phase 32)', () => {
  test('Hindi shows the monthly attendance card and the helper photo buttons', async ({ page }, info) => {
    await signInOk(page, 'resident');
    await page.evaluate(() => localStorage.setItem('nexus.lang', 'hi'));
    await page.goto('/helpers');
    await expect(page.getByRole('heading', { name: 'मासिक उपस्थिति' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'CSV (Excel) के रूप में सहेजें' })).toBeVisible();
    await expect(page.getByRole('combobox', { name: 'महीना' }).locator('option').first()).not.toHaveText(/^[A-Za-z]+ \d{4}$/); // month names follow the language
    const name = `Meena ${info.project.name} ${Date.now() % 100000}`;
    await page.getByRole('textbox').first().fill(name);
    await page.getByRole('button').filter({ hasText: /कोड/ }).last().click();
    const card = page.locator('.helper-card', { hasText: name });
    await expect(card).toBeVisible();
    await expect(card.getByText('फ़ोटो जोड़ें')).toBeVisible();
    await expect(card.getByText('इसे केवल गार्ड देखता है')).toBeVisible();
  });
});
