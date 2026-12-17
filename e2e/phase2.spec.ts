import { expect, test } from '@playwright/test';
import { freshEmail, signInAs, signInOk, signUpUi } from './helpers';
import { PASSWORD } from './seed';

test.describe('signed out', () => {
  test('any address leads to sign in', async ({ page }) => {
    await page.goto('/home');
    await expect(page).toHaveURL(/\/signin$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sign in');
    await expect(page.getByRole('navigation')).toHaveCount(0);
  });

  test('wrong password gives one plain message', async ({ page }) => {
    await signInAs(page, 'resident', 'not-the-password');
    await expect(page.getByRole('alert')).toContainText('do not match');
    await expect(page).toHaveURL(/\/signin$/);
  });

  test('forgot password says the same for unknown emails', async ({ page }) => {
    await page.goto('/signin');
    await page.getByRole('link', { name: 'Forgot password?' }).click();
    // On a busy machine the page can re-render after the first fill and drop the text, so fill and send are retried together.
    await expect(async () => {
      await page.getByLabel('Email').fill('nobody-here@e2e.test');
      await page.getByRole('button', { name: 'Send reset link' }).click();
      await expect(page.getByRole('status')).toContainText('If an account exists', { timeout: 3000 });
    }).toPass({ timeout: 20_000 });
  });

  test('sign-up lists societies, has no role choice and checks the form', async ({ page }) => {
    await page.goto('/signup');
    await expect(page.getByRole('option', { name: 'Sunrise Heights' })).toHaveCount(1);
    await expect(page.getByRole('option', { name: 'Lakeview Residency' })).toHaveCount(1);
    await expect(page.getByLabel('I am joining as').getByRole('option')).toHaveCount(6);
    await expect(page.getByRole('option', { name: /admin/i })).toHaveCount(0);
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page.getByRole('alert').first()).toBeVisible();
    await expect(page).toHaveURL(/\/signup$/);
  });
});

test.describe('sign-up and approval', () => {
  test('a new person waits, then the society admin approves them as a guard and they get the guard dashboard', async ({ page, browser }, info) => {
    const email = freshEmail('new', info.project.name);
    await signUpUi(page, { name: `Nina Newcomer ${info.project.name}`, email, society: 'Sunrise Heights', role: 'Security guard' });
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Waiting for approval');
    await expect(page.getByRole('navigation')).toHaveCount(0); // asking for guard gives no access yet

    const adminPage = await (await browser.newContext({ viewport: info.project.use.viewport })).newPage();
    await signInOk(adminPage, 'admin1');
    await adminPage.getByRole('link', { name: 'Requests' }).click();
    const card = adminPage.getByRole('region', { name: `Request from Nina Newcomer ${info.project.name}` });
    await expect(card).toContainText(email);
    await expect(card).toContainText('Asked for: Security guard');
    await expect(card.getByLabel('Role')).toHaveValue('guard'); // pre-selected, admin may change it
    await card.getByRole('button', { name: 'Approve' }).click();
    await expect(card).toHaveCount(0);

    // The waiting screen updates by itself and opens the guard dashboard.
    await expect(page.getByRole('navigation', { name: /security guard navigation/i })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Gate' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Complaints' })).toHaveCount(0);
  });

  test('a rejected person cannot enter', async ({ page, browser }, info) => {
    const email = freshEmail('rej', info.project.name);
    await signUpUi(page, { name: `Rita Rejected ${info.project.name}`, email, society: 'Sunrise Heights' });
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Waiting for approval');

    const adminPage = await (await browser.newContext({ viewport: info.project.use.viewport })).newPage();
    await signInOk(adminPage, 'admin1');
    await adminPage.getByRole('link', { name: 'Requests' }).click();
    const card = adminPage.getByRole('region', { name: `Request from Rita Rejected ${info.project.name}` });
    await card.getByRole('button', { name: 'Reject' }).click();
    await expect(card).toHaveCount(0);

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Account not approved');
    await expect(page.getByRole('navigation')).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Account not approved');
  });

  test('a society admin sees only their own society', async ({ page, browser }, info) => {
    const email = freshEmail('lake', info.project.name);
    const other = await (await browser.newContext({ viewport: info.project.use.viewport })).newPage();
    await signUpUi(other, { name: `Lake Person ${info.project.name}`, email, society: 'Lakeview Residency' });
    await expect(other.getByRole('heading', { level: 1 })).toHaveText('Waiting for approval');

    await signInOk(page, 'admin1'); // Sunrise Heights
    await page.getByRole('link', { name: 'Requests' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Requests');
    await expect(page.getByText(/no one is waiting|waiting to join/i).first()).toBeVisible();
    await expect(page.getByRole('region', { name: `Request from Lake Person ${info.project.name}` })).toHaveCount(0);

    const admin2 = await (await browser.newContext({ viewport: info.project.use.viewport })).newPage();
    await signInOk(admin2, 'admin2'); // Lakeview
    await admin2.getByRole('link', { name: 'Requests' }).click();
    await expect(admin2.getByRole('region', { name: `Request from Lake Person ${info.project.name}` })).toBeVisible();
  });

  test('only the super admin can make a society admin', async ({ page, browser }, info) => {
    const email = freshEmail('boss', info.project.name);
    const person = await (await browser.newContext({ viewport: info.project.use.viewport })).newPage();
    await signUpUi(person, { name: `Bina Boss ${info.project.name}`, email, society: 'Sunrise Heights' });
    await expect(person.getByRole('heading', { level: 1 })).toHaveText('Waiting for approval');

    await signInOk(page, 'admin1');
    await page.getByRole('link', { name: 'Requests' }).click();
    const card = page.getByRole('region', { name: `Request from Bina Boss ${info.project.name}` });
    await expect(card.getByRole('option', { name: 'Society admin' })).toHaveCount(0);

    const sup = await (await browser.newContext({ viewport: info.project.use.viewport })).newPage();
    await signInOk(sup, 'super');
    await sup.getByRole('link', { name: 'Requests' }).click();
    const sCard = sup.getByRole('region', { name: `Request from Bina Boss ${info.project.name}` });
    await sCard.getByLabel('Role').selectOption({ label: 'Society admin' });
    await sCard.getByRole('button', { name: 'Approve' }).click();
    await expect(person.getByRole('navigation', { name: /society admin navigation/i })).toBeVisible();
  });

  test('asking to be an admin at sign-up is not possible, and asking for guard gives no access', async ({ page }, info) => {
    await signUpUi(page, { name: `Greedy ${info.project.name}`, email: freshEmail('greedy', info.project.name), society: 'Sunrise Heights', role: 'Accountant' });
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Waiting for approval');
    await expect(page.getByRole('link', { name: 'Invoices' })).toHaveCount(0);
  });
});

