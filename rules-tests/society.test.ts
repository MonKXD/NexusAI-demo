import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc, updateDoc } from 'firebase/firestore';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

let env: RulesTestEnvironment;
const P = (o: Record<string, unknown>) => ({ name: 'X', email: 'x@example.com', phone: '9', societyId: 's1', flat: 'A-1', status: 'active', role: 'resident', ...o });
const USERS: Record<string, Record<string, unknown>> = {
  res: P({}), res2: P({ flat: 'A-2' }), admin: P({ role: 'societyAdmin' }), fac: P({ role: 'facility' }), guard: P({ role: 'guard' }),
  acct: P({ role: 'accountant' }), maint: P({ role: 'maintenance' }), visitor: P({ role: 'visitor' }), pending: P({ status: 'pending' }),
  resS2: P({ societyId: 's2' }), adminS2: P({ role: 'societyAdmin', societyId: 's2' }), super: P({ role: 'superAdmin' }),
};
const ctx = (u: string) => env.authenticatedContext(u, { email: `${u}@example.com` }).firestore();
const at = (u: string, path: string) => doc(ctx(u), path);

beforeAll(async () => { env = await initializeTestEnvironment({ projectId: 'demo-nexus-rules', firestore: { rules: readFileSync('firestore.rules', 'utf8') } }); });
afterAll(async () => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore();
    await setDoc(doc(db, 'societies/s1'), { name: 'S1' });
    await setDoc(doc(db, 'societies/s2'), { name: 'S2' });
    for (const [u, d] of Object.entries(USERS)) await setDoc(doc(db, 'users', u), d);
    await setDoc(doc(db, 'societies/s1/blocks/b1'), { name: 'Tower A', floorPlanUrl: 'https://example.com/a.pdf' });
    await setDoc(doc(db, 'societies/s1/flats/f1'), { block: 'Tower A', floor: 1, number: 'A-101' });
    await setDoc(doc(db, 'societies/s1/directory/res'), { name: 'Ravi', flat: 'A-1', role: 'resident' });
    await setDoc(doc(db, 'societies/s1/contacts/res'), { phone: '9876543210', email: 'ravi@example.com' });
  });
});

const BROWSERS = ['res', 'admin', 'fac', 'guard', 'acct', 'maint', 'super'];
describe('reading blocks, flats and the directory', () => {
  for (const col of ['blocks/b1', 'flats/f1', 'directory/res']) {
    for (const u of BROWSERS) it(`${u} can read ${col}`, async () => { await assertSucceeds(getDoc(at(u, `societies/s1/${col}`))); });
    for (const u of ['visitor', 'pending', 'resS2']) it(`${u} cannot read ${col}`, async () => { await assertFails(getDoc(at(u, `societies/s1/${col}`))); });
  }
  it('a resident can list the directory of their own society', async () => {
    await assertSucceeds(getDocs(collection(ctx('res'), 'societies/s1/directory')));
  });
  it('a resident of another society cannot list it', async () => {
    await assertFails(getDocs(collection(ctx('resS2'), 'societies/s1/directory')));
  });
  it('signed-out people cannot read anything', async () => {
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'societies/s1/directory/res')));
  });
});

describe('phone numbers and emails (contacts)', () => {
  for (const u of ['admin', 'fac', 'guard', 'super']) it(`${u} can read others' contacts`, async () => { await assertSucceeds(getDoc(at(u, 'societies/s1/contacts/res'))); });
  for (const u of ['res2', 'acct', 'maint', 'visitor', 'resS2', 'adminS2']) it(`${u} cannot read someone else's contacts`, async () => { await assertFails(getDoc(at(u, 'societies/s1/contacts/res'))); });
  it('people can read their own contact record', async () => { await assertSucceeds(getDoc(at('res', 'societies/s1/contacts/res'))); });
  it('a resident cannot list all contacts', async () => { await assertFails(getDocs(collection(ctx('res'), 'societies/s1/contacts'))); });
  it('the admin can list all contacts', async () => { await assertSucceeds(getDocs(collection(ctx('admin'), 'societies/s1/contacts'))); });
  it('a resident cannot write contacts, not even their own', async () => {
    await assertFails(setDoc(at('res', 'societies/s1/contacts/res'), { phone: '1', email: 'a@b.c' }));
  });
  it('the admin can write contacts but only phone and email', async () => {
    await assertSucceeds(setDoc(at('admin', 'societies/s1/contacts/res2'), { phone: '1', email: 'a@b.c' }));
    await assertFails(setDoc(at('admin', 'societies/s1/contacts/res2'), { phone: '1', email: 'a@b.c', extra: 1 }));
  });
  it('the admin of another society cannot write contacts here', async () => {
    await assertFails(setDoc(at('adminS2', 'societies/s1/contacts/res2'), { phone: '1', email: 'a@b.c' }));
  });
});

