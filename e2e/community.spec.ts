import { expect, test, type Browser } from '@playwright/test';
import { signInOk } from './helpers';

async function as(browser: Browser, key: string) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await signInOk(page, key);
  return { ctx, page };
}
const input = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

test.describe('visitor passes, amenities and parking', () => {
  test('resident makes a pass, guard checks it by code, allows entry, and refuses a second use', async ({ browser }, info) => {
    const visitor = `Guest ${info.project.name} ${Date.now()}`;
    const r = await as(browser, 'resident');
    await r.page.getByRole('link', { name: 'Visitor passes' }).click();
    await r.page.getByLabel('Visitor name').fill(visitor);
    await r.page.getByLabel('Visitor phone (optional)').fill('+91 98765 43210');
    await r.page.getByLabel('Purpose (optional)').fill('Dinner');
    await r.page.getByLabel('Valid from').fill(input(new Date(Date.now() - 5 * 60000)));
    await r.page.getByLabel('Valid until').fill(input(new Date(Date.now() + 3 * 3600000)));
    await r.page.getByRole('button', { name: 'Create pass' }).click();
    await expect(r.page.locator('p[role="status"]').first()).toContainText(`Pass created for ${visitor}`);
    const card = r.page.getByRole('listitem', { name: `Pass for ${visitor}` });
    await expect(card.getByText('Valid', { exact: true })).toBeVisible();
    await expect(card.getByRole('img', { name: /QR code/ })).toBeVisible();
    await expect(card.getByText('Validity window')).toBeVisible();
    await expect(card.getByText(/left$/)).toBeVisible();
    await expect(card.getByText('+91 98765 43210')).toBeVisible();
    await expect(card.getByRole('button', { name: 'Copy code' })).toBeVisible();
    const code = (await card.locator('code').textContent())!.trim();

    const g = await as(browser, 'guard');
    await g.page.getByRole('link', { name: 'Visitors', exact: true }).first().click();
    await g.page.getByLabel('Or type the pass code').fill(`nexus-pass:s1:${code}`);
    await g.page.getByRole('button', { name: 'Check code' }).click();
    const result = g.page.getByLabel('Pass result');
    await expect(result.getByText('Valid pass')).toBeVisible();
    await expect(result.getByText(visitor)).toBeVisible();
    await expect(result.getByText(/Flat A-1/)).toBeVisible();
    await expect(result.getByText(/98765 43210/)).toBeVisible(); // the guard sees the visitor's phone
    await result.getByRole('button', { name: 'Allow entry' }).click();
    await expect(g.page.locator('p[role="status"]').first()).toContainText(`Entry recorded for ${visitor}`);
    await expect(g.page.getByText(visitor).first()).toBeVisible();

    // single entry pass is now used
    await g.page.getByLabel('Or type the pass code').fill(`nexus-pass:s1:${code}`);
    await g.page.getByRole('button', { name: 'Check code' }).click();
    await expect(g.page.getByLabel('Pass result').getByText('Do not allow')).toBeVisible();
    await g.page.getByLabel('Pass result').getByRole('button', { name: 'Clear' }).click();

    // resident sees the visit
    await expect(r.page.getByText('Entered').first()).toBeVisible();
    await expect(card.getByText('All entries used')).toBeVisible();
    await g.ctx.close(); await r.ctx.close();
  });

  test('guard refuses a made-up code and a cancelled pass', async ({ browser }, info) => {
    const visitor = `Cancel ${info.project.name} ${Date.now()}`;
    const r = await as(browser, 'resident');
    await r.page.getByRole('link', { name: 'Visitor passes' }).click();
    await r.page.getByLabel('Visitor name').fill(visitor);
    await r.page.getByRole('button', { name: 'Create pass' }).click();
    const card = r.page.getByRole('listitem', { name: `Pass for ${visitor}` });
    const id = (await card.locator('code').textContent())!.trim();
    await card.getByRole('button', { name: 'Cancel pass' }).click();
    await expect(card.getByText('Cancelled')).toBeVisible();

    const g = await as(browser, 'guard');
    await g.page.getByRole('link', { name: 'Visitors', exact: true }).first().click();
    await g.page.getByLabel('Or type the pass code').fill(`nexus-pass:s1:${id}`);
    await g.page.getByRole('button', { name: 'Check code' }).click();
    await expect(g.page.getByLabel('Pass result').getByText('Do not allow')).toBeVisible();
    await g.page.getByLabel('Pass result').getByRole('button', { name: 'Clear' }).click();
    await g.page.getByLabel('Or type the pass code').fill('hello');
    await g.page.getByRole('button', { name: 'Check code' }).click();
    await expect(g.page.getByLabel('Pass result').getByText(/Not a Nexus AI pass code/)).toBeVisible();
    await g.ctx.close(); await r.ctx.close();
  });

  test('a pass needs a name and a sensible window', async ({ browser }) => {
    const r = await as(browser, 'resident');
    await r.page.getByRole('link', { name: 'Visitor passes' }).click();
    await r.page.getByRole('button', { name: 'Create pass' }).click();
    await expect(r.page.getByRole('alert')).toBeVisible();
    await r.ctx.close();
  });

  test('resident books a clubhouse slot from the calendar, sees the confirmation, and cancels', async ({ browser }, info) => {
    const start = info.project.name.toLowerCase().includes('phone') ? '08:00' : '10:00';
    const r = await as(browser, 'resident');
    await r.page.getByRole('link', { name: 'Book amenity' }).click();
    await expect(r.page.getByRole('button', { name: /^Clubhouse/ })).toHaveAttribute('aria-pressed', 'true');
    const days = r.page.getByRole('group', { name: 'Pick a day' }).locator('button:enabled');
    if ((await days.count()) < 2) { await r.page.getByRole('button', { name: 'Next month' }).click(); await days.nth(0).click(); } else await days.nth(1).click(); // tomorrow, never "past"
    const slot = r.page.getByRole('button', { name: `Slot ${start}`, exact: true });
    await expect(slot).toContainText(/of 2 free/);
    await slot.click();
    await r.page.getByRole('group', { name: 'Confirm booking' }).getByRole('button', { name: `Book ${start}` }).click();
    await expect(r.page.getByRole('status', { name: 'Booking confirmed' })).toBeVisible();
    await expect(slot).toContainText('You booked this');
    await expect(slot).toBeDisabled();
    const mine = r.page.getByRole('listitem', { name: new RegExp(`^Booking Clubhouse .* ${start}$`) });
    await expect(mine).toBeVisible();
    await expect(mine.getByRole('link', { name: /to Google Calendar$/ })).toHaveAttribute('href', new RegExp(`^https://calendar\\.google\\.com/calendar/render\\?action=TEMPLATE&text=Clubhouse&dates=\\d{8}T${start.replace(':', '')}00%2F\\d{8}T`));
    await mine.getByRole('button', { name: 'Cancel booking' }).click();
    await expect(r.page.locator('p[role="status"]').first()).toContainText('Booking cancelled');
    await expect(slot).toBeEnabled();
    await r.ctx.close();
  });

  test('admin adds an amenity and rejects bad hours', async ({ browser }, info) => {
    const name = `Court ${info.project.name}`;
    const a = await as(browser, 'admin1');
    await a.page.getByRole('link', { name: 'Amenities' }).click();
    await a.page.getByRole('button', { name: 'Add amenity' }).click();
    const form = a.page.getByRole('form', { name: 'Add amenity' });
    await form.getByLabel('Name').fill(name);
    await form.getByLabel('Opens').fill('10:00');
    await form.getByLabel('Closes').fill('09:00');
    await form.getByRole('button', { name: 'Save amenity' }).click();
    await expect(form.getByRole('alert')).toContainText('Closing time must be after opening time');
    await form.getByLabel('Closes').fill('12:00');
    // a real (tiny) PNG is picked; the app shrinks it to a JPEG cover
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAABAAAAAJCAIAAAC0SDtlAAAAFElEQVR4nGM4sSCPJMQwqmFQaAAA+FYIcLeX/ksAAAAASUVORK5CYII=', 'base64');
    await form.getByLabel('Cover photo file').setInputFiles({ name: 'cover.png', mimeType: 'image/png', buffer: png });
    await expect(form.getByRole('img', { name: 'Cover photo preview' })).toBeVisible();
    await form.getByRole('button', { name: 'Save amenity' }).click();
    await expect(a.page.getByText(name).first()).toBeVisible();
    const r = await as(browser, 'resident');
    await r.page.getByRole('link', { name: 'Book amenity' }).click();
    await expect(r.page.getByRole('img', { name: `${name} cover photo` })).toBeVisible();
    await expect(r.page.getByRole('img', { name: 'Clubhouse cover photo' })).toHaveCount(0); // none added: plain placeholder
    await r.ctx.close();
    await a.ctx.close();
  });

  test('guard marks a visitor bay in use, assigns a pass to it, and frees it; resident sees counts as manual', async ({ browser }, info) => {
    test.skip(!info.project.name.toLowerCase().includes('phone'), 'one project only: the slot is shared');
    test.setTimeout(90_000); // several sign-ins on a busy emulator
    // A fire alarm from the sensor tests (same society, running in parallel) can cover the page, so buttons are triggered directly.
    const g = await as(browser, 'guard');
    await g.page.getByRole('link', { name: 'Parking' }).dispatchEvent('click');
    const bay = g.page.getByRole('group', { name: 'Visitor slot V-1' });
    const leftover = g.page.getByRole('button', { name: 'Mark V-1 free' });
    if (await leftover.isVisible({ timeout: 1500 }).catch(() => false)) await leftover.dispatchEvent('click'); // a failed earlier run may have left it in use
    await expect(g.page.getByText(/not live data/)).toBeVisible();
    await expect(g.page.getByLabel('Parking summary')).toContainText('Visitor slots free');
    await g.page.getByLabel('Vehicle note for V-1').fill('KA01 1234');
    await g.page.getByRole('button', { name: 'Mark V-1 in use' }).dispatchEvent('click');
    await expect(bay.getByText('In use')).toBeVisible();
    await expect(bay.getByText('KA01 1234')).toBeVisible();

    const r = await as(browser, 'resident');
    await r.page.getByRole('link', { name: 'Parking' }).dispatchEvent('click');
    await expect(r.page.getByText('R-1').first()).toBeVisible();
    await expect(r.page.getByLabel('Parking summary')).toContainText('0/1');
    await g.page.getByRole('button', { name: 'Mark V-1 free' }).dispatchEvent('click');
    await expect(bay.getByText('Free')).toBeVisible();

    // a resident's pass goes onto the bay and shows the visitor's name
    const visitor = `Bay Guest ${Date.now()}`;
    await r.page.getByRole('link', { name: 'Home' }).dispatchEvent('click');
    await r.page.getByRole('link', { name: 'Visitor passes' }).dispatchEvent('click');
    await r.page.getByLabel('Visitor name').fill(visitor);
    await r.page.getByRole('button', { name: 'Create pass' }).dispatchEvent('click');
    await expect(r.page.getByRole('listitem', { name: `Pass for ${visitor}` })).toBeVisible();
    await g.page.getByLabel('Visitor pass for V-1').selectOption({ label: `${visitor} · Flat A-1` });
    await g.page.getByRole('button', { name: 'Mark V-1 in use' }).dispatchEvent('click');
    await expect(bay.locator('span.small', { hasText: visitor })).toBeVisible();
    await expect(g.page.getByLabel('Visitor pass for V-1')).toHaveCount(0); // in use: nothing to assign
    await g.page.getByRole('button', { name: 'Mark V-1 free' }).dispatchEvent('click');
    await expect(bay.getByText('Free')).toBeVisible();
    await expect(bay.locator('span.small', { hasText: visitor })).toHaveCount(0); // the name is gone (it is still an option in the pass list)
    await r.ctx.close(); await g.ctx.close();
  });

  test('admin adds a parking slot', async ({ browser }, info) => {
    const label = `Z-${info.project.name.slice(0, 3)}-${Date.now() % 10000}`;
    const a = await as(browser, 'admin1');
    await a.page.getByRole('link', { name: 'Parking' }).click();
    const form = a.page.getByRole('form', { name: 'Add parking slot' });
    await form.getByLabel('Slot label').fill(label);
    await form.getByLabel('Flat').fill('B-7');
    await form.getByRole('button', { name: 'Add slot' }).click();
    await expect(a.page.getByRole('group', { name: `Resident slot ${label}` })).toBeVisible();
    await a.ctx.close();
  });

  test('a resident lists their household and neighbours see names only', async ({ browser }, info) => {
    const name = `Meera ${info.project.name}`;
    const r = await as(browser, 'resident');
    await r.page.getByRole('link', { name: 'Society directory' }).click();
    const form = r.page.getByRole('form', { name: 'Add household member' });
    await form.getByRole('button', { name: 'Add member' }).click();
    await expect(form.getByRole('alert')).toContainText('Enter a name');
    await form.getByLabel('Member name').fill(name);
    await form.getByLabel('Relation').selectOption('Spouse');
    await form.getByRole('button', { name: 'Add member' }).click();
    await expect(r.page.getByRole('list', { name: 'Household of Ravi Resident' }).getByText(`${name} (Spouse)`)).toBeVisible();

    const n = await as(browser, 'accountant');
    await n.page.getByRole('link', { name: 'Society directory' }).click();
    await expect(n.page.getByRole('list', { name: 'Household of Ravi Resident' }).getByText(`${name} (Spouse)`)).toBeVisible();
    await expect(n.page.getByRole('form', { name: 'Add household member' })).toHaveCount(0);
    await n.ctx.close();

    await r.page.getByRole('button', { name: `Remove ${name}` }).click();
    await expect(r.page.getByText(`${name} (Spouse)`)).toHaveCount(0);
    await r.ctx.close();
  });
});