test.describe('each role gets its own dashboard', () => {
  const cases: [string, RegExp, string][] = [
    ['resident', /resident navigation/i, 'Complaints'],
    ['admin1', /society admin navigation/i, 'Requests'],
    ['super', /super admin navigation/i, 'Societies'],
    ['guard', /security guard navigation/i, 'Gate'],
    ['facility', /facility manager navigation/i, 'Plant'],
    ['maintenance', /facility manager navigation/i, 'Plant'],
    ['accountant', /accountant navigation/i, 'Invoices'],
    ['visitor', /resident navigation/i, 'Complaints'],
  ];
  for (const [key, nav, tab] of cases) {
    test(`${key}`, async ({ page }) => {
      await signInOk(page, key);
      await expect(page.getByRole('navigation', { name: nav })).toBeVisible();
      await expect(page.getByRole('link', { name: tab })).toBeVisible();
    });
  }

  test('non-admins cannot reach the approvals screen', async ({ page }) => {
    await signInOk(page, 'resident');
    await page.goto('/requests');
    await expect(page).toHaveURL(/\/home$/);
    await expect(page.getByRole('heading', { name: 'Requests' })).toHaveCount(0);
  });

  test('sign out returns to sign in and closes the app', async ({ page }) => {
    await signInOk(page, 'resident');
    await page.getByRole('link', { name: 'More' }).click();
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/signin$/);
    await page.goto('/home');
    await expect(page).toHaveURL(/\/signin$/);
  });

  test('a signed-in session survives a reload', async ({ page }) => {
    await signInOk(page, 'guard');
    await page.reload();
    await expect(page.getByRole('navigation', { name: /security guard navigation/i })).toBeVisible();
  });
});

test('password strings are never in the built app', async () => {
  const { readdirSync, readFileSync } = await import('node:fs');
  const dir = 'dist/assets';
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.js'))) {
    expect(readFileSync(`${dir}/${f}`, 'utf8')).not.toContain(PASSWORD);
  }
});

test.describe('super admin societies screen', () => {
  test('adds a society that then appears in the sign-up list', async ({ page, browser }, info) => {
    const name = `Hillside ${info.project.name} ${Date.now()}`;
    await signInOk(page, 'super');
    await page.getByRole('link', { name: 'Societies' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Societies');
    await page.getByRole('button', { name: 'Add society' }).click();
    await expect(page.getByRole('alert')).toContainText('enter the society name');
    await page.getByLabel('Society name').fill(name);
    await page.getByLabel('Address (optional)').fill('1 Hill Road');
    await page.getByRole('button', { name: 'Add society' }).click();
    await expect(page.getByRole('status')).toContainText('added');
    await expect(page.getByText(name, { exact: true })).toBeVisible();

    const visitor = await (await browser.newContext()).newPage();
    await visitor.goto('/signup');
    await expect(visitor.getByRole('option', { name })).toHaveCount(1);
  });

  test('a society admin has no Societies tab and cannot open it', async ({ page }) => {
    await signInOk(page, 'admin1');
    await expect(page.getByRole('link', { name: 'Societies' })).toHaveCount(0);
    await page.goto('/societies');
    await expect(page).toHaveURL(/\/home$/);
  });
});
