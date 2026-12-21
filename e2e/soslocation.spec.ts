import { expect, test, type Browser, type Page } from '@playwright/test';
import { signInOk } from './helpers';

async function as(browser: Browser, key: string): Promise<Page> {
  const p = await (await browser.newContext()).newPage();
  await signInOk(p, key);
  return p;
}
async function pressSos(p: Page) {
  await p.goto('/sos');
  const box = (await p.getByRole('button', { name: 'Hold to send SOS' }).boundingBox())!;
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await p.mouse.down();
  await expect(p.getByText(/Sending SOS in \d+ seconds/)).toBeVisible({ timeout: 3000 });
  await p.mouse.up();
  await expect(p.getByText(/SOS sent to your society/)).toBeVisible({ timeout: 8000 });
}

test.describe('SOS share location (Phase 29)', () => {
  test('asked each time and blocked first; then shared with a map link, accuracy, an audit record when opened; stop hides it', async ({ browser }, info) => {
    test.setTimeout(100_000);
    // Senders no other SOS test uses (the same sender cannot press twice in one 2-minute slot): phone = facility, laptop = guard.
    const sender = info.project.name === 'phone' ? { key: 'facility', name: 'Farid Facility', viewer: 'guard' } : { key: 'guard', name: 'Gita Guard', viewer: 'facility' };
    const c = await browser.newContext(); // location starts blocked
    const sp = await c.newPage();
    await sp.addInitScript(() => localStorage.setItem('nexus.sos.test', '1'));
    await signInOk(sp, sender.key);
    await pressSos(sp);
    // The SOS is already sent; the question comes after and the default is Skip.
    await expect(sp.getByRole('heading', { name: 'Share your location?' })).toBeVisible();

    const g = await as(browser, sender.viewer);
    await g.goto('/alerts');
    const item = g.getByRole('listitem').filter({ hasText: /SOS: .* needs help/ }).filter({ hasText: sender.name }).first();
    await expect(item.getByText('Location not shared. Call them.')).toBeVisible();
    await expect(item.getByRole('link', { name: 'Show location on map' })).toHaveCount(0);

    // Blocked: a clear message, and the SOS stays sent.
    await sp.getByRole('button', { name: 'Share my location' }).click();
    await expect(sp.getByRole('alert').filter({ hasText: /Location is blocked|Could not find your location/ })).toBeVisible({ timeout: 15_000 });
    await expect(item.getByText('Location not shared. Call them.')).toBeVisible();

    // Allowed now: try again.
    await c.grantPermissions(['geolocation']);
    await c.setGeolocation({ latitude: 12.97161, longitude: 77.59461, accuracy: 18 });
    await sp.getByRole('button', { name: 'Try again' }).click();
    await expect(sp.getByText('Location shared with responders for 1 hour.')).toBeVisible({ timeout: 10_000 });

    const link = item.getByRole('link', { name: 'Show location on map' });
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute('href', 'https://www.google.com/maps?q=12.97161,77.59461');
    await expect(item.getByText(/about 18 m accuracy · shared/)).toBeVisible();

    const r = await as(browser, 'resident');
    await r.goto('/alerts');
    await expect(r.getByRole('link', { name: 'Show location on map' })).toHaveCount(0);

    // Opening the map is recorded in the audit log (the click is stopped so no new tab opens).
    await link.evaluate((el) => el.addEventListener('click', (e) => e.preventDefault()));
    await link.click();
    const a = await as(browser, 'admin1');
    await a.goto('/audit');
    await expect(a.getByText('Opened a shared SOS location').first()).toBeVisible({ timeout: 10_000 });

    await sp.getByRole('button', { name: 'Stop sharing' }).click();
    await expect(sp.getByText('Location not shared.')).toBeVisible();
    await expect(item.getByText('Location not shared. Call them.')).toBeVisible();
  });
});
