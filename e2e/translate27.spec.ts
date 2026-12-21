import { expect, test } from '@playwright/test';
import { signInOk } from './helpers';

test.describe('Translations of the newer screens (Phase 27)', () => {
  test('Hindi shows on SOS, Events, Notice board, Contacts, Helpers and Move', async ({ page }) => {
    await signInOk(page, 'resident');
    await page.evaluate(() => localStorage.setItem('nexus.lang', 'hi'));
    await page.goto('/sos');
    await expect(page.getByText('SOS भेजने के लिए दबाए रखें')).toBeVisible();
    await page.goto('/events');
    await expect(page.getByRole('heading', { name: 'कार्यक्रम', level: 1 })).toBeVisible();
    await page.goto('/notices');
    await expect(page.getByRole('heading', { name: 'सूचना पट्ट', level: 1 })).toBeVisible();
    await page.goto('/contacts');
    await expect(page.getByRole('heading', { name: 'संपर्क', level: 1 })).toBeVisible();
    await page.goto('/helpers');
    await expect(page.getByRole('heading', { name: 'घरेलू सहायक', level: 1 })).toBeVisible();
    await page.goto('/moves');
    await expect(page.getByRole('heading', { name: 'आना / जाना (मूव इन / आउट)', level: 1 })).toBeVisible();
  });
  test('the admin sees the move checklist and export screens in Gujarati', async ({ page }) => {
    await signInOk(page, 'admin1');
    await page.evaluate(() => localStorage.setItem('nexus.lang', 'gu'));
    await page.goto('/moves');
    await expect(page.getByRole('button', { name: 'ચેકલિસ્ટ શરૂ કરો' })).toBeVisible();
    await page.goto('/export');
    await expect(page.getByRole('heading', { name: 'ડેટા એક્સપોર્ટ કરો', level: 1 })).toBeVisible();
  });
});
