import { expect, test, type Page } from '@playwright/test';
import { signInOk, sosSent } from './helpers';

const fast = (page: Page) => page.addInitScript(() => localStorage.setItem('nexus.sos.test', '1'));
async function hold(page: Page) {
  const b = page.getByRole('button', { name: 'Hold to send SOS' });
  const box = (await b.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await expect(page.getByText(/Sending SOS in \d+ seconds/)).toBeVisible({ timeout: 3000 });
  await page.mouse.up();
}

test.describe('SOS (Phase 20)', () => {
  test('a resident sees the SOS link, the three national numbers and the warning; a visitor has none of it', async ({ page, browser }) => {
    await signInOk(page, 'resident');
    await page.getByRole('link', { name: 'SOS · Emergency' }).click();
    await expect(page.getByRole('heading', { name: 'SOS', level: 1 })).toBeVisible();
    await expect(page.getByText('This does not replace calling the emergency services.')).toBeVisible();
    for (const [name, n] of [['Police', '100'], ['Fire brigade', '101'], ['Ambulance', '102']]) await expect(page.getByRole('link', { name: `Call ${name} ${n}` })).toHaveAttribute('href', `tel:${n}`);
    const v = await browser.newContext(); const vp = await v.newPage();
    await signInOk(vp, 'visitor');
    await expect(vp.getByRole('link', { name: 'SOS · Emergency' })).toHaveCount(0);
    await vp.goto('/sos');
    await expect(vp.getByRole('heading', { name: 'SOS', level: 1 })).toHaveCount(0);
    await v.close();
  });

  test('letting go early sends nothing, and the countdown can be cancelled', async ({ page }) => {
    await fast(page);
    await signInOk(page, 'resident');
    await page.goto('/sos');
    const b = page.getByRole('button', { name: 'Hold to send SOS' });
    const box = (await b.boundingBox())!;
    await page.mouse.move(box.x + 20, box.y + 20); await page.mouse.down(); await page.waitForTimeout(100); await page.mouse.up();
    await expect(page.getByRole('button', { name: 'Hold to send SOS' })).toBeVisible();
    await hold(page);
    await page.getByRole('button', { name: 'Cancel. I do not need help' }).click();
    await expect(page.getByRole('button', { name: 'Hold to send SOS' })).toBeVisible();
    await page.waitForTimeout(2500);
    await expect(page.getByText('SOS sent to your society')).toHaveCount(0);
  });

  test('a sent SOS reaches the guard in Alerts with name and flat, and a second press within 2 minutes says NOT sent', async ({ browser }, info) => {
    const sender = info.project.name === 'phone' ? { key: 'maintenance', name: 'Manoj Maintenance' } : { key: 'accountant', name: 'Anu Accountant' };
    // The app allows one SOS per person per 2-minute slot. If a slot boundary fell between the two presses the second one would
    // (correctly) be sent, so start only when at least 40 seconds of the current slot are left.
    test.setTimeout(100_000);
    const left = 120_000 - (Date.now() % 120_000);
    if (left < 40_000) await new Promise((r) => setTimeout(r, left + 500));
    const c1 = await browser.newContext(); const p1 = await c1.newPage();
    await fast(p1);
    await signInOk(p1, sender.key);
    await p1.goto('/sos');
    await hold(p1);
    await sosSent(p1);
    await expect(p1.getByText("SOS sent to your society's admin, facility manager and guard.")).toBeVisible({ timeout: 22_000 }); // all three told, so a second press has nobody left to tell
    await p1.getByRole('button', { name: 'Done' }).click();
    await hold(p1);
    await expect(p1.getByText('SOS was NOT sent.')).toBeVisible({ timeout: 8000 });

    const c2 = await browser.newContext(); const p2 = await c2.newPage();
    await signInOk(p2, 'guard');
    await p2.getByRole('navigation').getByRole('link', { name: /^Alerts/ }).click();
    await expect(p2.getByRole('link', { name: new RegExp(`SOS: ${sender.name} needs help`) }).first()).toBeVisible();
    await c1.close(); await c2.close();
  });

  test('the admin adds a society number, residents see it, and a bad number is refused', async ({ browser }, info) => {
    const label = `Guard room ${info.project.name}`;
    const a = await browser.newContext(); const ap = await a.newPage();
    await signInOk(ap, 'admin1'); await ap.goto('/sos');
    await ap.getByLabel('Name', { exact: true }).fill(label);
    await ap.getByLabel('Phone number', { exact: true }).fill('12');
    await ap.getByRole('button', { name: 'Add number' }).click();
    await expect(ap.getByRole('alert')).toContainText('3 to 15 digits');
    await ap.getByLabel('Phone number', { exact: true }).fill('98765 43210');
    await ap.getByRole('button', { name: 'Add number' }).click();
    await expect(ap.getByText('Saved')).toBeVisible();
    const r = await browser.newContext(); const rp = await r.newPage();
    await signInOk(rp, 'resident'); await rp.goto('/sos');
    await expect(rp.getByRole('link', { name: `Call ${label} 98765 43210` })).toHaveAttribute('href', 'tel:9876543210');
    await ap.getByRole('button', { name: `Remove ${label}` }).click();
    await expect(rp.getByRole('link', { name: `Call ${label} 98765 43210` })).toHaveCount(0);
    await a.close(); await r.close();
  });
});
