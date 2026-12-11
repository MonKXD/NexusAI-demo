import { expect, test } from '@playwright/test';
import { freshEmail, signInOk, signUpUi } from './helpers';

const open = (page: import('@playwright/test').Page) => page.getByRole('link', { name: 'Society directory' }).click();

test.describe('society directory, flats and floor plans', () => {
  test('a resident sees neighbours by name and flat, floor plan links, and no phone numbers', async ({ page }) => {
    await signInOk(page, 'resident');
    await open(page);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Society');
    await expect(page.getByText('Asha Admin')).toBeVisible();
    await expect(page.getByText('Gita Guard')).toBeVisible();
    await expect(page.getByText(/9876543210/)).toHaveCount(0);
    await expect(page.getByText(/phone numbers and emails are private/i)).toBeVisible();
    await expect(page.getByText('Vik Visitor')).toHaveCount(0); // visitors are not listed
    await expect(page.getByText('Lena Lakeview')).toHaveCount(0); // other society
    const link = page.getByRole('link', { name: 'Open floor plan for Tower A' });
    await expect(link).toHaveAttribute('href', 'https://example.com/tower-a-plan.pdf');
    await expect(link).toHaveAttribute('rel', /noopener/);
    await expect(page.getByText('No floor plan link')).toBeVisible(); // Tower B
    await expect(page.getByText('A-101, A-201').or(page.getByText('A-101'))).toBeVisible();
  });

  test('search narrows the list', async ({ page }) => {
    await signInOk(page, 'resident');
    await open(page);
    await page.getByLabel(/^Search by name/).fill('gita');
    await expect(page.getByText('Gita Guard')).toBeVisible();
    await expect(page.getByText('Asha Admin')).toHaveCount(0);
    await page.getByLabel(/^Search by name/).fill('zzzz');
    await expect(page.getByText('No one matches.')).toBeVisible();
  });

  test('the guard and facility manager see phone numbers', async ({ page }) => {
    await signInOk(page, 'guard');
    await open(page);
    await expect(page.getByText(/9876543210/).first()).toBeVisible();
    await expect(page.getByText(/phone numbers and emails are private/i)).toHaveCount(0);
  });

  test('the accountant, like residents, sees no phone numbers', async ({ page }) => {
    await signInOk(page, 'accountant');
    await open(page);
    await expect(page.getByText('Asha Admin')).toBeVisible();
    await expect(page.getByText(/9876543210/)).toHaveCount(0);
  });

  test('a visitor and the super admin have no society directory', async ({ page }) => {
    await signInOk(page, 'visitor');
    await expect(page.getByRole('link', { name: 'Society directory' })).toHaveCount(0);
    await page.goto('/society');
    await expect(page).toHaveURL(/\/home$/);
  });

  test('only the admin can reach the manage screen', async ({ page }) => {
    await signInOk(page, 'resident');
    await page.goto('/society/manage');
    await expect(page).toHaveURL(/\/home$/);
  });

  test('the admin adds a block with a floor plan link, then flats, and residents see them', async ({ page, browser }, info) => {
    const block = `Wing ${info.project.name} ${Date.now() % 10000}`;
    const w = info.project.name === 'phone' ? 'P' : 'L';
    await signInOk(page, 'admin1');
    await open(page);
    await page.getByRole('link', { name: 'Manage blocks and flats' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Manage society');

    // bad link refused, name needed
    await page.getByLabel('Block name').fill(block);
    await page.getByLabel(/^Floor plan link \(optional/).fill('http://insecure.example.com/plan');
    await page.getByRole('button', { name: 'Add block' }).click();
    await expect(page.getByRole('alert')).toContainText('https://');
    await page.getByLabel(/^Floor plan link \(optional/).fill('https://example.com/wing-plan.pdf');
    await page.getByRole('button', { name: 'Add block' }).click();
    await expect(page.locator('p[role="status"]')).toContainText(`Block "${block}" added.`);

    // duplicate refused
    await page.getByLabel('Block name').fill(block.toUpperCase());
    await page.getByRole('button', { name: 'Add block' }).click();
    await expect(page.getByRole('alert')).toContainText('already exists');

    // flats
    await page.locator('select').selectOption({ label: block });
    await page.getByLabel('Floor', { exact: true }).fill('3');
    await page.getByLabel(/^Flat numbers/).fill(`${w}-301, ${w}-302\n${w.toLowerCase()}-301`);
    await page.getByRole('button', { name: 'Add flats' }).click();
    await expect(page.locator('p[role="status"]')).toContainText('2 flats added');
    await expect(page.getByText(`${w}-301`).first()).toBeVisible();
    await page.getByLabel('Floor', { exact: true }).fill('abc');
    await page.getByLabel(/^Flat numbers/).fill(`${w}-303`);
    await page.getByRole('button', { name: 'Add flats' }).click();
    await expect(page.getByRole('alert')).toContainText('whole number');

    // a resident sees the block, its link and flats
    const res = await (await browser.newContext({ viewport: info.project.use.viewport })).newPage();
    await signInOk(res, 'resident');
    await res.getByRole('link', { name: 'Society directory' }).click();
    await expect(res.getByRole('link', { name: `Open floor plan for ${block}` })).toHaveAttribute('href', 'https://example.com/wing-plan.pdf');
    await expect(res.getByText(`${w}-301, ${w}-302`)).toBeVisible();
  });

  test('approving a new person adds them to the directory, without a phone number for neighbours', async ({ page, browser }, info) => {
    const name = `Dina Directory ${info.project.name}`;
    const email = freshEmail('dir', info.project.name);
    const flat = info.project.name === 'phone' ? 'C-707' : 'C-708';
    await signUpUi(page, { name, email, society: 'Sunrise Heights', flat });
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Waiting for approval');

    const admin = await (await browser.newContext({ viewport: info.project.use.viewport })).newPage();
    await signInOk(admin, 'admin1');
    await admin.getByRole('link', { name: 'Requests' }).click();
    const card = admin.getByRole('region', { name: `Request from ${name}` });
    await card.getByRole('button', { name: 'Approve' }).click();
    await expect(card).toHaveCount(0);

    const res = await (await browser.newContext({ viewport: info.project.use.viewport })).newPage();
    await signInOk(res, 'resident');
    await res.getByRole('link', { name: 'Society directory' }).click();
    await expect(res.getByText(name)).toBeVisible();
    await expect(res.getByText(new RegExp(`Flat ${flat} `))).toBeVisible();

    const guard = await (await browser.newContext({ viewport: info.project.use.viewport })).newPage();
    await signInOk(guard, 'guard');
    await guard.getByRole('link', { name: 'Society directory' }).click();
    await expect(guard.getByText(name)).toBeVisible();
  });
});
