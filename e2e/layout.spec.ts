import { expect, test } from '@playwright/test';
import { signInOk } from './helpers';

// Found by the desktop audit: the Voice button sat on top of the Aa button. These three corner controls must never touch.
test('the Aa, language and Voice buttons never overlap, on Home, SOS and More, for residents and staff', async ({ browser }) => {
  for (const who of ['resident', 'admin1', 'guard']) {
    const ctx = await browser.newContext(); const page = await ctx.newPage();
    await signInOk(page, who);
    for (const path of ['/home', '/sos', '/more']) {
      await page.goto(path);
      const boxes = [];
      for (const name of [/Appearance/, /Language/, /Voice/]) {
        const b = page.getByRole('button', { name }).first();
        if (await b.count()) boxes.push({ name: String(name), box: (await b.boundingBox())! });
      }
      for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i].box, b = boxes[j].box;
        const overlap = Math.min(a.x + a.width, b.x + b.width) > Math.max(a.x, b.x) && Math.min(a.y + a.height, b.y + b.height) > Math.max(a.y, b.y);
        expect(overlap, `${who} ${path}: ${boxes[i].name} overlaps ${boxes[j].name}`).toBe(false);
      }
    }
    await ctx.close();
  }
});
