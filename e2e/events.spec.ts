import { expect, test, type Browser, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { signInOk } from './helpers';

async function as(browser: Browser, key: string): Promise<Page> {
  const p = await (await browser.newContext()).newPage();
  await signInOk(p, key);
  return p;
}
const day = (o: number) => { const d = new Date(Date.now() + o * 86_400_000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
async function add(p: Page, o: { title: string; offset: number; limit?: number; alert?: boolean }) {
  await p.getByLabel('Title', { exact: true }).fill(o.title);
  await p.getByLabel('Date').fill(day(o.offset));
  await p.getByLabel('Starts').fill('18:00');
  await p.getByLabel('Ends').fill('20:00');
  await p.getByLabel('Place (optional)').fill('Clubhouse');
  if (o.limit) await p.getByLabel('Places (0 = no limit)').fill(String(o.limit));
  if (o.alert === false) await p.getByLabel('Send a phone alert now').uncheck();
  await p.getByRole('button', { name: 'Add event' }).click();
}

test.describe('Events calendar (Phase 25)', () => {
  test('manager adds an event; a resident replies going; count, names, limit, calendar file and alert all work', async ({ browser }, info) => {
    const tag = `${info.project.name} ${Date.now() % 100000}`;
    const fac = await as(browser, 'facility');
    await fac.goto('/events');
    await expect(fac.getByRole('heading', { name: 'Events', level: 1 })).toBeVisible();
    await add(fac, { title: `Diwali ${tag}`, offset: 3 });
    await add(fac, { title: `Yoga ${tag}`, offset: 4, limit: 1, alert: false });
    const card = (p: Page, t: string) => p.locator('.board-item', { hasText: t });

    const res = await as(browser, 'resident');
    await res.goto('/alerts');
    await expect(res.getByText(`New event: Diwali ${tag}`)).toBeVisible();
    await res.goto('/events');
    await expect(card(res, `Diwali ${tag}`)).toContainText('0 going');
    await card(res, `Diwali ${tag}`).getByRole('button', { name: `Going: Diwali ${tag}` }).click();
    await expect(card(res, `Diwali ${tag}`)).toContainText('1 going');
    await expect(card(res, `Diwali ${tag}`)).toContainText('You are going');
    await res.reload();
    await expect(card(res, `Diwali ${tag}`)).toContainText('You are going');
    await expect(res.getByRole('heading', { name: 'Add an event' })).toHaveCount(0);

    const dl = res.waitForEvent('download');
    await card(res, `Diwali ${tag}`).getByRole('button', { name: `Add to calendar: Diwali ${tag}` }).click();
    const ics = readFileSync((await (await dl).path())!, 'utf8');
    expect(ics).toContain('BEGIN:VEVENT');
    expect(ics).toContain(`SUMMARY:Diwali ${tag}`);
    expect(ics).toContain('DTSTART:' + day(3).replace(/-/g, '') + 'T180000');

    await card(res, `Yoga ${tag}`).getByRole('button', { name: `Going: Yoga ${tag}` }).click();
    await expect(card(res, `Yoga ${tag}`)).toContainText('Full');
    const guard = await as(browser, 'guard');
    await guard.goto('/events');
    await expect(card(guard, `Yoga ${tag}`).getByRole('button', { name: `Going: Yoga ${tag}` })).toBeDisabled();

    await card(fac, `Diwali ${tag}`).getByRole('button', { name: `Who is coming: Diwali ${tag}` }).click();
    await expect(card(fac, `Diwali ${tag}`)).toContainText('Ravi Resident');

    await card(res, `Diwali ${tag}`).getByRole('button', { name: `Not going: Diwali ${tag}` }).click();
    await expect(card(res, `Diwali ${tag}`)).toContainText('0 going');
  });

  test('visitors see events but cannot reply; the month view shows the day; only the admin deletes', async ({ browser }, info) => {
    const tag = `${info.project.name} ${Date.now() % 100000}`;
    const fac = await as(browser, 'facility');
    await fac.goto('/events');
    await add(fac, { title: `Meet ${tag}`, offset: 1, alert: false });
    await expect(fac.getByText(`Meet ${tag}`)).toBeVisible();
    await expect(fac.getByRole('button', { name: `Delete Meet ${tag}` })).toHaveCount(0);
    const v = await as(browser, 'visitor');
    await v.goto('/events');
    await expect(v.getByText(`Meet ${tag}`)).toBeVisible();
    await expect(v.getByRole('button', { name: `Going: Meet ${tag}` })).toHaveCount(0);
    await v.getByRole('button', { name: 'Month' }).click();
    const cell = v.getByRole('button', { name: new RegExp(`^${day(1)}, \\d+ events?$`) });
    await expect(cell).toBeVisible();
    await cell.click();
    await expect(v.getByText(`Meet ${tag}`)).toBeVisible();
    const a = await as(browser, 'admin1');
    await a.goto('/events');
    a.once('dialog', (d) => void d.accept());
    await a.getByRole('button', { name: `Delete Meet ${tag}` }).click();
    await expect(a.getByText(`Meet ${tag}`)).toHaveCount(0);
  });

  test('a bad form is refused', async ({ browser }) => {
    const fac = await as(browser, 'facility');
    await fac.goto('/events');
    await fac.getByRole('button', { name: 'Add event' }).click();
    await expect(fac.getByRole('alert')).toContainText('Enter a title.');
  });
});
