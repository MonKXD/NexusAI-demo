import { expect, type Page } from '@playwright/test';
import { PASSWORD, emailOf } from './seed';

export async function signInAs(page: Page, key: string, password = PASSWORD) {
  await page.goto('/signin');
  await page.getByLabel('Email', { exact: true }).fill(emailOf(key));
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

export async function signInOk(page: Page, key: string) {
  await signInAs(page, key);
  await expect(page.getByRole('navigation')).toBeVisible();
}

let n = 0;
/** A fresh email per test run so the phone and laptop projects never collide. */
export const freshEmail = (tag: string, project: string) => `${tag}-${project}-${Date.now()}-${n++}@e2e.test`;

export async function signUpUi(page: Page, o: { name: string; email: string; society: string; flat?: string; role?: string }) {
  await page.goto('/signup');
  await page.getByLabel('Full name', { exact: true }).fill(o.name);
  await page.getByLabel('Email', { exact: true }).fill(o.email);
  await page.getByLabel('Phone', { exact: true }).fill('9876543210');
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await expect(page.getByRole('option', { name: o.society })).toHaveCount(1);
  await page.getByLabel(/^Society/).selectOption({ label: o.society });
  await page.getByLabel('Flat', { exact: true }).fill(o.flat ?? 'B-402');
  if (o.role) await page.getByLabel(/^I am joining as/).selectOption({ label: o.role });
  await page.getByRole('button', { name: 'Create account' }).click();
}
