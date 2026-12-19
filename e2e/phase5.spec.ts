import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { signInOk } from './helpers';
import { clearCloudReading, deviceUid, writeCloudReading } from './seed';

// Each project talks to its own pretend ESP32 so the two never change each other's readings.
const mockPort = (info: TestInfo) => (info.project.name === 'phone' ? 8080 : 8090);
const setMode = (info: TestInfo, mode: string) => fetch(`http://127.0.0.1:${mockPort(info)}/mode/${mode}`, { method: 'POST' });

async function connectLocal(page: Page, info: TestInfo) {
  await page.getByRole('link', { name: 'More' }).click();
  await page.getByLabel('Local Wi-Fi address (optional)').fill(`http://127.0.0.1:${mockPort(info)}/readings`);
  await page.getByRole('button', { name: 'Save address' }).click();
}

test.describe('local Wi-Fi path (pretend ESP32)', () => {
  test.beforeEach(async ({}, info) => { await setMode(info, 'normal'); });

  test('shows live readings, labelled DEMO, on Home and Sensors', async ({ page }, info) => {
    await signInOk(page, 'resident');
    await expect(page.getByLabel('Power: no reading')).toHaveText('--'); // before connecting: nothing invented
    await connectLocal(page, info);
    await page.getByRole('link', { name: 'Home' }).click();
    await expect(page.getByLabel(/^Power: \d+ W$/)).toBeVisible({ timeout: 15_000 });
    await expect(page.getByLabel('Fire: none detected')).toHaveText('No fire detected');
    await expect(page.getByText('DEMO data')).toBeVisible();
    await page.getByRole('link', { name: 'See all sensors' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sensors');
    await expect(page.getByLabel(/^Voltage: 2\d\d(\.\d)? V$/)).toBeVisible();
    await expect(page.getByLabel(/^Flow: [\d.]+ L\/min$/)).toBeVisible();
    await expect(page.getByRole('meter')).toHaveAttribute('aria-valuenow', /\d+/);
    await expect(page.getByText('Live · Wi-Fi')).toBeVisible();
  });

  test('the address is remembered after a reload', async ({ page }, info) => {
    await signInOk(page, 'resident');
    await connectLocal(page, info);
    await page.reload();
    await page.getByRole('link', { name: 'Home' }).click();
    await expect(page.getByLabel(/^Power: \d+ W$/)).toBeVisible({ timeout: 15_000 });
  });

  test('a fire reading raises the alarm, and it clears only when the sensor says no fire', async ({ page }, info) => {
    await signInOk(page, 'resident');
    await connectLocal(page, info);
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    await setMode(info, 'fire');
    const alarm = page.getByRole('alertdialog');
    await expect(alarm).toBeVisible({ timeout: 15_000 });
    await expect(alarm).toContainText('FIRE DETECTED');
    await expect(alarm).not.toContainText('TEST');
    await alarm.getByRole('button', { name: 'Silence sound' }).click();
    await expect(alarm).toBeVisible();
    await setMode(info, 'normal');
    await expect(alarm).toHaveCount(0, { timeout: 15_000 });
  });

  test('losing the connection shows "Sensor offline" and hides old numbers, never "safe"', async ({ page }, info) => {
    await signInOk(page, 'resident');
    await connectLocal(page, info);
    await page.getByRole('link', { name: 'Home' }).click();
    await expect(page.getByLabel(/^Power: \d+ W$/)).toBeVisible({ timeout: 15_000 });
    await setMode(info, 'down');
    await expect(page.getByLabel('Fire: sensor offline')).toBeVisible({ timeout: 25_000 });
    await expect(page.getByLabel('Power: sensor offline')).toBeVisible();
    await expect(page.getByText(/no fire detected/i)).toHaveCount(0);
    await expect(page.getByText('Sensor offline').first()).toBeVisible();
    await page.getByRole('link', { name: 'Sensors', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Sensor offline' })).toBeVisible();
    await expect(page.getByRole('meter')).toHaveCount(0); // no reading: not a meter with a value
    // Back online: live again.
    await setMode(info, 'normal');
    await expect(page.getByLabel(/^Power: \d+ W$/)).toBeVisible({ timeout: 20_000 });
  });

  test('a stuck board (uptime frozen) counts as offline', async ({ page }, info) => {
    await signInOk(page, 'resident');
    await connectLocal(page, info);
    await page.getByRole('link', { name: 'Home' }).click();
    await expect(page.getByLabel(/^Power: \d+ W$/)).toBeVisible({ timeout: 15_000 });
    await setMode(info, 'frozen');
    await expect(page.getByLabel('Fire: sensor offline')).toBeVisible({ timeout: 25_000 });
  });

  test('sensors that report nothing show "--", and fire is never safe without a reading', async ({ page }, info) => {
    await setMode(info, 'disconnected');
    await signInOk(page, 'resident');
    await connectLocal(page, info);
    await page.getByRole('link', { name: 'Home' }).click();
    await expect(page.getByLabel('Power: no reading')).toHaveText('--');
    await expect(page.getByLabel('Fire: no reading')).toHaveText('--');
    await expect(page.getByLabel('Water tank: no reading')).toHaveText('--');
    await expect(page.getByText(/no fire detected/i)).toHaveCount(0);
    await expect(page.getByText('Live · Wi-Fi')).toBeVisible(); // the board is alive, its sensors are not
  });

  test('the fire alarm test is labelled TEST and does not change real status', async ({ page }) => {
    await signInOk(page, 'resident');
    await page.getByRole('link', { name: /Alerts/ }).click();
    await expect(page.getByLabel('Fire: no reading')).toHaveText('--');
    await page.getByRole('button', { name: 'Run fire alarm test' }).click();
    const alarm = page.getByRole('alertdialog');
    await expect(alarm).toContainText('FIRE ALARM TEST');
    await expect(alarm).toContainText('TEST ONLY');
    await alarm.getByRole('button', { name: 'End test' }).click();
    await expect(alarm).toHaveCount(0);
    await expect(page.getByLabel('Fire: no reading')).toHaveText('--');
  });
});

test.describe('cloud path (a device uploading to its society)', () => {
  test.beforeEach(({}, info) => { test.skip(info.project.name !== 'phone', 'Both projects would share one cloud device document.'); });
  test.afterEach(async () => { await clearCloudReading('s2', await deviceUid()); });

  test('admin sees cloud readings, a fire alarm, then offline when uploads stop', async ({ page }) => {
    const uid = await deviceUid();
    await writeCloudReading('s2', uid, { fire: false, power: 431, ageSeconds: 1 });
    await signInOk(page, 'admin2'); // society admin of Lakeview (s2)
    await page.getByRole('link', { name: 'Monitor' }).click();
    await expect(page.getByLabel('Power: 431 W')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('Live · Cloud')).toBeVisible();
    await expect(page.getByLabel('Fire: none detected')).toBeVisible();

    await writeCloudReading('s2', uid, { fire: true, power: 431, uptimeMs: 777_777, ageSeconds: 0 });
    await expect(page.getByRole('alertdialog')).toContainText('FIRE DETECTED', { timeout: 15_000 });

    await writeCloudReading('s2', uid, { fire: false, power: 431, uptimeMs: 888_888, ageSeconds: 0 });
    await expect(page.getByRole('alertdialog')).toHaveCount(0, { timeout: 15_000 });

    // Uploads stopped long ago: stale
    await writeCloudReading('s2', uid, { fire: false, power: 431, uptimeMs: 999_999, ageSeconds: 300 });
    await expect(page.getByLabel('Fire: sensor offline')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByLabel('Power: sensor offline')).toBeVisible();
  });

  test('a reading that is already old when the page opens is offline from the start', async ({ page }) => {
    const uid = await deviceUid();
    await writeCloudReading('s2', uid, { fire: false, power: 431, uptimeMs: 123, ageSeconds: 600 });
    await signInOk(page, 'admin2');
    await page.getByRole('link', { name: 'Monitor' }).click();
    await expect(page.getByLabel('Fire: sensor offline')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(/no fire detected/i)).toHaveCount(0);
  });

  test('a society without a device shows no data, and other societies never see this one', async ({ page }) => {
    await signInOk(page, 'resident'); // society s1: no device writes there
    await page.getByRole('link', { name: 'Sensors', exact: true }).click();
    await expect(page.getByText(/no sensor has reported yet/i)).toBeVisible();
    await expect(page.getByLabel('Fire: no reading')).toHaveText('--');
  });

  test('the device login cannot open the app', async ({ page }) => {
    await page.goto('/signin');
    await page.getByLabel('Email', { exact: true }).fill('device@e2e.test');
    await page.getByLabel('Password', { exact: true }).fill('Test-pass-1');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sensor device account');
    await expect(page.getByRole('navigation')).toHaveCount(0);
  });
});
