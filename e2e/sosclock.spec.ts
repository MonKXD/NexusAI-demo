import { expect, test, type Page } from '@playwright/test';
import { signInOk } from './helpers';

/** Makes this page's clock run `fn(real)` ahead, as a phone with a wrong date or time would. */
const skew = (page: Page, mode: 'early-next-slot' | 'far-ahead') => page.addInitScript((m) => {
  const real = Date.now.bind(Date);
  const slot = 120_000;
  const base = real();
  const offset = m === 'far-ahead' ? 6 * slot + 30_000 : (Math.floor(base / slot) + 1) * slot + 10_000 - base; // early in the NEXT slot
  Date.now = () => real() + offset;
  localStorage.setItem('nexus.sos.test', '1');
}, mode);
async function hold(page: Page) {
  const box = (await page.getByRole('button', { name: 'Hold to send SOS' }).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await expect(page.getByText(/Sending SOS in \d+ seconds/)).toBeVisible({ timeout: 3000 });
  await page.mouse.up();
}

test.describe('SOS with a wrong phone clock (Phase 33)', () => {
  test('a clock one slot ahead still sends (retry with the neighbouring slot)', async ({ page }, info) => {
    test.skip(info.project.name !== 'phone', 'one sender only, so run once');
    await skew(page, 'early-next-slot');
    await signInOk(page, 'admin2');
    await page.goto('/sos');
    await hold(page);
    await expect(page.getByText(/SOS sent to your society/)).toBeVisible({ timeout: 10_000 });
  });
  test('a clock far off says NOT sent and tells the person to check the date and time', async ({ page }) => {
    await skew(page, 'far-ahead');
    await signInOk(page, 'resident');
    await page.goto('/sos');
    await hold(page);
    await expect(page.getByText('SOS was NOT sent.')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText(/your phone date or time may be wrong/)).toBeVisible();
  });
});
