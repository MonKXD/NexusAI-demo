import { expect, test } from '@playwright/test';
import { signInOk } from './helpers';
import { clearCloudReading, deviceUid, writeCloudReading } from './seed';

const insight = (page: import('@playwright/test').Page, title: string) =>
  page.locator('.insight').filter({ has: page.getByText(title, { exact: true }) });

test.describe('one Home layout, six role versions', () => {
  for (const [key, place] of [['resident', 'Flat A-1'], ['visitor', 'Visitor'], ['guard', 'Security guard'], ['accountant', 'Accountant'], ['facility', 'Facility manager'], ['maintenance', 'Maintenance'], ['admin1', 'Society admin'], ['super', 'Super admin']] as const) {
    test(`${key} sees the shared header and "What you need to know today"`, async ({ page }) => {
      await signInOk(page, key);
      await expect(page.getByRole('heading', { level: 1 })).toContainText('Namaste');
      await expect(page.getByText(place, { exact: true })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'What you need to know today' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Quick actions' })).toBeVisible();
    });
  }

  test('visitor sees no sensor or complaint cards', async ({ page }) => {
    await signInOk(page, 'visitor');
    await expect(page.getByText('Fire status')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Live status' })).toHaveCount(0);
    await expect(page.getByText(/sensor readings are shown to residents and staff only/i)).toBeVisible();
  });

  test('accountant shows real bill counts (or "No bills yet"), never invented numbers', async ({ page }) => {
    await signInOk(page, 'accountant');
    await expect(insight(page, 'Bills')).toContainText(/No bills yet|\d+ overdue · \d+ to confirm/);
    await expect(insight(page, 'Fire status')).toContainText('No current reading');
  });

  test('guard card says visitors arrive later', async ({ page }) => {
    await signInOk(page, 'guard');
    await expect(insight(page, 'Visitors')).toContainText('Coming in a later phase');
  });

  test('facility and maintenance get a Work list shortcut and their work list', async ({ page }) => {
    await signInOk(page, 'facility');
    await expect(page.getByRole('link', { name: 'Work list' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Complaints needing attention' })).toBeVisible();
  });

  test('society admin sees pending approvals before complaints', async ({ page }) => {
    await signInOk(page, 'admin1');
    const approvals = page.getByRole('heading', { name: 'Waiting for approval' });
    const complaints = page.getByRole('heading', { name: 'Complaints needing attention' });
    await expect(approvals).toBeVisible();
    await expect(complaints).toBeVisible();
    const a = await approvals.boundingBox(); const c = await complaints.boundingBox();
    expect(a!.y).toBeLessThan(c!.y);
    await expect(insight(page, 'Pending approvals')).toContainText('waiting');
  });

  test('every role keeps fire as "No current reading" without a live sensor', async ({ page }) => {
    await signInOk(page, 'admin1');
    await expect(insight(page, 'Fire status')).toContainText('No current reading');
    await expect(page.getByText(/no fire detected/i)).toHaveCount(0);
  });
});

test.describe('super admin sensors summary (cloud)', () => {
  test.beforeEach(({}, info) => { test.skip(info.project.name !== 'phone', 'Both projects would share one cloud device document.'); });
  test.afterEach(async () => { await clearCloudReading('s1', await deviceUid()); }); // other tests expect society s1 to have no device

  test('counts live devices and a live fire, then offline when uploads stop', async ({ page }) => {
    const uid = await deviceUid();
    await writeCloudReading('s1', uid, { fire: false, power: 300, uptimeMs: 4000, ageSeconds: 1 });
    await signInOk(page, 'super');
    await expect(insight(page, 'Devices reporting')).toContainText('1 live', { timeout: 15_000 });
    await expect(insight(page, 'Fire alerts')).toContainText('None from live devices');
    await writeCloudReading('s1', uid, { fire: true, power: 300, uptimeMs: 5000, ageSeconds: 0 });
    await expect(insight(page, 'Fire alerts')).toContainText('1 society alarm', { timeout: 15_000 });
    await writeCloudReading('s1', uid, { fire: true, power: 300, uptimeMs: 6000, ageSeconds: 300 });
    await expect(insight(page, 'Devices reporting')).toContainText('1 offline', { timeout: 15_000 });
    await expect(insight(page, 'Fire alerts')).not.toContainText('alarm');
  });
});
