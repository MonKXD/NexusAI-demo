import { expect, test } from '@playwright/test';
import { minimiseFire, signInOk } from './helpers';

const unique = (tag: string, project: string) => `${tag} ${project} ${Date.now()}`;

test('a complaint filed offline shows Pending, then syncs when the connection returns', async ({ browser }, info) => {
  const title = unique('Offline leak', info.project.name);
  const ctx = await browser.newContext({ viewport: info.project.use.viewport });
  const page = await ctx.newPage();
  await signInOk(page, 'resident');
  await minimiseFire(page);
  await page.getByRole('link', { name: 'Complaints' }).click();
  await expect(page.getByRole('heading', { name: 'Complaints', exact: true })).toBeVisible();

  await ctx.setOffline(true);
  await page.getByRole('link', { name: 'New complaint' }).click();
  await page.getByLabel('Category').selectOption({ label: 'Water' });
  await page.getByLabel('Title').fill(title);
  await page.getByRole('button', { name: 'Send complaint' }).click();

  // Not stuck on "Sending…": it is saved on the device and marked Pending.
  await expect(page.getByRole('heading', { level: 1 })).toContainText(title);
  await expect(page.getByText('Pending', { exact: true })).toBeVisible();
  await expect(page.getByText(/^Saved on this device\. It will be sent/)).toBeVisible();
  await expect(page.getByTestId('offline-banner')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('button', { name: 'Withdraw complaint' })).toBeDisabled();

  // It is in the list too, still Pending.
  await page.getByRole('link', { name: '← Back' }).click();
  await expect(page.getByRole('link', { name: new RegExp(title) })).toContainText('Pending');

  // Back online: Pending clears by itself and the admin sees it.
  await ctx.setOffline(false);
  await expect(page.getByRole('link', { name: new RegExp(title) })).not.toContainText('Pending', { timeout: 60_000 });
  await expect(page.getByTestId('offline-banner')).toHaveCount(0, { timeout: 30_000 });

  const admin = await (await browser.newContext({ viewport: info.project.use.viewport })).newPage();
  await signInOk(admin, 'admin1');
  await minimiseFire(admin);
  await expect(admin.getByRole('link', { name: new RegExp(title) })).toBeVisible();
  await admin.getByRole('link', { name: /Alerts/ }).click();
  await expect(admin.getByRole('link', { name: new RegExp(`New complaint: ${title}`) })).toBeVisible();
});

test('status changes are held back while offline and work again when online', async ({ browser }, info) => {
  const title = unique('Offline status', info.project.name);
  const res = await (await browser.newContext({ viewport: info.project.use.viewport })).newPage();
  await signInOk(res, 'resident');
  await minimiseFire(res);
  await res.goto('/complaints/new');
  await res.getByLabel('Category').selectOption({ label: 'Lift' });
  await res.getByLabel('Title').fill(title);
  await res.getByRole('button', { name: 'Send complaint' }).click();
  await expect(res.getByRole('heading', { level: 1 })).toContainText(title);

  const actx = await browser.newContext({ viewport: info.project.use.viewport });
  const admin = await actx.newPage();
  await signInOk(admin, 'admin1');
  await minimiseFire(admin);
  await admin.getByRole('link', { name: new RegExp(title) }).click();
  await expect(admin.getByLabel('Status')).toBeEnabled();

  await actx.setOffline(true);
  await expect(admin.getByLabel('Status')).toBeDisabled({ timeout: 20_000 });
  await expect(admin.getByLabel('Assign to')).toBeDisabled();
  await expect(admin.getByRole('note')).toContainText('need a connection');

  await actx.setOffline(false);
  await expect(admin.getByLabel('Status')).toBeEnabled({ timeout: 60_000 });
  await admin.getByLabel('Status').selectOption('inProgress');
  await expect(admin.getByLabel('Status')).toHaveValue('inProgress');
});

test('data already opened is still there after a reload with the server unreachable', async ({ browser }, info) => {
  const title = unique('Cached', info.project.name);
  const ctx = await browser.newContext({ viewport: info.project.use.viewport });
  const page = await ctx.newPage();
  await signInOk(page, 'resident');
  await minimiseFire(page);
  await page.goto('/complaints/new');
  await page.getByLabel('Category').selectOption({ label: 'Cleaning' });
  await page.getByLabel('Title').fill(title);
  await page.getByRole('button', { name: 'Send complaint' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText(title);
  await page.getByRole('link', { name: '← Back' }).click();
  await expect(page.getByRole('link', { name: new RegExp(title) })).toBeVisible();

  // Make the Firebase emulator unreachable but keep serving the app itself.
  await ctx.route(/127\.0\.0\.1:(8081|9099)/, (r) => r.abort());
  await page.reload();
  await expect(page.getByRole('navigation')).toBeVisible({ timeout: 20_000 });
  await page.getByRole('link', { name: 'Complaints' }).click();
  await expect(page.getByRole('link', { name: new RegExp(title) })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId('offline-banner')).toBeVisible({ timeout: 30_000 });
});
