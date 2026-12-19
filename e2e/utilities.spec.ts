import { expect, test, type Browser, type Page } from '@playwright/test';
import { signInOk } from './helpers';
import { writeDoc } from './seed';

async function as(browser: Browser, key: string) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await signInOk(page, key);
  return { ctx, page };
}
const nav = (page: Page, name: string) => page.getByRole('navigation').getByRole('link', { name, exact: true });

test.describe('water, electricity and devices', () => {
  test('resident sees water with leak watch, tank history and daily use', async ({ browser }) => {
    const r = await as(browser, 'resident');
    await r.page.getByRole('link', { name: 'Water', exact: true }).click();
    await expect(r.page.getByRole('heading', { name: 'Water', level: 1 })).toBeVisible();
    await expect(r.page.getByRole('heading', { name: 'Leak watch' })).toBeVisible();
    await expect(r.page.getByRole('status').filter({ hasText: /Leak watch is on|DEMO data|No live reading/ })).toBeVisible();
    await expect(r.page.getByText('Sensor clarity', { exact: false }).or(r.page.getByText('Water clarity sensor'))).toBeVisible();
    await expect(r.page.getByRole('img', { name: /^Tank level, last 24 hours: lowest/ })).toBeVisible();
    const bars = r.page.getByRole('img', { name: /^Water used per day\./ });
    await expect(bars).toBeVisible();
    await expect(bars).toHaveAttribute('aria-label', /: \d+ L/); // seeded days have real figures
    await r.ctx.close();
  });

  test('electricity: everyone sees the limit, only the admin sets it, and bad values are refused', async ({ browser }) => {
    const a = await as(browser, 'admin1');
    await a.page.getByRole('link', { name: 'Electricity', exact: true }).click();
    await expect(a.page.getByRole('heading', { name: 'Electricity', level: 1 })).toBeVisible();
    await a.page.getByLabel('Power limit (W)').fill('50');
    await a.page.getByRole('button', { name: 'Save limit' }).click();
    await expect(a.page.getByText('The limit must be between 100 and 1,000,000 W.')).toBeVisible();
    await a.page.getByLabel('Power limit (W)').fill('5000');
    await a.page.getByRole('button', { name: 'Save limit' }).click();
    await expect(a.page.getByText('Power limit saved.')).toBeVisible();
    await expect(a.page.getByRole('img', { name: /^Power, last 24 hours: lowest/ })).toBeVisible();
    await expect(a.page.getByRole('img', { name: /^Energy used per day\./ })).toHaveAttribute('aria-label', /: \d/);

    const r = await as(browser, 'resident');
    await r.page.getByRole('link', { name: 'Electricity', exact: true }).click();
    // Saving water alert levels in another test at the same moment must not erase this limit (each setting group is saved on its own).
    await expect(r.page.getByText('5000 W', { exact: true }).first()).toBeVisible({ timeout: 15_000 });
    await expect(r.page.getByLabel('Power limit (W)')).toHaveCount(0);
    await expect(r.page.getByLabel('Limit status')).toHaveText(/--|Within the limit|Over the limit/);
    await a.ctx.close(); await r.ctx.close();
  });

  test('the admin names, hides and shows a board; a resident has no Devices screen', async ({ browser }, info) => {
    const k = info.project.name;
    const a = await as(browser, 'admin1');
    await a.page.getByRole('link', { name: 'Devices', exact: true }).click();
    await expect(a.page.getByRole('heading', { name: 'Devices', level: 1 })).toBeVisible();
    const card = a.page.getByRole('listitem', { name: new RegExp(`^Board Spare board ${k}`) });
    await expect(card).toContainText('Never reported');
    await expect(card).toContainText('Sends: --');
    await card.getByLabel('Name', { exact: true }).fill(`Roof board ${k}`);
    await card.getByRole('button', { name: 'Save details' }).click();
    await expect(a.page.getByRole('status').filter({ hasText: 'Board details saved.' })).toBeVisible();
    const renamed = a.page.getByRole('listitem', { name: `Board Roof board ${k}` });
    await renamed.getByRole('button', { name: 'Hide board' }).click();
    await expect(a.page.getByRole('heading', { name: 'Hidden boards' })).toBeVisible();
    const hidden = a.page.getByRole('listitem', { name: `Board Roof board ${k}` });
    await expect(hidden.getByText('Hidden', { exact: true })).toBeVisible();
    await hidden.getByRole('button', { name: 'Show again' }).click();
    await expect(a.page.getByRole('status').filter({ hasText: 'Board shown again.' })).toBeVisible();

    const r = await as(browser, 'resident');
    await r.page.goto('/devices');
    await expect(r.page).toHaveURL(/\/home$/);
    await a.ctx.close(); await r.ctx.close();
  });

  test('the facility manager finds devices on the Plant tab', async ({ browser }) => {
    const f = await as(browser, 'facility');
    await nav(f.page, 'Plant').click();
    await expect(f.page.getByRole('heading', { name: 'Devices', level: 1 })).toBeVisible();
    await expect(f.page.getByRole('link', { name: 'Water', exact: true })).toHaveCount(0); // on Home, not here
    await f.ctx.close();
  });

  test('a leak or power notice reaches the admin and opens the right screen', async ({ browser }, info) => {
    const k = info.project.name;
    const str = (v: string) => ({ stringValue: v });
    const mk = (id: string, type: string, title: string) => writeDoc(`societies/s1/notifications/${id}`, { audience: str('role:societyAdmin'), type: str(type), title: str(title), body: str('Test notice'), complaintId: str(''), by: str('seed'), readBy: { arrayValue: {} }, createdAt: { timestampValue: new Date().toISOString() } });
    await mk(`leak-${k}-${Date.now()}`, 'leakAlert', `Water tank is falling fast ${k}`);
    await mk(`pow-${k}-${Date.now()}`, 'powerAlert', `Power use is over the limit ${k}`);
    await mk(`wat-${k}-${Date.now()}`, 'waterAlert', `Water tank is low ${k}`);
    await mk(`dev-${k}-${Date.now()}`, 'deviceAlert', `A board went quiet ${k}`);
    const a = await as(browser, 'admin1');
    await a.page.getByRole('navigation').getByRole('link', { name: /^Alerts/ }).click();
    await a.page.getByRole('link', { name: new RegExp(`Water tank is falling fast ${k}`) }).first().click();
    await expect(a.page).toHaveURL(/\/water$/);
    await a.page.getByRole('navigation').getByRole('link', { name: /^Alerts/ }).click();
    await a.page.getByRole('link', { name: new RegExp(`Power use is over the limit ${k}`) }).first().click();
    await expect(a.page).toHaveURL(/\/electricity$/);
    await a.page.getByRole('navigation').getByRole('link', { name: /^Alerts/ }).click();
    await a.page.getByRole('link', { name: new RegExp(`Water tank is low ${k}`) }).first().click();
    await expect(a.page).toHaveURL(/\/water$/);
    await a.page.getByRole('navigation').getByRole('link', { name: /^Alerts/ }).click();
    await a.page.getByRole('link', { name: new RegExp(`A board went quiet ${k}`) }).first().click();
    await expect(a.page).toHaveURL(/\/devices$/);
    await expect(a.page.getByRole('region', { name: 'Device alert log' }).getByText(new RegExp(`A board went quiet ${k}`)).first()).toBeVisible();
    await a.page.goto('/water');
    await expect(a.page.getByRole('region', { name: 'Water alert log' }).getByText(new RegExp(`Water tank is low ${k}`)).first()).toBeVisible();
    await a.ctx.close();
  });

  test('the admin sets the water alert levels; a bad value is refused; a resident has no form', async ({ browser }) => {
    const a = await as(browser, 'admin1');
    await a.page.getByRole('link', { name: 'Water', exact: true }).click();
    const form = a.page.getByRole('form', { name: 'Water alert settings' });
    await form.getByLabel('Tank low alert at (%)').fill('30');
    await form.getByLabel('Tank full alert at (%)').fill('20');
    await form.getByRole('button', { name: 'Save alert settings' }).click();
    await expect(form.getByRole('alert')).toBeVisible();
    await form.getByLabel('Tank full alert at (%)').fill('95');
    await form.getByRole('button', { name: 'Save alert settings' }).click();
    await expect(form.getByText('Alert settings saved.')).toBeVisible();
    await expect(a.page.getByText('The tank is below 30%.')).toBeVisible();
    await form.getByRole('button', { name: 'Back to defaults' }).click();
    await expect(form.getByText('Alert settings set back to the defaults.')).toBeVisible();
    const r = await as(browser, 'resident');
    await r.page.getByRole('link', { name: 'Water', exact: true }).click();
    await expect(r.page.getByRole('heading', { name: 'Water', level: 1 })).toBeVisible();
    await expect(r.page.getByRole('form', { name: 'Water alert settings' })).toHaveCount(0);
    await a.ctx.close(); await r.ctx.close();
  });

  test('the admin downloads the history as CSV; a resident has no export or alert log', async ({ browser }) => {
    const a = await as(browser, 'admin1');
    await a.page.getByRole('link', { name: 'Water', exact: true }).click();
    // The button can be pressed before the history has loaded; try again until the file has rows.
    await expect(async () => {
      const dl = a.page.waitForEvent('download');
      await a.page.getByRole('button', { name: 'Download CSV' }).click();
      const file = await dl;
      expect(file.suggestedFilename()).toMatch(/^nexus-history-\d{4}-\d{2}-\d{2}\.csv$/);
      const text = await (await import('node:fs/promises')).readFile((await file.path())!, 'utf8');
      expect(text.split('\n')[0]).toBe('time_utc,power_w,energy_kwh,water_total_l,tank_level_pct,flow_l_per_min,data');
      expect(text.split('\n').length).toBeGreaterThan(5);
    }).toPass({ timeout: 20_000 });
    const r = await as(browser, 'resident');
    await r.page.getByRole('link', { name: 'Water', exact: true }).click();
    await expect(r.page.getByRole('heading', { name: 'Water', level: 1 })).toBeVisible();
    await expect(r.page.getByRole('button', { name: 'Download CSV' })).toHaveCount(0);
    await expect(r.page.getByRole('region', { name: 'Water alert log' })).toHaveCount(0);
    await a.ctx.close(); await r.ctx.close();
  });

  test('the admin sees the hardware prototype view with honest values; a resident does not', async ({ browser }) => {
    const a = await as(browser, 'admin1');
    await a.page.getByRole('link', { name: 'Hardware', exact: true }).click();
    await expect(a.page.getByRole('heading', { name: 'Hardware prototype', level: 1 })).toBeVisible();
    const list = a.page.getByRole('list', { name: 'Sensor list' });
    await expect(list.getByRole('listitem')).toHaveCount(10);
    for (const l of await list.locator('[aria-label]').all()) await expect(l).toHaveAttribute('aria-label', /: (-?\d|--|sensor offline|no reading|No flame|Flame|Sensor offline)/i);
    await expect(a.page.getByText('NOT a fire alarm')).toBeVisible();
    await expect(a.page.getByText('0 of 8 done')).toBeVisible();
    await a.page.getByRole('checkbox', { name: /Install Arduino IDE 2/ }).check();
    await expect(a.page.getByText('1 of 8 done')).toBeVisible();
    await a.page.reload();
    await expect(a.page.getByRole('checkbox', { name: /Install Arduino IDE 2/ })).toBeChecked();
    const r = await as(browser, 'resident');
    await r.page.goto('/hardware');
    await expect(r.page.getByRole('heading', { name: 'Hardware prototype' })).toHaveCount(0);
    await a.ctx.close(); await r.ctx.close();
  });
});
