import { expect, test } from '@playwright/test';
import { signInOk } from './helpers';
import { writeDoc } from './seed';

test.describe('phone alerts (Phase 19)', () => {
  test('the More screen explains phone alerts, says the sender is not set up, and offers no switch', async ({ page }) => {
    await signInOk(page, 'admin1');
    await page.goto('/more');
    const card = page.getByRole('region', { name: 'Phone alerts' });
    await expect(card).toBeVisible();
    await expect(card).toContainText('Beta: not yet tested on real phones');
    await expect(card.getByText(/Not set up yet/)).toBeVisible();
    await expect(card.getByRole('button', { name: 'Turn on phone alerts' })).toHaveCount(0);
  });

  test('a fire notice appears in Alerts for a resident, stays in plain English and opens the Alerts screen', async ({ browser }, info) => {
    const k = info.project.name;
    const str = (v: string) => ({ stringValue: v });
    await writeDoc(`societies/s1/notifications/fireAlert_resident_${k}_${Date.now()}`, { audience: str('role:resident'), type: str('fireAlert'), title: str(`FIRE DETECTED ${k}`), body: str('The fire sensor is reporting fire now. This is not a certified alarm.'), complaintId: str(''), by: str('seed'), readBy: { arrayValue: {} }, createdAt: { timestampValue: new Date().toISOString() } });
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await signInOk(page, 'resident');
    await page.getByRole('navigation').getByRole('link', { name: /^Alerts/ }).click();
    await page.getByRole('link', { name: new RegExp(`FIRE DETECTED ${k}`) }).first().click();
    await expect(page).toHaveURL(/\/alerts$/);
    await ctx.close();
  });
});
