import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { signInOk } from './helpers';

// Serious and critical problems fail the test; lesser notes are only listed in the report.
async function scan(page: Page, label: string) {
  await page.waitForTimeout(700);
  const res = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).exclude('canvas').analyze();
  const bad = res.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  if (process.env.A11Y_REPORT) for (const v of bad) for (const n of v.nodes.slice(0, 4)) console.log(`A11Y ${label} | ${v.id} | ${n.target.join(' ')} | ${(n.any[0]?.message ?? n.failureSummary ?? '').replace(/\s+/g, ' ').slice(0, 170)}`);
  expect(bad.map((v) => `${label}: ${v.id} (${v.nodes.length}) ${v.nodes[0]?.target?.join(' ')}`), label).toEqual([]);
}

const SCREENS: [string, string, string][] = [
  ['resident', '/home', 'resident home'], ['resident', '/more', 'more'], ['resident', '/alerts', 'alerts'],
  ['resident', '/complaints', 'complaints'], ['resident', '/amenities', 'amenities'], ['resident', '/payments', 'payments'],
  ['admin1', '/home', 'admin home'], ['admin1', '/requests', 'requests'], ['admin1', '/water', 'water'], ['admin1', '/electricity', 'electricity'],
  ['admin1', '/audit', 'audit'], ['guard', '/visitors', 'guard visitors'], ['resident', '/sos', 'sos'], ['resident', '/helpers', 'helpers resident'], ['resident', '/contacts', 'contacts'], ['resident', '/notices', 'notice board'], ['resident', '/events', 'events'], ['facility', '/events', 'events editor'], ['visitor', '/events', 'events visitor'], ['facility', '/notices', 'notice board editor'], ['admin1', '/moves', 'move admin'], ['resident', '/moves', 'move resident'], ['admin1', '/export', 'export admin'], ['accountant', '/export', 'export accountant'], ['facility', '/contacts', 'contacts editor'], ['visitor', '/contacts', 'contacts visitor'], ['guard', '/helpers', 'helpers guard'], ['guard', '/parcels', 'parcels guard'], ['resident', '/parcels', 'parcels resident'], ['admin1', '/parcels', 'parcels admin'], ['resident', '/lost-found', 'lost and found resident'], ['guard', '/lost-found', 'lost and found guard'], ['admin1', '/lost-found', 'lost and found admin'], ['resident', '/vehicles', 'vehicles resident'], ['guard', '/vehicles', 'vehicles guard'], ['admin1', '/vehicles', 'vehicles admin'], ['admin1', '/helpers', 'helpers admin'], ['admin1', '/sos', 'sos admin editor'], ['accountant', '/invoices', 'invoices'],
];

test.describe('accessibility checks (axe, WCAG A and AA)', () => {
  test('sign-in page', async ({ page }) => { await page.goto('/signin'); await scan(page, 'sign in'); });
  for (const [who, path, label] of SCREENS) {
    test(label, async ({ page }) => { await signInOk(page, who); await page.goto(path); await scan(page, label); });
  }
});

test.describe('accessibility choices', () => {
  test('text size: choose Large, it applies, sticks after reload, and the page still checks clean', async ({ page }) => {
    await signInOk(page, 'resident');
    await page.goto('/more');
    await page.getByRole('radiogroup', { name: 'Text size' }).getByRole('radio', { name: 'Large', exact: true }).click();
    await expect(page.locator('html')).toHaveAttribute('data-text', 'large');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-text', 'large');
    await scan(page, 'more at large text');
    await page.getByRole('radiogroup', { name: 'Text size' }).getByRole('radio', { name: 'Extra large' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-text', 'xlarge');
    await page.getByRole('radiogroup', { name: 'Text size' }).getByRole('radio', { name: 'Normal', exact: true }).click();
  });

  test('dark theme also passes the checks', async ({ page }) => {
    await signInOk(page, 'resident');
    await page.goto('/more');
    await page.getByRole('radiogroup', { name: 'Theme' }).getByRole('radio', { name: 'Dark' }).click();
    await scan(page, 'more dark');
    await page.goto('/home');
    await scan(page, 'home dark');
  });

  test('keyboard: the skip link is the first stop and moves focus to the page content', async ({ page }) => {
    await signInOk(page, 'resident');
    await page.goto('/home');
    await expect(page.getByRole('navigation')).toBeVisible();
    await page.keyboard.press('Tab');
    const skip = page.getByRole('link', { name: 'Skip to content' });
    await expect(skip).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('main#main')).toBeFocused();
  });

  test('status chips carry a mark as well as a colour', async ({ page }) => {
    await signInOk(page, 'admin1');
    await page.goto('/home');
    await expect(page.locator('.chip.ok, .chip.warn, .chip.bad').first()).toBeVisible();
    const marks = await page.evaluate(() => [...document.querySelectorAll('.chip.ok, .chip.warn, .chip.bad')].map((e) => getComputedStyle(e, '::before').content));
    expect(marks.length).toBeGreaterThan(0);
    for (const m of marks) expect(m).not.toMatch(/^(none|normal)$/);
  });

  test('the Aa button next to the globe sets theme and text size from any screen, and More follows', async ({ page }) => {
    await signInOk(page, 'resident');
    await page.getByRole('button', { name: 'Appearance' }).click();
    await page.getByRole('radiogroup', { name: 'Text size' }).getByRole('radio', { name: 'Large', exact: true }).click();
    await page.getByRole('radiogroup', { name: 'Theme' }).getByRole('radio', { name: 'Dark' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-text', 'large');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.keyboard.press('Escape');
    await page.getByRole('navigation').getByRole('link', { name: 'More', exact: true }).click();
    await expect(page.getByRole('radiogroup', { name: 'Text size' }).getByRole('radio', { name: 'Large', exact: true })).toBeChecked();
    await page.getByRole('radiogroup', { name: 'Theme' }).getByRole('radio', { name: 'Light' }).click();
    await page.getByRole('radiogroup', { name: 'Text size' }).getByRole('radio', { name: 'Normal', exact: true }).click();
  });
});
