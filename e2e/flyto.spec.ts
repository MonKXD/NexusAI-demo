import { expect, test, type Browser, type Page } from '@playwright/test';
import { signInOk } from './helpers';

async function as(browser: Browser, key: string): Promise<Page> {
  const p = await (await browser.newContext()).newPage();
  await signInOk(p, key);
  return p;
}
type Tw = { pulsing: boolean; lookingAt: { x: number; y: number; z: number } };
const twin = (p: Page) => p.evaluate(() => { const t = (window as unknown as { __twin?: Tw }).__twin; return t ? { pulsing: t.pulsing, at: [t.lookingAt.x, t.lookingAt.y, t.lookingAt.z] } : null; });

test.describe('Show in 3D (Phase 38)', () => {
  test('a tank alert flies to the water tank with a pulsing ring; closing returns to the whole society', async ({ browser }) => {
    test.setTimeout(80_000);
    const p = await as(browser, 'admin1');
    await p.emulateMedia({ reducedMotion: 'reduce' }); // jump, do not fly: the check is where the camera ends up
    await p.goto(`/twin?alert=tankSoon&t=${Date.now()}`);
    const card = p.getByRole('status', { name: 'Alert shown in 3D' });
    await expect(card.getByRole('heading', { name: 'Tank alert' })).toBeVisible({ timeout: 20_000 });
    await expect.poll(async () => (await twin(p))?.pulsing, { timeout: 15_000 }).toBe(true);
    await expect(p.getByRole('region', { name: /Card for Water tank/ })).toBeVisible();
    const at = (await twin(p))!.at;
    await card.getByRole('button', { name: 'Close alert' }).click();
    await expect(card).toHaveCount(0);
    await expect.poll(async () => (await twin(p))?.pulsing).toBe(false);
    expect((await twin(p))!.at).not.toEqual(at);
    expect(new URL(p.url()).search).toBe('');
  });

  test('a leak alert has no place: the whole society with a note, no ring; an unknown type is ignored', async ({ browser }) => {
    const p = await as(browser, 'guard');
    await p.goto('/twin?alert=leakAlert');
    const card = p.getByRole('status', { name: 'Alert shown in 3D' });
    await expect(card.getByText('This alert has no place, so the whole society is shown.')).toBeVisible({ timeout: 20_000 });
    await expect(card.getByText('Time not known')).toBeVisible();
    expect((await twin(p))?.pulsing).toBe(false);
    await p.goto('/twin?alert=hack');
    await expect(p.getByRole('status', { name: 'Alert shown in 3D' })).toHaveCount(0);
  });

  test('an SOS in Alerts has a Show in 3D button that opens the 3D view with the sender note; Hindi label', async ({ browser }, info) => {
    test.setTimeout(100_000);
    const sender = info.project.name === 'phone' ? { key: 'resident', name: 'Ravi Resident' } : { key: 'admin1', name: 'Asha Admin' };
    const sp = await (await browser.newContext()).newPage();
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

    const g = await as(browser, 'guard');
    await g.goto('/alerts');
    const item = g.getByRole('listitem').filter({ hasText: /SOS: .* needs help/ }).filter({ hasText: sender.name }).first();
    await item.getByRole('link', { name: 'Show in 3D' }).click();
    await expect(g).toHaveURL(/\/twin\?alert=sosAlert/);
    const card = g.getByRole('status', { name: 'Alert shown in 3D' });
    await expect(card.getByRole('heading', { name: 'SOS alert' })).toBeVisible({ timeout: 20_000 });
    // the seeded directory gives every person flat A-1, which is not a flat in the drawn society: the note says so
    await expect(card.getByText("We could not find the sender's flat in the 3D view. The whole society is shown.")).toBeVisible();

    // a person who has no 3D view (visitor) gets no button
    const v = await as(browser, 'visitor');
    await v.goto('/alerts');
    await expect(v.getByRole('link', { name: 'Show in 3D' })).toHaveCount(0);
    await g.evaluate(() => localStorage.setItem('nexus.lang', 'hi'));
    await g.goto('/alerts');
    await expect(g.getByRole('link', { name: '3D में दिखाएँ' }).first()).toBeVisible();
  });
});