describe('managing blocks and flats', () => {
  it('the admin can add and rename a block with an https floor plan link', async () => {
    await assertSucceeds(setDoc(at('admin', 'societies/s1/blocks/b2'), { name: 'Tower B', floorPlanUrl: 'https://drive.google.com/file/d/abc/view' }));
    await assertSucceeds(updateDoc(at('admin', 'societies/s1/blocks/b1'), { name: 'Tower A (new)' }));
    await assertSucceeds(setDoc(at('admin', 'societies/s1/blocks/b3'), { name: 'No plan yet' }));
  });
  it('rejects floor plan links that are not https', async () => {
    for (const bad of ['http://example.com/a.pdf', 'javascript:alert(1)', 'file:///etc/passwd', 'https://', 'ftp://x.y/z', 'https://has space.com']) {
      await assertFails(setDoc(at('admin', 'societies/s1/blocks/b9'), { name: 'T', floorPlanUrl: bad }));
    }
  });
  it('rejects empty or very long names and extra fields', async () => {
    await assertFails(setDoc(at('admin', 'societies/s1/blocks/b9'), { name: '' }));
    await assertFails(setDoc(at('admin', 'societies/s1/blocks/b9'), { name: 'x'.repeat(41) }));
    await assertFails(setDoc(at('admin', 'societies/s1/blocks/b9'), { name: 'T', owner: 'me' }));
  });
  it('nobody else can write blocks or flats', async () => {
    for (const u of ['res', 'fac', 'guard', 'acct', 'maint', 'visitor', 'adminS2', 'pending']) {
      await assertFails(setDoc(at(u, 'societies/s1/blocks/b9'), { name: 'T' }));
      await assertFails(setDoc(at(u, 'societies/s1/flats/f9'), { block: 'Tower A', floor: 1, number: 'A-102' }));
    }
  });
  it('the admin can add flats with valid data only', async () => {
    await assertSucceeds(setDoc(at('admin', 'societies/s1/flats/f2'), { block: 'Tower A', floor: 2, number: 'A-201' }));
    await assertFails(setDoc(at('admin', 'societies/s1/flats/f3'), { block: 'Tower A', floor: 'two', number: 'A-202' }));
    await assertFails(setDoc(at('admin', 'societies/s1/flats/f3'), { block: 'Tower A', floor: 2.5, number: 'A-202' }));
    await assertFails(setDoc(at('admin', 'societies/s1/flats/f3'), { block: 'Tower A', floor: 999, number: 'A-202' }));
    await assertFails(setDoc(at('admin', 'societies/s1/flats/f3'), { block: 'Tower A', floor: 2, number: '' }));
  });
  it('the admin can remove a flat but never a block', async () => {
    await assertSucceeds(deleteDoc(at('admin', 'societies/s1/flats/f1')));
    await assertFails(deleteDoc(at('admin', 'societies/s1/blocks/b1')));
  });
  it('the super admin can manage any society', async () => {
    await assertSucceeds(setDoc(at('super', 'societies/s2/blocks/b1'), { name: 'Lake wing' }));
  });
});

describe('writing the directory', () => {
  it('the admin writes entries with a real role only', async () => {
    await assertSucceeds(setDoc(at('admin', 'societies/s1/directory/res2'), { name: 'R2', flat: 'A-2', role: 'resident' }));
    await assertFails(setDoc(at('admin', 'societies/s1/directory/res2'), { name: 'R2', flat: 'A-2', role: 'superAdmin' }));
    await assertFails(setDoc(at('admin', 'societies/s1/directory/res2'), { name: 'R2', flat: 'A-2', role: 'visitor' }));
  });
  it('a resident can fix their own name and flat', async () => {
    await assertSucceeds(updateDoc(at('res', 'societies/s1/directory/res'), { name: 'Ravi K', flat: 'A-9' }));
  });
  it('a resident can never change their role, or edit someone else', async () => {
    await assertFails(updateDoc(at('res', 'societies/s1/directory/res'), { role: 'societyAdmin' }));
    await assertFails(updateDoc(at('res2', 'societies/s1/directory/res'), { name: 'Hacked' }));
  });
  it('a resident cannot create a directory entry for themselves', async () => {
    await assertFails(setDoc(at('res2', 'societies/s1/directory/res2'), { name: 'R2', flat: 'A-2', role: 'resident' }));
  });
  it('a visitor cannot write or read the directory', async () => {
    await assertFails(setDoc(at('visitor', 'societies/s1/directory/visitor'), { name: 'V', flat: 'A-1', role: 'resident' }));
  });
});
