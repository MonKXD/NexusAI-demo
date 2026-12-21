import { expect, test, type Browser, type Page } from '@playwright/test';
import { signInOk } from './helpers';

async function as(browser: Browser, key: string): Promise<Page> {
  const p = await (await browser.newContext()).newPage();
  await signInOk(p, key);
  return p;
}
const day = (offset: number) => { const d = new Date(Date.now() + offset * 86_400_000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
async function post(p: Page, o: { title: string; body: string; show?: string; start: number; end: number; urgent?: boolean; pinned?: boolean; alert?: boolean }) {
  await p.getByLabel('Title', { exact: true }).fill(o.title);
  await p.getByLabel('Notice', { exact: true }).fill(o.body);
  if (o.show) await p.getByLabel('Show to').selectOption({ label: o.show });
  await p.getByLabel('First day').fill(day(o.start));
  await p.getByLabel('Last day').fill(day(o.end));
  if (o.urgent) await p.getByLabel('Mark as urgent (red label)').check();
  if (o.pinned) await p.getByLabel('Pin to the top').check();
  if (o.alert === false) await p.getByLabel('Send a phone alert now').uncheck();
  await p.getByRole('button', { name: 'Post notice' }).click();
}

test.describe('Notice board (Phase 24)', () => {
  test('a facility manager posts; the right people see it, on its days only; an alert goes out; End now hides it', async ({ browser }, info) => {
    const tag = `${info.project.name} ${Date.now() % 100000}`;
    const fac = await as(browser, 'facility');
    await fac.goto('/notices');
    await expect(fac.getByRole('heading', { name: 'Notice board', level: 1 })).toBeVisible();
    await post(fac, { title: `Water cut ${tag}`, body: 'Tank cleaning 9 to 11 am', start: 0, end: 2, urgent: true, pinned: true });
    await post(fac, { title: `Guards only ${tag}`, body: 'Shift change', show: 'Guards', start: 0, end: 2, alert: false });
    await post(fac, { title: `Old ${tag}`, body: 'Finished', start: -5, end: -3, alert: false });
    await post(fac, { title: `Later ${tag}`, body: 'Not yet', start: 3, end: 5, alert: false });
    await expect(fac.getByRole('heading', { name: 'Ended' })).toBeVisible();
    await expect(fac.getByRole('heading', { name: 'Coming up' })).toBeVisible();

    for (const key of ['resident', 'visitor']) {
      const p = await as(browser, key);
      await expect(p.getByRole('heading', { name: 'Notice board', level: 2 })).toBeVisible();
      await expect(p.getByText(`Water cut ${tag}`, { exact: true })).toBeVisible();
      await expect(p.getByText('Urgent', { exact: true }).first()).toBeVisible();
      await p.goto('/notices');
      await expect(p.getByText(`Water cut ${tag}`, { exact: true })).toBeVisible();
      for (const hidden of [`Guards only ${tag}`, `Old ${tag}`, `Later ${tag}`]) await expect(p.getByText(hidden)).toHaveCount(0);
      await expect(p.getByRole('heading', { name: 'Post a notice' })).toHaveCount(0);
    }
    await expect(fac.getByText(`Guards only ${tag}`, { exact: true })).toBeVisible(); // the manager sees role-only notices too
    const g = await as(browser, 'guard');
    await g.goto('/notices');
    await expect(g.getByText(`Guards only ${tag}`)).toBeVisible();

    const r = await as(browser, 'resident');
    await r.goto('/alerts');
    await expect(r.getByText(`URGENT: Water cut ${tag}`)).toBeVisible();

    await fac.getByRole('button', { name: `End now Water cut ${tag}` }).click();
    await expect(fac.getByText(`Water cut ${tag}`, { exact: true }).first()).toBeVisible();
    await r.goto('/notices');
    await expect(r.getByText(`Water cut ${tag}`, { exact: true })).toHaveCount(0);
  });

  test('a bad form is refused; only the admin sees Delete', async ({ browser }, info) => {
    const tag = `${info.project.name} ${Date.now() % 100000}`;
    const fac = await as(browser, 'facility');
    await fac.goto('/notices');
    await fac.getByRole('button', { name: 'Post notice' }).click();
    await expect(fac.getByRole('alert')).toContainText('Enter a title.');
    await post(fac, { title: `Del ${tag}`, body: 'x', start: 0, end: 1, alert: false });
    await expect(fac.getByText(`Del ${tag}`)).toBeVisible();
    await expect(fac.getByRole('button', { name: `Delete Del ${tag}` })).toHaveCount(0);
    const a = await as(browser, 'admin1');
    await a.goto('/notices');
    a.once('dialog', (d) => void d.accept());
    await a.getByRole('button', { name: `Delete Del ${tag}` }).click();
    await expect(a.getByText(`Del ${tag}`)).toHaveCount(0);
  });
});
