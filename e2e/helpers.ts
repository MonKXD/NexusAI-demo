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

/** Another test may set off the shared society's fire alarm: put its full-screen warning aside when it is in the way, as a person would. */
export async function minimiseFire(page: Page) {
  await page.addLocatorHandler(page.getByRole('button', { name: 'Minimise' }), async (b) => { await b.click(); });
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

/**
 * Waits for the app's own answer to an SOS: it tries each responder for up to 10 seconds, twice, so a slow test server can need up to 20.
 * "NOT sent" fails at once, and a slow send is printed, so a failure says which of the two it was.
 */
export async function sosSent(p: Page) {
  const from = Date.now(), sent = p.getByText(/SOS sent to your society/), refused = p.getByText('SOS was NOT sent.');
  await expect(sent.or(refused)).toBeVisible({ timeout: 22_000 });
  const ms = Date.now() - from;
  if (ms > 3000) console.log(`SOS answer took ${ms} ms`);
  expect(await refused.count(), `the app said "SOS was NOT sent" after ${ms} ms`).toBe(0);
}
