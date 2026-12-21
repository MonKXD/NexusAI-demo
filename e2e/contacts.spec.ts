import { expect, test, type Browser, type Page } from '@playwright/test';
import { signInOk } from './helpers';

async function as(browser: Browser, key: string): Promise<Page> {
  const p = await (await browser.newContext()).newPage();
  await signInOk(p, key);
  return p;
}

test.describe('Contacts directory (Phase 22)', () => {
  test('the facility manager adds, edits and removes; everyone including a visitor reads and can call', async ({ browser }, info) => {
    const name = `Dr. Rao ${info.project.name} ${Date.now() % 100000}`;
    const fac = await as(browser, 'facility');
    await fac.goto('/contacts');
    await expect(fac.getByRole('heading', { name: 'Contacts', level: 1 })).toBeVisible();
    await fac.getByLabel('Name', { exact: true }).fill(name);
    await fac.getByRole('combobox', { name: 'Category' }).last().selectOption({ label: 'Doctor' });
    await fac.getByLabel('Phone', { exact: true }).fill('98765 43210');
    await fac.getByLabel('Note (optional)').fill('Evenings only');
    await fac.getByRole('button', { name: 'Add contact' }).click();
    await expect(fac.getByText(name, { exact: true })).toBeVisible();

    for (const key of ['resident', 'visitor', 'guard']) {
      const p = await as(browser, key);
      await p.goto('/contacts');
      await expect(p.getByText(name, { exact: true })).toBeVisible();
      await expect(p.getByRole('link', { name: `Call ${name} 98765 43210` })).toHaveAttribute('href', 'tel:9876543210');
      await expect(p.getByRole('button', { name: `Edit ${name}` })).toHaveCount(0);
      await expect(p.getByRole('heading', { name: 'Add a contact' })).toHaveCount(0);
      await p.getByLabel('Search').fill('nothing-like-this');
      await expect(p.getByText('Nothing matches your search.')).toBeVisible();
    }

    await fac.getByRole('button', { name: `Edit ${name}` }).click();
    await fac.getByLabel('Note (optional)').fill('Mornings');
    await fac.getByRole('button', { name: 'Save changes' }).click();
    await expect(fac.getByText('Mornings')).toBeVisible();
    fac.once('dialog', (d) => void d.accept());
    await fac.getByRole('button', { name: `Remove ${name}` }).click();
    await expect(fac.getByText(name, { exact: true })).toHaveCount(0);
  });

  test('a bad number is refused with a message; the SOS screen links here', async ({ browser }) => {
    const admin = await as(browser, 'admin1');
    await admin.goto('/contacts');
    await admin.getByLabel('Name', { exact: true }).fill('Bad');
    await admin.getByLabel('Phone', { exact: true }).fill('abc');
    await admin.getByRole('button', { name: 'Add contact' }).click();
    await expect(admin.getByRole('alert')).toContainText('phone number');
    await admin.goto('/sos');
    await admin.getByRole('link', { name: 'More contacts: doctors, plumbers…' }).click();
    await expect(admin.getByRole('heading', { name: 'Contacts', level: 1 })).toBeVisible();
  });
});
