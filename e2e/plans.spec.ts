import { expect, test, type Browser, type Locator, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { signInOk } from './helpers';
import { deleteDocAt, writeDoc } from './seed';

const str = (v: string) => ({ stringValue: v });
const int = (v: number) => ({ integerValue: String(v) });
async function as(browser: Browser, key: string): Promise<Page> {
  const p = await (await browser.newContext()).newPage();
  await signInOk(p, key);
  return p;
}
/** A society block of our own, so these tests never change what other tests see in Tower A. Removed afterwards. */
async function ownBlock(k: string) {
  const block = `Zplan ${k} ${Date.now()}`, tag = block.replace(/\W/g, '').toLowerCase();
  const flats = [`${tag}-1`, `${tag}-2`, `${tag}-3`];
  await writeDoc(`societies/s1/blocks/${tag}`, { name: str(block) });
  await writeDoc(`societies/s1/flats/${tag}-1`, { block: str(block), floor: int(1), number: str('ZP-101') });
  await writeDoc(`societies/s1/flats/${tag}-2`, { block: str(block), floor: int(1), number: str('ZP-102') });
  await writeDoc(`societies/s1/flats/${tag}-3`, { block: str(block), floor: int(2), number: str('ZP-201') });
  return { block, cleanup: async (planIds: string[] = []) => { for (const id of planIds) { await deleteDocAt(`societies/s1/floorPlans/${id}`); } for (const f of flats) await deleteDocAt(`societies/s1/flats/${f}`); await deleteDocAt(`societies/s1/blocks/${tag}`); } };
}
/** All plans of the society in the emulator, so a test can remove the ones it made. */
async function plansOf(p: Page, block: string): Promise<string[]> {
  return p.evaluate(async (b) => {
    const r = await fetch('http://127.0.0.1:8081/v1/projects/demo-nexus/databases/(default)/documents/societies/s1/floorPlans', { headers: { authorization: 'Bearer owner' } });
    const j = (await r.json()) as { documents?: { name: string; fields: { block: { stringValue: string } } }[] };
    return (j.documents ?? []).filter((d) => d.fields.block.stringValue === b).map((d) => d.name.split('/').pop()!);
  }, block);
}
async function png(p: Page, w = 400, h = 300): Promise<{ name: string; mimeType: string; buffer: Buffer }> {
  const b64 = await p.evaluate(([w, h]) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d')!; x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.strokeStyle = '#000'; x.strokeRect(10, 10, w - 20, h - 20); x.strokeRect(10, 10, (w - 20) / 2, h - 20); return c.toDataURL('image/png').split(',')[1]; }, [w, h]);
  return { name: 'plan.png', mimeType: 'image/png', buffer: Buffer.from(b64, 'base64') };
}
/** A tiny two-page PDF (a box on each page), built by hand with correct offsets. */
function pdf(): { name: string; mimeType: string; buffer: Buffer } {
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R 5 0 R] /Count 2 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 300] /Contents 4 0 R >>', null, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 300] /Contents 6 0 R >>', null];
  const stream = (s: string) => `<< /Length ${s.length} >>\nstream\n${s}\nendstream`;
  objs[3] = stream('0 0 0 RG 4 w 20 20 360 260 re S 200 20 m 200 280 l S');
  objs[5] = stream('0 0 0 RG 4 w 40 40 320 220 re S');
  let out = '%PDF-1.4\n'; const off: number[] = [];
  objs.forEach((o, i) => { off.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const x = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + off.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('') + `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`;
  return { name: 'plan.pdf', mimeType: 'application/pdf', buffer: Buffer.from(out, 'latin1') };
}
const field = (scope: Locator, label: string) => scope.getByLabel(label, { exact: true });
const setNum = async (scope: Locator, label: string, v: string) => { const f = field(scope, label); await f.fill(v); await f.press('Enter'); };

const ANSWER = {
  widthMetres: 20,
  flats: [
    { label: 'A', rooms: [{ name: 'Hall', kind: 'living', x: 0.05, y: 0.05, w: 0.3, h: 0.5 }, { name: 'Kitchen', kind: 'kitchen', x: 0.35, y: 0.05, w: 0.2, h: 0.5 }, { name: 'Toilet', kind: 'bathroom', x: 0.05, y: 0.55, w: 0.15, h: 0.3 }, { name: 'Master Bedroom', kind: 'bedroom', x: 0.2, y: 0.55, w: 0.35, h: 0.3 }], entry: { x1: 0.05, y1: 0.2, x2: 0.05, y2: 0.3 }, doors: [{ x1: 0.35, y1: 0.15, x2: 0.35, y2: 0.25 }], windows: [{ x1: 0.1, y1: 0.05, x2: 0.25, y2: 0.05 }] },
    { label: 'B', rooms: [{ name: 'Hall', kind: 'living', x: 0.6, y: 0.05, w: 0.35, h: 0.5 }, { name: 'Bedroom', kind: 'bedroom', x: 0.6, y: 0.55, w: 0.35, h: 0.3 }], entry: null, doors: [], windows: [] },
  ],
};

// @alone: these tests add a tower, which moves every tower in the 3D view, so `npm run e2e` runs them after all the others.
test.describe('Floor plans (Phase 40)', { tag: '@alone' }, () => {
  test('the admin draws a plan by hand, checks it, saves it; the 3D view and the walk-through use it', async ({ browser }, info) => {
    test.setTimeout(170_000);
    const k = info.project.name, own = await ownBlock(k);
    const p = await as(browser, 'admin1');
    try {
      await p.goto('/floor-plans');
      await expect(p.getByRole('heading', { name: 'Floor plans', level: 1 })).toBeVisible();
      await expect(p.getByText('No floor plans yet.', { exact: false })).toBeVisible();
      await p.getByRole('button', { name: 'Add a floor plan' }).click();
      const form = p.getByRole('region', { name: 'Add a floor plan' });
      // checks on the first step
      await form.getByRole('button', { name: 'Draw the rooms by hand' }).click();
      await expect(form.getByRole('alert')).toHaveText('Pick a block.');
      await form.getByLabel('Block').selectOption(own.block);
      await form.getByLabel('First floor it covers').fill('1');
      await form.getByLabel('Last floor it covers').fill('3');
      await expect(form.getByRole('button', { name: 'Read the plan with AI' })).toBeDisabled(); // no picture yet
      await form.getByRole('button', { name: 'Draw the rooms by hand' }).click();

      const review = p.getByRole('region', { name: 'Review the floor plan' });
      await expect(review.getByText('Draw the rooms yourself.', { exact: false })).toBeVisible();
      // one flat with one room to start; make a flat plan: Hall, Kitchen, Bathroom
      const flat = review.getByRole('region', { name: 'Flat 1' });
      await flat.getByRole('button', { name: 'Living room' }).click();
      const room = review.getByRole('region', { name: 'Room Living room' });
      await field(room, 'Room name').fill('Hall'); await field(room, 'Room name').press('Enter');
      await setNum(review.getByRole('region', { name: 'Room Hall' }), 'Width (m)', '6');
      await expect(review.getByRole('region', { name: 'Room Hall' })).toBeVisible();
      for (const [name, kind, x] of [['Kitchen', 'Kitchen', '9'], ['Bath', 'Bathroom', '1']] as const) {
        await flat.getByRole('button', { name: 'Add a room' }).click();
        await flat.getByRole('button', { name: 'Room', exact: true }).click();
        const r = review.getByRole('region', { name: 'Room Room' });
        await field(r, 'Room name').fill(name); await field(r, 'Room name').press('Enter');
        const r2 = review.getByRole('region', { name: `Room ${name}` });
        await r2.getByLabel('Kind of room').selectOption({ label: kind });
        await setNum(r2, 'Left edge (m)', x); await setNum(r2, 'Top edge (m)', name === 'Bath' ? '5.5' : '1');
      }
      // an overlap is a warning, not a stop
      await expect(review.getByLabel('Things to check')).not.toContainText('no kitchen');
      // a front door and a window by the side buttons
      await flat.getByRole('button', { name: 'Hall' }).click();
      await review.getByRole('region', { name: 'Room Hall' }).getByLabel('Side of the room').selectOption({ label: 'Left' });
      await review.getByRole('region', { name: 'Room Hall' }).getByRole('button', { name: 'Front door here' }).click();
      await review.getByRole('region', { name: 'Room Hall' }).getByRole('button', { name: 'Add a window here' }).click();
      await expect(review.getByText('Front doors (1)')).toBeVisible();
      await expect(review.getByText('Windows (1)')).toBeVisible();
      // sensor badges can be hidden and shown
      const badge = review.getByRole('img', { name: 'Fire sensor (1)' });
      await expect(badge).toBeVisible();
      await review.getByRole('button', { name: 'Hide sensors' }).click();
      await expect(badge).toHaveCount(0);
      await review.getByRole('button', { name: 'Show sensors' }).click();
      await expect(badge).toBeVisible();
      // which flat is which: in order at first, then the admin's choice
      const match = review.getByRole('region', { name: 'Which flat is which' });
      await expect(match.getByLabel('ZP-101 is plan flat')).toHaveValue('f1');
      await expect(match.getByLabel('ZP-102 is plan flat')).toHaveValue('');
      await match.getByLabel('ZP-102 is plan flat').selectOption({ label: '1' });
      await expect(match.getByLabel('ZP-101 is plan flat')).toHaveValue(''); // they swap: one plan flat is never two real flats
      await match.getByRole('button', { name: 'Match in order again' }).click();
      await expect(match.getByLabel('ZP-101 is plan flat')).toHaveValue('f1');
      await match.getByLabel('ZP-102 is plan flat').selectOption({ label: '1' });
      await review.getByRole('button', { name: 'Save floor plan' }).click();
      await expect(p.getByRole('status').filter({ hasText: 'Floor plan saved' })).toBeVisible();
      const list = p.getByRole('listitem').filter({ hasText: own.block });
      await expect(list).toContainText('Floors 1 to 3');
      await expect(list).toContainText('Version 1');

      // the 3D view: three floors tall even though only two have flats, and ZP-102, the flat the admin picked, takes the plan's shape
      await p.goto('/twin');
      await expect(p.locator('.twin-canvas[data-ready="true"]')).toBeAttached({ timeout: 30_000 });
      const slabs = () => p.evaluate((b) => { const t = (window as unknown as { __twin: { flats: { number: string; block: string; w: number; floor: number; y: number }[] } }).__twin; return t.flats.filter((f) => f.block === b).map((f) => ({ n: f.number, w: f.w, y: f.y })); }, own.block);
      // the plan arrives a moment after the flats: wait until the first flat has taken its width
      await expect.poll(async () => { const l = await slabs(); return l.length === 3 && l.find((x) => x.n === 'ZP-102')!.w !== l.find((x) => x.n === 'ZP-101')!.w; }, { timeout: 20_000 }).toBe(true);
      const slab = await slabs();
      const w = (n: string) => slab.find((s) => s.n === n)!.w;
      expect(w('ZP-102'), JSON.stringify(slab)).not.toBeCloseTo(w('ZP-101'), 1); // the plan's own width vs a standard slab
      expect(slab.find((s) => s.n === 'ZP-201')!.y).toBeGreaterThan(slab.find((s) => s.n === 'ZP-102')!.y);
      expect(await p.evaluate((b) => (window as unknown as { __twin: { layoutOf(b: string): { fronts: number; empty: number } } }).__twin.layoutOf(b), own.block)).toEqual({ fronts: 3, empty: 1 }); // the third floor has windows but no flat to open
      await p.getByText('Pick from a list (keyboard)').click();
      await p.getByRole('combobox', { name: 'Choose a flat' }).selectOption({ label: 'ZP-102 (floor 1)' });
      const card = p.getByRole('region', { name: /Card for/ });
      await expect(card.getByText('This flat uses the floor plan saved by the admin.')).toBeVisible();
      await expect(card.getByLabel('Typical layout for this flat')).toHaveCount(0);
      await card.getByRole('button', { name: 'Enter flat' }).click();
      const inside = p.getByRole('region', { name: 'Inside ZP-102' });
      await expect(inside.getByText('From the floor plan saved by the admin.', { exact: false })).toBeVisible();
      await expect(inside.getByText('Furniture, colours and finishes are only an illustration.', { exact: false })).toBeVisible();
      await expect(inside.getByRole('button', { name: 'Hall' })).toBeVisible();
      await expect(inside.getByRole('button', { name: 'Kitchen' })).toBeVisible();
      await inside.getByRole('button', { name: 'Kitchen' }).click();
      await expect(inside.getByText('You are in: Kitchen')).toBeVisible();
      await inside.getByRole('button', { name: 'Exit flat' }).click();
      // the flat the plan does not cover keeps the typical layout
      await p.getByRole('combobox', { name: 'Choose a flat' }).selectOption({ label: 'ZP-101 (floor 1)' });
      await expect(p.getByRole('region', { name: /Card for/ }).getByLabel('Typical layout for this flat')).toBeVisible();
    } finally { await own.cleanup(await plansOf(p, own.block)); await p.context().close(); }
  });

  test('reading a plan with AI: the request carries the admin\'s sign-in and no key, the answer fills the editor, and failures are explained', async ({ browser }, info) => {
    test.setTimeout(150_000);
    const k = info.project.name, own = await ownBlock(k);
    const p = await as(browser, 'admin1');
    try {
      let seen: { auth: string | undefined; body: Record<string, unknown> } | null = null;
      let mode: 'ok' | 'busy' | 'off' | 'bad' = 'busy';
      await p.route('https://plan.example.test/plan', async (route) => {
        const req = route.request();
        if (req.method() === 'OPTIONS') { await route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'POST, OPTIONS' } }); return; }
        seen = { auth: req.headers().authorization, body: JSON.parse(req.postData() ?? '{}') };
        const h = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };
        if (mode === 'busy') await route.fulfill({ status: 429, headers: h, body: '{"error":"busy"}' });
        else if (mode === 'off') await route.fulfill({ status: 503, headers: h, body: '{"error":"not set up"}' });
        else if (mode === 'bad') await route.fulfill({ status: 200, headers: h, body: '{"plan":{"flats":[]}}' });
        else await route.fulfill({ status: 200, headers: h, body: JSON.stringify({ plan: ANSWER }) });
      });
      await p.goto('/floor-plans');
      await p.getByRole('button', { name: 'Add a floor plan' }).click();
      const form = p.getByRole('region', { name: 'Add a floor plan' });
      await form.getByLabel('Block').selectOption(own.block);
      await form.getByLabel('First floor it covers').fill('1');
      await form.getByLabel('Last floor it covers').fill('2');
      await form.getByLabel('Floor plan picture or PDF').setInputFiles({ name: 'x.gif', mimeType: 'image/gif', buffer: Buffer.from('GIF89a') });
      await expect(form.getByRole('alert')).toHaveText('Pick a PNG or JPEG picture, or a PDF.');
      await form.getByLabel('Floor plan picture or PDF').setInputFiles(await png(p));
      await expect(form.getByRole('img', { name: 'Preview of the floor plan picture' })).toBeVisible();
      const read = form.getByRole('button', { name: 'Read the plan with AI' });
      await expect(read).toBeEnabled();
      await read.click();
      await expect(form.getByRole('alert')).toContainText('The plan reader is busy.');
      mode = 'off'; await read.click();
      await expect(form.getByRole('alert')).toContainText('Plan reading is not set up yet.');
      mode = 'bad'; await read.click();
      await expect(form.getByRole('alert')).toContainText('No rooms were found in that picture.');
      mode = 'ok'; await read.click();
      const review = p.getByRole('region', { name: 'Review the floor plan' });
      await expect(review.getByText('Read by AI. It can be wrong', { exact: false })).toBeVisible();
      // what was sent: a sign-in token, the society, a small JPEG, and nothing secret
      expect(seen!.auth).toMatch(/^Bearer .{20,}/);
      expect(seen!.body).toMatchObject({ societyId: 's1', mime: 'image/jpeg' });
      expect(String(seen!.body.image).length).toBeGreaterThan(200);
      expect(Object.keys(seen!.body).sort()).toEqual(['image', 'mime', 'societyId']);
      // what came back: two flats, rooms with kinds guessed or given, a front door and a window
      await expect(review.getByRole('region', { name: 'Flat A' })).toBeVisible();
      await expect(review.getByRole('region', { name: 'Flat B' })).toBeVisible();
      await expect(review.getByRole('region', { name: 'Flat A' }).getByRole('button', { name: 'Master Bedroom' })).toBeVisible();
      await expect(review.getByText('Front doors (1)')).toBeVisible();
      await expect(review.getByText('Doors (1)', { exact: true })).toBeVisible();
      await expect(review.getByText('Windows (1)')).toBeVisible();
      await expect(review.getByLabel('Things to check')).toContainText('Flat B has no kitchen');
      // set the scale from a wall: the plan is 20 m wide for the reader; say a 10 m wall is really 5 m
      await review.getByRole('button', { name: 'Measure a wall' }).click();
      const svg = review.locator('svg.plan-canvas');
      const box = (await svg.boundingBox())!;
      // wall from the left edge of the plan to its middle (x = 0 to 10 m of a 20 m wide plan, plus the 0.6 m margin each side)
      const unit = box.width / 21.2;
      await p.mouse.click(box.x + 0.6 * unit, box.y + box.height / 2);
      await p.mouse.click(box.x + 10.6 * unit, box.y + box.height / 2);
      await expect(review.getByText('That wall measures 10.0 m on the plan.')).toBeVisible();
      await review.getByLabel('How long is it really? (metres)').fill('5');
      await review.getByRole('button', { name: 'Set the scale' }).click();
      await expect(review.getByText('That wall measures')).toBeHidden();
      await review.getByRole('button', { name: 'Undo' }).click(); // back to 20 m: undo works
      await review.getByRole('button', { name: 'Save floor plan' }).click();
      await expect(p.getByRole('status').filter({ hasText: 'Floor plan saved' })).toBeVisible();
    } finally { await own.cleanup(await plansOf(p, own.block)); await p.context().close(); }
  });

  test('a PDF page can be chosen; versions are kept and an old one is opened without changing anything until Save', async ({ browser }, info) => {
    test.setTimeout(170_000);
    const k = info.project.name, own = await ownBlock(k);
    const p = await as(browser, 'admin1');
    try {
      await p.goto('/floor-plans');
      await p.getByRole('button', { name: 'Add a floor plan' }).click();
      const form = p.getByRole('region', { name: 'Add a floor plan' });
      await form.getByLabel('Block').selectOption(own.block);
      await form.getByLabel('Floor plan picture or PDF').setInputFiles(pdf());
      await expect(form.getByRole('img', { name: 'Preview of the floor plan picture' })).toBeVisible({ timeout: 30_000 });
      await expect(form.getByLabel('PDF page')).toBeVisible();
      await form.getByLabel('PDF page').selectOption('2');
      await expect(form.getByRole('img', { name: 'Preview of the floor plan picture' })).toBeVisible();
      await form.getByRole('button', { name: 'Draw the rooms by hand' }).click();
      const review = p.getByRole('region', { name: 'Review the floor plan' });
      await review.getByRole('button', { name: 'Save floor plan' }).click();
      await expect(p.getByRole('status').filter({ hasText: 'Floor plan saved' })).toBeVisible();

      const edit = async () => {
        const item = p.getByRole('listitem').filter({ hasText: own.block });
        await item.getByRole('button', { name: /^Edit / }).click();
        return p.getByRole('region', { name: 'Review the floor plan' });
      };
      let r = await edit();
      await r.getByRole('region', { name: 'Flat 1' }).getByRole('button', { name: 'Living room' }).click();
      const rn = r.getByRole('region', { name: 'Room Living room' });
      await field(rn, 'Room name').fill('Version two hall'); await field(rn, 'Room name').press('Enter');
      await r.getByRole('button', { name: 'Save floor plan' }).click();
      await expect(p.getByRole('listitem').filter({ hasText: own.block })).toContainText('Version 2');

      r = await edit();
      await expect(r.getByRole('button', { name: 'Version two hall', exact: true })).toBeVisible();
      await r.getByText('Earlier versions (2)').click();
      await r.getByRole('button', { name: 'Open version 1' }).click();
      await expect(r.getByRole('button', { name: 'Living room', exact: true })).toBeVisible(); // the old name is in the editor
      // nothing was saved by opening it: discard and look at the list
      await r.getByRole('button', { name: 'Discard changes' }).click();
      await expect(p.getByRole('listitem').filter({ hasText: own.block })).toContainText('Version 2');
      r = await edit();
      await expect(r.getByRole('button', { name: 'Version two hall', exact: true })).toBeVisible();
      await r.getByText('Earlier versions (2)').click();
      await r.getByRole('button', { name: 'Open version 1' }).click();
      await r.getByRole('button', { name: 'Save floor plan' }).click(); // restoring = saving it as a new version
      await expect(p.getByRole('listitem').filter({ hasText: own.block })).toContainText('Version 3');
      r = await edit();
      await expect(r.getByRole('button', { name: 'Living room', exact: true })).toBeVisible();
      await r.getByText('Earlier versions (3)').click();
      await expect(r.getByRole('button', { name: 'Open version 3' })).toBeVisible();
    } finally { await own.cleanup(await plansOf(p, own.block)); await p.context().close(); }
  });

  test('plans of one block cannot share a floor, only the admin has the page, and a resident still sees the 3D view', async ({ browser }, info) => {
    test.setTimeout(120_000);
    const k = info.project.name, own = await ownBlock(k);
    const p = await as(browser, 'admin1');
    try {
      const make = async (from: string, to: string) => {
        await p.goto('/floor-plans');
        await p.getByRole('button', { name: 'Add a floor plan' }).click();
        const form = p.getByRole('region', { name: 'Add a floor plan' });
        await form.getByLabel('Block').selectOption(own.block);
        await form.getByLabel('First floor it covers').fill(from);
        await form.getByLabel('Last floor it covers').fill(to);
        await form.getByRole('button', { name: 'Draw the rooms by hand' }).click();
        return p.getByRole('region', { name: 'Review the floor plan' });
      };
      let r = await make('1', '2');
      await r.getByRole('button', { name: 'Save floor plan' }).click();
      await expect(p.getByRole('status').filter({ hasText: 'Floor plan saved' })).toBeVisible();
      // the first step already refuses floors another plan covers
      await p.goto('/floor-plans');
      await p.getByRole('button', { name: 'Add a floor plan' }).click();
      const form = p.getByRole('region', { name: 'Add a floor plan' });
      await form.getByLabel('Block').selectOption(own.block);
      await form.getByLabel('First floor it covers').fill('2');
      await form.getByLabel('Last floor it covers').fill('3');
      await form.getByRole('button', { name: 'Draw the rooms by hand' }).click();
      await expect(form.getByRole('alert')).toHaveText('Another plan already covers some of these floors in this block.');
      await form.getByLabel('First floor it covers').fill('3');
      await form.getByRole('button', { name: 'Draw the rooms by hand' }).click();
      r = p.getByRole('region', { name: 'Review the floor plan' });
      await expect(r.getByRole('button', { name: 'Save floor plan' })).toBeEnabled();
      // and so does the review step if the floors are changed there
      await r.getByLabel('First floor it covers').fill('1');
      await expect(r.getByRole('alert')).toHaveText('Another plan already covers some of these floors in this block.');
      await expect(r.getByRole('button', { name: 'Save floor plan' })).toBeDisabled();
      await r.getByLabel('First floor it covers').fill('3');
      await r.getByLabel('Last floor it covers').fill('1');
      await expect(r.getByRole('alert')).toHaveText('The last floor must not be below the first floor.');
      // the page is the admin's alone
      const res = await as(browser, 'resident');
      await res.goto('/floor-plans');
      await expect(res.getByRole('heading', { name: 'Floor plans', level: 1 })).toBeHidden();
      await res.goto('/twin');
      await expect(res.locator('.twin-canvas[data-ready="true"]')).toBeAttached({ timeout: 30_000 });
      await res.context().close();
    } finally { await own.cleanup(await plansOf(p, own.block)); await p.context().close(); }
  });

  test('has no accessibility problems and shows Hindi labels', async ({ browser }, info) => {
    test.setTimeout(120_000);
    const k = info.project.name, own = await ownBlock(k);
    const p = await as(browser, 'admin1');
    try {
      await p.evaluate(() => localStorage.setItem('nexus.lang', 'hi'));
      await p.goto('/floor-plans');
      await expect(p.getByRole('heading', { name: 'फ्लोर प्लान', level: 1 })).toBeVisible();
      await p.getByRole('button', { name: 'फ्लोर प्लान जोड़ें' }).click();
      const form = p.getByRole('region', { name: 'फ्लोर प्लान जोड़ें' });
      await form.getByLabel('ब्लॉक').selectOption(own.block);
      await form.getByRole('button', { name: 'कमरे हाथ से बनाएँ' }).click();
      await expect(p.getByRole('region', { name: 'फ्लोर प्लान की समीक्षा करें' })).toBeVisible();
      const axe = await new AxeBuilder({ page: p }).include('.plan-editor').disableRules(['color-contrast']).analyze();
      expect(axe.violations.map((v) => `${v.id}: ${v.nodes[0]?.html.slice(0, 120)}`)).toEqual([]);
    } finally { await own.cleanup(await plansOf(p, own.block)); await p.context().close(); }
  });
});
