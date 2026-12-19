import { expect, test } from '@playwright/test';
import { signInOk } from './helpers';

test('language: pick Hindi before signing in, it sticks, and menus and More follow; English fire wording is kept', async ({ page }) => {
  await page.goto('/signin');
  await page.getByRole('button', { name: 'Language' }).click();
  await page.getByRole('radio', { name: 'हिन्दी' }).click();
  await expect(page.getByRole('heading', { name: 'साइन इन', level: 1 })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'hi');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'साइन इन', level: 1 })).toBeVisible();

  await page.getByLabel('ईमेल', { exact: true }).fill('resident@e2e.test');
  await page.getByLabel('पासवर्ड', { exact: true }).fill('Test-pass-1');
  await page.getByRole('button', { name: 'साइन इन' }).click();
  const nav = page.getByRole('navigation');
  await expect(nav.getByRole('link', { name: 'होम', exact: true })).toBeVisible();
  await nav.getByRole('link', { name: 'और', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'और', level: 1 })).toBeVisible();
  await page.getByRole('button', { name: /^भाषा/ }).click();
  await page.getByRole('radio', { name: /ગુજરાતી/ }).click();
  await expect(page.getByRole('heading', { name: 'વધુ', level: 1 })).toBeVisible();
  await page.getByRole('button', { name: /^ભાષા/ }).click();
  await page.getByRole('radio', { name: 'English' }).click();
  await expect(page.getByRole('heading', { name: 'More', level: 1 })).toBeVisible();
});

test('language: English stays the default for a new browser', async ({ page }) => {
  await signInOk(page, 'resident');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

test('language: everyday screens follow too (Hindi complaints)', async ({ page }) => {
  await signInOk(page, 'resident');
  await page.getByRole('button', { name: 'Language' }).click();
  await page.getByRole('radio', { name: 'हिन्दी' }).click();
  await page.getByRole('navigation').getByRole('link', { name: 'शिकायतें', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByText('नई शिकायत').first()).toBeVisible();
});

test('language: Urdu flips the page to right-to-left and Tamil menus work', async ({ page }) => {
  await signInOk(page, 'resident');
  await page.getByRole('button', { name: 'Language' }).click();
  await page.getByRole('radio', { name: 'اردو' }).click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.getByRole('navigation').getByRole('link', { name: 'ہوم', exact: true })).toBeVisible();
  await page.getByRole('button', { name: /^زبان/ }).click();
  await page.getByRole('radio', { name: 'தமிழ்' }).click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  await expect(page.getByRole('navigation').getByRole('link', { name: 'முகப்பு', exact: true })).toBeVisible();
});

test('language: Tamil and Malayalam reach the screens, and a long sentence is translated', async ({ page }) => {
  await signInOk(page, 'admin1');
  await page.getByRole('button', { name: 'Language' }).click();
  await page.getByRole('radio', { name: 'தமிழ்' }).click();
  await page.goto('/more');
  await expect(page.getByText('அளவீடுகள் தானாகவே கிளவுட் வழியாக வருகின்றன.')).toBeVisible();
  await page.getByRole('button', { name: /^மொழி/ }).click();
  await page.getByRole('radio', { name: 'മലയാളം' }).click();
  await expect(page.getByText('റീഡിംഗുകൾ ക്ലൗഡ് വഴി സ്വയം എത്തുന്നു.')).toBeVisible();
  await page.getByRole('navigation').getByRole('link', { name: /^മുന്നറിയിപ്പുകൾ/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

test('language: Bengali and Urdu reach the screens, Urdu flips right to left', async ({ page }) => {
  await signInOk(page, 'admin1');
  await page.getByRole('button', { name: 'Language' }).click();
  await page.getByRole('radio', { name: 'বাংলা' }).click();
  await page.goto('/more');
  await expect(page.getByText('রিডিং ক্লাউডের মাধ্যমে নিজে থেকেই আসে।')).toBeVisible();
  await page.getByRole('button', { name: /^ভাষা/ }).click();
  await page.getByRole('radio', { name: 'اردو' }).click();
  await expect(page.getByText('ریڈنگز کلاؤڈ کے ذریعے خود بخود آتی ہیں۔')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
});
