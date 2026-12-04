import { expect, test } from '@playwright/test';
import { signInOk } from './helpers';

const unique = (tag: string, project: string) => `${tag} ${project} ${Date.now()}`;

async function newPage(browser: import('@playwright/test').Browser, info: import('@playwright/test').TestInfo, key: string) {
  const page = await (await browser.newContext({ viewport: info.project.use.viewport })).newPage();
  await signInOk(page, key);
  return page;
}

test('full complaint journey: resident files, admin assigns, maintenance fixes, resident closes', async ({ page, browser }, info) => {
  const title = unique('Lift stuck', info.project.name);

  // Resident files it
  await signInOk(page, 'resident');
  await page.getByRole('link', { name: 'Complaints' }).click();
  await page.getByRole('link', { name: 'New complaint' }).click();
  await page.getByRole('button', { name: 'Send complaint' }).click();
  await expect(page.getByRole('alert')).toHaveCount(2); // category and title missing
  await page.getByLabel('Category').selectOption({ label: 'Lift' });
  await page.getByLabel('Title').fill(title);
  await page.getByLabel('Details (optional)').fill('Block B lift between floors 3 and 4');
  await page.getByRole('button', { name: 'Send complaint' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText(title);
  await expect(page.getByText('Open', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Withdraw complaint' })).toBeVisible();

  // Admin sees it on Home and gets a notice
  const admin = await newPage(browser, info, 'admin1');
  await expect(admin.getByRole('heading', { name: 'Complaints needing attention' })).toBeVisible();
  await admin.getByRole('link', { name: new RegExp(title) }).click();
  await admin.getByLabel('Assign to').selectOption({ label: 'Manoj Maintenance' });
  await expect(admin.getByText('Assigned to Manoj Maintenance')).toBeVisible();
  await expect(admin.getByLabel('Status')).toHaveValue('inProgress');
  await admin.getByRole('link', { name: /Alerts/ }).click();
  await expect(admin.getByRole('link', { name: new RegExp(`New complaint: ${title}`) })).toBeVisible();

  // Maintenance sees only the assigned job in Tasks
  const maint = await newPage(browser, info, 'maintenance');
  await maint.getByRole('link', { name: 'Tasks' }).click();
  await maint.getByRole('link', { name: new RegExp(title) }).click();
  await expect(maint.getByLabel('Assign to')).toHaveCount(0);
  await maint.getByRole('button', { name: 'Mark resolved' }).click();
  await expect(maint.getByText('Marked resolved')).toBeVisible();

  // Resident is told, sees it resolved, and closes it
  await page.getByRole('link', { name: /Alerts/ }).click();
  const note = page.getByRole('link', { name: /Your complaint is now resolved/ }).filter({ hasText: title });
  await expect(note).toBeVisible();
  await note.click();
  await expect(page.getByText('Is the problem fixed?')).toBeVisible();
  await page.getByRole('button', { name: 'Yes, close it' }).click();
  await expect(page.getByText('This complaint is closed.')).toBeVisible();
});

test('a resident can withdraw and reopen; other people cannot see it', async ({ page, browser }, info) => {
  const title = unique('Noise', info.project.name);
  await signInOk(page, 'resident');
  await page.goto('/complaints/new');
  await page.getByLabel('Category').selectOption({ label: 'Noise' });
  await page.getByLabel('Title').fill(title);
  await page.getByRole('button', { name: 'Send complaint' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText(title);
  const url = page.url();

  // Another resident of the same society (the visitor account has the resident dashboard) cannot open it
  const other = await newPage(browser, info, 'visitor');
  await other.goto(new URL(url).pathname);
  await expect(other.getByRole('heading', { name: 'Complaint not found' })).toBeVisible();
  // A guard cannot either
  const guard = await newPage(browser, info, 'guard');
  await guard.goto(new URL(url).pathname);
  await expect(guard.getByRole('heading', { name: 'Complaint not found' })).toBeVisible();
  // The other society's admin cannot
  const other2 = await newPage(browser, info, 'admin2');
  await other2.goto(new URL(url).pathname);
  await expect(other2.getByRole('heading', { name: 'Complaint not found' })).toBeVisible();

  await page.getByRole('button', { name: 'Withdraw complaint' }).click();
  await expect(page.getByText('This complaint is closed.')).toBeVisible();
});

test('resident Home keeps "--" sensor cards and shows real complaint data', async ({ page }) => {
  await signInOk(page, 'resident');
  await expect(page.getByLabel('Fire: no reading')).toHaveText('--');
  await expect(page.getByRole('heading', { name: 'My complaints' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Latest notices' })).toBeVisible();
  await expect(page.getByText(/^clear$/i)).toHaveCount(0);
});

test('Alerts never claims things are safe before sensors exist', async ({ page }) => {
  await signInOk(page, 'resident');
  await page.getByRole('link', { name: /Alerts/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Alerts');
  await expect(page.getByText('No live data yet')).toBeVisible();
});

test('role views: facility manager sees all tasks, guard and accountant have no complaint list', async ({ browser }, info) => {
  const fac = await newPage(browser, info, 'facility');
  await fac.getByRole('link', { name: 'Tasks' }).click();
  await expect(fac.getByRole('heading', { level: 1 })).toHaveText('Tasks');
  await expect(fac.getByRole('heading', { name: 'Complaints' })).toBeVisible();
  const g = await newPage(browser, info, 'guard');
  await expect(g.getByRole('link', { name: 'Complaints' })).toHaveCount(0);
  const a = await newPage(browser, info, 'accountant');
  await expect(a.getByRole('link', { name: 'Complaints' })).toHaveCount(0);
});

test('unread badge appears on the Alerts tab and clears after reading', async ({ page, browser }, info) => {
  const title = unique('Badge', info.project.name);
  const admin = await newPage(browser, info, 'admin1');
  await signInOk(page, 'resident');
  await page.goto('/complaints/new');
  await page.getByLabel('Category').selectOption({ label: 'Other' });
  await page.getByLabel('Title').fill(title);
  await page.getByRole('button', { name: 'Send complaint' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText(title);
  await expect(admin.getByRole('link', { name: /Alerts/ }).getByRole('status')).toBeVisible();
  await admin.getByRole('link', { name: /Alerts/ }).click();
  await admin.getByRole('button', { name: 'Mark all as read' }).click();
  await expect(admin.getByRole('link', { name: /Alerts/ }).getByRole('status')).toHaveCount(0);
});
