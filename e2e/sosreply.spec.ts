import { expect, test, type Browser, type Page } from '@playwright/test';
import { signInOk } from './helpers';

async function as(browser: Browser, key: string): Promise<Page> {
  const p = await (await browser.newContext()).newPage();
  await signInOk(p, key);
  return p;
}

test.describe('SOS replies (Phase 28)', () => {
  test('a guard says "I\'m on it"; the sender sees who is coming, then resolved; the reply can be taken back', async ({ browser }, info) => {
    test.setTimeout(100_000);
    const sender = info.project.name === 'phone' ? { key: 'resident', name: 'Ravi Resident' } : { key: 'admin1', name: 'Asha Admin' };
    const c = await browser.newContext(); const sp = await c.newPage();
    await sp.addInitScript(() => localStorage.setItem('nexus.sos.test', '1'));
    await signInOk(sp, sender.key);
    await sp.goto('/sos');
    const b = sp.getByRole('button', { name: 'Hold to send SOS' });
    const box = (await b.boundingBox())!;
    await sp.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await sp.mouse.down();
    await expect(sp.getByText(/Sending SOS in \d+ seconds/)).toBeVisible({ timeout: 3000 });
    await sp.mouse.up();
    await expect(sp.getByText(/SOS sent to your society/)).toBeVisible({ timeout: 8000 });
    await expect(sp.getByText(/Nobody has confirmed they saw it yet/)).toBeVisible();

    const g = await as(browser, 'guard');
    await g.goto('/alerts');
    const item = g.getByRole('listitem').filter({ hasText: /SOS: .* needs help/ }).filter({ hasText: sender.name }).first();
    await expect(item).toBeVisible();
    await item.getByRole('button', { name: "I'm on it" }).click();
    await expect(item.getByText("You said you're on it")).toBeVisible();

    await expect(sp.getByRole('heading', { name: 'Help is on the way' })).toBeVisible();
    await expect(sp.getByText(/Security guard\) is on it/)).toBeVisible();
    await expect(sp.getByText(/Nobody has confirmed they saw it yet/)).toHaveCount(0);
    await sp.goto('/alerts');
    await expect(sp.getByText(/Security guard\) is on it/).first()).toBeVisible();
    if (sender.key === 'resident') await expect(sp.getByRole('button', { name: "I'm on it" })).toHaveCount(0);

    const f = await as(browser, 'facility');
    await f.goto('/alerts');
    const fi = f.getByRole('listitem').filter({ hasText: /SOS: .* needs help/ }).filter({ hasText: sender.name }).first();
    await expect(fi.getByText(/Security guard\) is on it/)).toBeVisible();
    await expect(fi.getByRole('button', { name: "I'm on it" })).toBeVisible();
    const r = await as(browser, 'resident');
    await r.goto('/alerts');
    await expect(r.getByRole('button', { name: "I'm on it" })).toHaveCount(0);

    await item.getByRole('button', { name: 'Mark resolved' }).click();
    await expect(item.getByText('You marked it resolved')).toBeVisible();
    await sp.goto('/sos');
    await expect(sp.getByText(/Marked resolved by .*Security guard/)).toBeVisible();

    await item.getByRole('button', { name: 'Take back' }).click();
    await expect(item.getByRole('button', { name: "I'm on it" })).toBeVisible();
    await c.close();
  });
});
