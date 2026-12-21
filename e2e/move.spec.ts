import { expect, test, type Browser, type Page } from '@playwright/test';
import { signInOk } from './helpers';

async function as(browser: Browser, key: string): Promise<Page> {
  const p = await (await browser.newContext()).newPage();
  await signInOk(p, key);
  return p;
}

test.describe('Move in / move out (Phase 26)', () => {
  test('admin starts a move-in; ticks, skips, undoes; ends only when every step is settled', async ({ browser }, info) => {
    const who = `Newcomer ${info.project.name} ${Date.now() % 100000}`;
    const a = await as(browser, 'admin1');
    await a.goto('/moves');
    await expect(a.getByRole('heading', { name: 'Move in / move out', level: 1 })).toBeVisible();
    await a.getByLabel('Name').fill(who);
    await a.getByLabel('Flat').fill('C-3');
    await a.getByRole('button', { name: 'Start checklist' }).click();
    const card = a.getByRole('listitem').filter({ hasText: who });
    await expect(card).toContainText('Move in');
    await expect(card).toContainText('0 of 4 steps done');
    await expect(card.getByRole('button', { name: `End checklist: ${who}` })).toBeDisabled();

    await card.getByRole('button', { name: 'Tick: Documents checked (ID, agreement)' }).click();
    await expect(card).toContainText('1 of 4 steps done');
    await card.getByRole('button', { name: 'Undo: Documents checked (ID, agreement)' }).click();
    await expect(card).toContainText('0 of 4 steps done');
    await card.getByRole('button', { name: 'Tick: Documents checked (ID, agreement)' }).click();
    await card.getByRole('button', { name: 'Tick: Gate pass / helpers registered' }).click();
    await card.getByRole('button', { name: 'Skip: Parking slot given' }).click();
    // Someone not in the app can never be "approved", so that step needs a hand tick too.
    await card.getByRole('button', { name: 'Tick: Approved in the app' }).click();
    await expect(card.getByRole('button', { name: `End checklist: ${who}` })).toBeEnabled();
    await card.getByRole('button', { name: `End checklist: ${who}` }).click();
    await expect(a.getByRole('heading', { name: 'Finished' })).toBeVisible();
    await expect(a.getByRole('listitem').filter({ hasText: who })).toContainText('Finished');
    await a.reload();
    await expect(a.getByRole('listitem').filter({ hasText: who })).toContainText('Finished');

    a.once('dialog', (d) => void d.accept());
    await a.getByRole('listitem').filter({ hasText: who }).getByRole('button', { name: `Delete: ${who}` }).click();
    await expect(a.getByText(who)).toHaveCount(0);
  });

  test('a resident sees their own checklist read-only; others and the guard do not', async ({ browser }, info) => {
    const a = await as(browser, 'admin1');
    await a.goto('/moves');
    await a.getByLabel('Person in the app').selectOption({ label: 'Ravi Resident · A-1' });
    await a.getByRole('button', { name: 'Start checklist' }).click();
    const r = await as(browser, 'resident');
    await r.goto('/moves');
    await expect(r.getByRole('heading', { name: 'Your checklist' })).toBeVisible();
    await expect(r.getByText('of 4 steps done').first()).toBeVisible();
    await expect(r.getByRole('button', { name: /^(Tick|Skip|Delete|End checklist)/ })).toHaveCount(0);
    await expect(r.getByRole('heading', { name: 'Start a checklist' })).toHaveCount(0);
    await r.goto('/');
    await expect(r.getByRole('heading', { name: 'Move in / move out' })).toBeVisible();
    const g = await as(browser, 'guard');
    await g.goto('/moves');
    await expect(g.getByRole('heading', { name: 'Move in / move out', level: 1 })).toHaveCount(0);
    void info;
  });

  test('move-out: dues step stays open until the flat has no unpaid bills', async ({ browser }, info) => {
    const who = `Leaver ${info.project.name} ${Date.now() % 100000}`;
    const a = await as(browser, 'admin1');
    await a.goto('/moves');
    await a.getByLabel('Type').selectOption('out');
    await a.getByLabel('Name').fill(who);
    await a.getByLabel('Flat').fill('Z-99');
    await a.getByRole('button', { name: 'Start checklist' }).click();
    const card = a.getByRole('listitem').filter({ hasText: who });
    await expect(card).toContainText('Move out');
    await expect(card).toContainText('All dues cleared');
    // Flat Z-99 has no bills, so the dues step ticks itself.
    await expect(card).toContainText('1 of 4 steps done');
    await card.getByRole('button', { name: 'Tick: Parking slot and gate pass returned' }).click();
    await card.getByRole('button', { name: 'Tick: Flat inspected, keys returned' }).click();
    await expect(card.getByRole('button', { name: `End checklist: ${who}` })).toBeEnabled();
    a.once('dialog', (d) => void d.accept());
    await card.getByRole('button', { name: `Delete: ${who}` }).click();
    await expect(a.getByText(who)).toHaveCount(0);
  });
});
