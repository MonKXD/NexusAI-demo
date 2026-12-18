import { expect, test, type Browser } from '@playwright/test';
import { boardLogin, boardTick } from './gate-board';
import { signInOk } from './helpers';
import { writeDoc } from './seed';

async function as(browser: Browser, key: string) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await signInOk(page, key);
  return { ctx, page };
}
const str = (v: string) => ({ stringValue: v });
const ts = (t: number) => ({ timestampValue: new Date(t).toISOString() });
const int = (n: number) => ({ integerValue: String(n) });

test.describe('gate control', () => {
  test('the admin adds a gate, a guard opens and closes it (DEMO), the log fills, and others cannot', async ({ browser }, info) => {
    const name = `Gate ${info.project.name} ${Date.now()}`;
    const a = await as(browser, 'admin1');
    await a.page.goto('/gate');
    await a.page.getByLabel('Gate name').fill(name);
    await a.page.getByRole('button', { name: 'Add gate' }).click();
    const card = a.page.getByRole('listitem', { name: `Gate ${name}` });
    await expect(card.locator('.chip', { hasText: 'DEMO gate' })).toBeVisible();
    await expect(card.getByRole('status', { name: `${name} status` })).toContainText('--');

    const g = await as(browser, 'guard');
    await g.page.getByRole('navigation').getByRole('link', { name: 'Gate', exact: true }).click();
    const gc = g.page.getByRole('listitem', { name: `Gate ${name}` });
    await expect(gc.getByRole('button', { name: 'Open gate' })).toBeEnabled();
    await expect(gc.getByText('Manage this gate')).toHaveCount(0);
    await gc.getByRole('button', { name: 'Open gate' }).click();
    await expect(gc.getByRole('status', { name: `${name} status` })).toHaveText('Open (DEMO)');
    await gc.getByRole('button', { name: 'Close gate' }).click();
    await expect(gc.getByRole('status', { name: `${name} status` })).toHaveText('Closed (DEMO)');
    const log = g.page.getByRole('list', { name: 'Gate log' });
    await expect(log.getByRole('listitem').filter({ hasText: `Close · ${name}` }).first()).toContainText('Gita Guard');
    await expect(log.getByRole('listitem').filter({ hasText: `Open · ${name}` }).first()).toContainText('DEMO');

    // The facility manager can watch but not operate; a resident has no Gate screen.
    const f = await as(browser, 'facility');
    await f.page.goto('/gate');
    await expect(f.page.getByRole('listitem', { name: `Gate ${name}` })).toBeVisible();
    await expect(f.page.getByRole('button', { name: 'Open gate' })).toHaveCount(0);
    const r = await as(browser, 'resident');
    await r.page.goto('/gate');
    await expect(r.page.getByRole('heading', { name: 'Gate', level: 1 })).toHaveCount(0);
    await a.ctx.close(); await g.ctx.close(); await f.ctx.close(); await r.ctx.close();
  });

  test('a real gate: the command waits for the board, and only the board\'s report changes the status', async ({ browser }, info) => {
    const name = `Real gate ${info.project.name} ${Date.now()}`;
    const board = await boardLogin();
    const a = await as(browser, 'admin1');
    await a.page.goto('/gate');
    await a.page.getByLabel('Gate name').fill(name);
    await a.page.getByRole('button', { name: 'Add gate' }).click();
    const card = a.page.getByRole('listitem', { name: `Gate ${name}` });
    await card.getByText('Manage this gate').click();
    await card.getByLabel(/^Gate board id/).fill(board.uid);
    await card.getByRole('button', { name: 'Link board' }).click();
    await expect(card.locator('.chip', { hasText: 'DEMO gate' })).toHaveCount(0);
    await expect(card.getByRole('status', { name: `${name} status` })).toHaveText('--');

    const g = await as(browser, 'guard');
    await g.page.goto('/gate');
    const gc = g.page.getByRole('listitem', { name: `Gate ${name}` });
    await gc.getByRole('button', { name: 'Open gate' }).click();
    await expect(gc.getByRole('status', { name: `${name} status` })).toContainText('Waiting for the gate board to open');
    await expect(gc.getByRole('button', { name: 'Close gate' })).toBeDisabled(); // one command at a time
    await expect(g.page.getByRole('list', { name: 'Gate log' }).getByRole('listitem').filter({ hasText: `Open · ${name}` }).first()).not.toContainText('DEMO');

    expect(await boardTick(board, name)).toEqual({ state: 'open' }); // the pretend board does its job under the real rules
    await expect(gc.getByRole('status', { name: `${name} status` })).toHaveText('Open (as last reported by the board)');
    await expect(gc.getByRole('button', { name: 'Close gate' })).toBeEnabled();
    expect(await boardTick(board, name)).toBeNull(); // nothing more to do
    await a.ctx.close(); await g.ctx.close();
  });

  test('the guard checks a visitor pass, lets the visitor in and opens the gate; a bad pass is refused', async ({ browser }, info) => {
    const k = info.project.name;
    const name = `Pass gate ${k} ${Date.now()}`;
    const now = Date.now();
    const mkPass = (id: string, visitor: string, from: number, until: number) => writeDoc(`societies/s1/passes/${id}`, {
      visitorName: str(visitor), visitorPhone: str(''), purpose: str('Delivery'), flat: str('A-1'), createdBy: str('seed'), createdByName: str('Seed'),
      validFrom: ts(from), validUntil: ts(until), maxEntries: int(2), entries: int(0), status: str('active'), createdAt: ts(now),
    });
    const good = `gatepass${k}${now}`.replace(/[^A-Za-z0-9]/g, '').slice(0, 30);
    const old = `gateold${k}${now}`.replace(/[^A-Za-z0-9]/g, '').slice(0, 30);
    await mkPass(good, `Vik ${k}`, now - 3600_000, now + 86_400_000);
    await mkPass(old, `Old ${k}`, now - 7200_000, now - 3600_000);

    const a = await as(browser, 'admin1');
    await a.page.goto('/gate');
    await a.page.getByLabel('Gate name').fill(name);
    await a.page.getByRole('button', { name: 'Add gate' }).click();
    await expect(a.page.getByRole('listitem', { name: `Gate ${name}` })).toBeVisible();

    const g = await as(browser, 'guard');
    await g.page.goto('/gate');
    await expect(g.page.getByRole('listitem', { name: `Gate ${name}` })).toBeVisible();
    await g.page.getByLabel('Or type the pass code').fill(`nexus-pass:s1:${old}`);
    await g.page.getByRole('button', { name: 'Check code' }).click();
    const verdict = g.page.getByRole('status', { name: 'Pass result' });
    await expect(verdict).toContainText('Do not allow');
    await expect(verdict.getByRole('button', { name: /Let in and open/ })).toHaveCount(0);
    await verdict.getByRole('button', { name: 'Clear' }).click();

    await g.page.getByLabel('Or type the pass code').fill(`nexus-pass:s1:${good}`);
    await g.page.getByRole('button', { name: 'Check code' }).click();
    await expect(verdict).toContainText('Valid pass');
    await expect(verdict).toContainText(`Vik ${k}`);
    const sel = verdict.getByLabel('Which gate');
    if (await sel.count()) await sel.selectOption({ label: name });
    await verdict.getByRole('button', { name: `Let in and open ${name}` }).click();
    await expect(g.page.getByRole('status').filter({ hasText: `Vik ${k} let in and ${name} opened.` })).toBeVisible();
    const row = g.page.getByRole('list', { name: 'Gate log' }).getByRole('listitem').filter({ hasText: `Open · ${name}` }).first();
    await expect(row).toContainText(`visitor Vik ${k}`);
    await expect(g.page.getByRole('listitem', { name: `Gate ${name}` }).getByRole('status', { name: `${name} status` })).toHaveText('Open (DEMO)');
    await a.ctx.close(); await g.ctx.close();
  });
});
