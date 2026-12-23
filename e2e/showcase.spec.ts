import { expect, test, type Browser, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { signInOk } from './helpers';

async function as(browser: Browser, key: string): Promise<Page> {
  const p = await (await browser.newContext()).newPage();
  await signInOk(p, key);
  return p;
}
/** A small PNG picture (a colour with a stripe), made in the page so the test needs no files. */
async function png(p: Page, colour: string): Promise<{ name: string; mimeType: string; buffer: Buffer }> {
  const b64 = await p.evaluate((c) => {
    const k = document.createElement('canvas'); k.width = 320; k.height = 180;
    const x = k.getContext('2d')!; x.fillStyle = c; x.fillRect(0, 0, 320, 180); x.fillStyle = '#ffffff'; x.fillRect(20, 20, 80, 140);
    return k.toDataURL('image/png').split(',')[1];
  }, colour);
  return { name: `pic-${colour.slice(1)}.png`, mimeType: 'image/png', buffer: Buffer.from(b64, 'base64') };
}

test.describe('Showcase (Phase 41)', () => {
  test('the admin adds a before and after with a video link; a resident sees it and slides, but cannot add or remove', async ({ browser }, info) => {
    test.setTimeout(100_000);
    const title = `Lobby ${info.project.name} ${Date.now()}`;
    const admin = await as(browser, 'admin1');
    await admin.goto('/showcase');
    await expect(admin.getByRole('heading', { name: 'Showcase', level: 1 })).toBeVisible();
    const form = admin.getByRole('region', { name: 'Add to the Showcase' });
    await form.getByRole('button', { name: 'Add to the Showcase' }).click();
    await expect(form.getByRole('alert')).toHaveText('Give it a title.');
    await form.getByLabel('Title').fill(title);
    await form.getByRole('button', { name: 'Add to the Showcase' }).click();
    await expect(form.getByRole('alert')).toHaveText('Pick the "From this" picture.');
    await form.getByLabel('From this: Pick a picture').setInputFiles(await png(admin, '#8a6d3b'));
    await expect(form.getByLabel('From this: Change the picture')).toBeAttached();
    await form.getByRole('button', { name: 'Add to the Showcase' }).click();
    await expect(form.getByRole('alert')).toHaveText('Pick the "To this" picture.');
    await form.getByLabel('To this: Pick a picture').setInputFiles(await png(admin, '#2f7d6d'));
    await expect(form.getByLabel('To this: Change the picture')).toBeAttached();
    await form.getByLabel('Caption (optional)').fill('New lobby floor');
    await form.getByLabel('Video link (optional, https://)').fill('http://example.com/tour');
    await form.getByRole('button', { name: 'Add to the Showcase' }).click();
    await expect(form.getByRole('alert')).toHaveText('The video link must start with https:// and be a plain web address.');
    await form.getByLabel('Video link (optional, https://)').fill('https://example.com/tour');
    await form.getByRole('button', { name: 'Add to the Showcase' }).click();
    await expect(form.getByRole('status')).toHaveText('Added to the Showcase.');
    await expect(form.getByLabel('Title')).toHaveValue('');

    const entry = admin.getByRole('listitem').filter({ has: admin.getByRole('heading', { name: title }) });
    await expect(entry).toBeVisible();
    await expect(entry.getByText('New lobby floor')).toBeVisible();
    const link = entry.getByRole('link', { name: 'Watch the video' });
    await expect(link).toHaveAttribute('href', 'https://example.com/tour');
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', /noopener/);
    await expect(entry.getByText('(opens example.com in a new tab)')).toBeVisible();

    // a resident sees it and can slide, but has no add form and no remove button
    const res = await as(browser, 'resident');
    await res.goto('/showcase');
    const mine = res.getByRole('listitem').filter({ has: res.getByRole('heading', { name: title }) });
    await expect(mine).toBeVisible();
    await expect(res.getByRole('region', { name: 'Add to the Showcase' })).toBeHidden();
    await expect(mine.getByRole('button', { name: /Remove/ })).toBeHidden();
    const slider = mine.getByRole('slider', { name: 'Slide to compare: From this on the left, To this on the right' });
    await expect(slider).toHaveValue('50');
    await slider.fill('80');
    await expect(mine.locator('.compare')).toHaveCSS('--pos', '80%');
    await slider.press('ArrowLeft');
    await expect(slider).toHaveValue('79');
    await expect(mine.getByRole('img', { name: `${title}: From this` })).toBeVisible();
    await expect(mine.getByRole('img', { name: `${title}: To this` })).toBeVisible();
    const axe = await new AxeBuilder({ page: res }).include('.showcase-list').disableRules(['color-contrast']).analyze();
    expect(axe.violations.map((v) => v.id)).toEqual([]);

    // the admin removes it
    await entry.getByRole('button', { name: `Remove ${title}` }).click();
    await expect(entry).toBeHidden();
    await res.reload();
    await expect(res.getByRole('heading', { name: title })).toBeHidden();
  });

  test('a guard and a visitor: the guard may view, the visitor has no Showcase', async ({ browser }) => {
    test.setTimeout(100_000);
    const g = await as(browser, 'guard');
    await g.goto('/showcase');
    await expect(g.getByRole('heading', { name: 'Showcase', level: 1 })).toBeVisible();
    await expect(g.getByRole('region', { name: 'Add to the Showcase' })).toBeHidden();
    const v = await as(browser, 'visitor');
    await v.goto('/showcase');
    await expect(v.getByRole('heading', { name: 'Showcase', level: 1 })).toBeHidden();
  });

  test('the Showcase is linked from Home and from photo mode, and shows Hindi labels', async ({ browser }) => {
    test.setTimeout(100_000);
    const p = await as(browser, 'admin1');
    await p.goto('/');
    await expect(p.getByRole('link', { name: 'Showcase' }).first()).toBeVisible();
    await p.goto('/twin');
    await expect(p.locator('.twin-canvas[data-ready="true"]')).toBeAttached({ timeout: 30_000 });
    await p.getByRole('button', { name: 'Photo mode' }).click();
    await p.getByRole('link', { name: 'Open the Showcase' }).click();
    await expect(p).toHaveURL(/\/showcase$/);
    await p.evaluate(() => localStorage.setItem('nexus.lang', 'hi'));
    await p.reload();
    await expect(p.getByRole('heading', { name: 'शोकेस', level: 1 })).toBeVisible();
    await expect(p.getByText('शोकेस में अभी कुछ नहीं है।').or(p.getByRole('listitem').first())).toBeVisible();
  });
});
