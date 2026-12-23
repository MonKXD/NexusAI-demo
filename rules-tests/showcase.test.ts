import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

let env: RulesTestEnvironment;
const P = (o: Record<string, unknown>) => ({ name: 'X', email: 'x@example.com', phone: '9', societyId: 's1', flat: 'A-1', status: 'active', role: 'resident', ...o });
const USERS: Record<string, Record<string, unknown>> = {
  res: P({}), admin: P({ role: 'societyAdmin', name: 'Asha' }), adminS2: P({ role: 'societyAdmin', societyId: 's2' }), guard: P({ role: 'guard' }),
  fac: P({ role: 'facility' }), visitor: P({ role: 'visitor' }), pending: P({ status: 'pending' }),
};
const dbOf = (u: string) => env.authenticatedContext(u, { email: `${u}@example.com` }).firestore();
const sp = (id = 'x1') => `societies/s1/showcase/${id}`;
const pic = (n = 1000) => 'data:image/jpeg;base64,' + 'A'.repeat(n);
const good = (o: Record<string, unknown> = {}) => ({ title: 'Tower A lobby', caption: 'New lobby', before: pic(), after: pic(), video: '', createdBy: 'admin', createdByName: 'Asha', createdAt: serverTimestamp(), ...o });

beforeAll(async () => { env = await initializeTestEnvironment({ projectId: 'demo-nexus-rules', firestore: { rules: readFileSync('firestore.rules', 'utf8') } }); });
afterAll(async () => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => {
    const d = c.firestore();
    await setDoc(doc(d, 'societies/s1'), { name: 'S1' }); await setDoc(doc(d, 'societies/s2'), { name: 'S2' });
    for (const [u, x] of Object.entries(USERS)) await setDoc(doc(d, 'users', u), x);
    await setDoc(doc(d, sp('seeded')), { ...good(), createdAt: new Date() });
  });
});

describe('Showcase (Phase 41)', () => {
  it('the admin adds an entry with two small JPEGs and an https link', async () => {
    await assertSucceeds(setDoc(doc(dbOf('admin'), sp()), good()));
    await assertSucceeds(setDoc(doc(dbOf('admin'), sp('y')), good({ video: 'https://www.youtube.com/watch?v=abc' })));
    await assertSucceeds(setDoc(doc(dbOf('admin'), sp('big')), good({ before: pic(110_000), after: pic(110_000) })));
  });
  it('refuses everyone else, other societies and pending people', async () => {
    for (const u of ['res', 'guard', 'fac', 'visitor', 'pending', 'adminS2']) await assertFails(setDoc(doc(dbOf(u), sp(u)), good({ createdBy: u })));
  });
  it('refuses bad pictures, links, sizes and extra fields', async () => {
    const d = dbOf('admin');
    await assertFails(setDoc(doc(d, sp('a')), good({ before: 'data:image/png;base64,AAAA' })));
    await assertFails(setDoc(doc(d, sp('b')), good({ after: pic(130_000) })));
    await assertFails(setDoc(doc(d, sp('c')), good({ before: 'https://example.com/x.jpg' })));
    await assertFails(setDoc(doc(d, sp('d')), good({ video: 'http://example.com/v' })));
    await assertFails(setDoc(doc(d, sp('e')), good({ video: 'javascript:alert(1)' })));
    await assertFails(setDoc(doc(d, sp('f')), good({ video: 'https://user:pw@example.com/v' })));
    await assertFails(setDoc(doc(d, sp('g')), good({ video: 'https://nodot/v' })));
    await assertFails(setDoc(doc(d, sp('h')), good({ title: '' })));
    await assertFails(setDoc(doc(d, sp('i')), good({ title: 'x'.repeat(61) })));
    await assertFails(setDoc(doc(d, sp('j')), good({ caption: 'x'.repeat(201) })));
    await assertFails(setDoc(doc(d, sp('k')), { ...good(), extra: 1 }));
    const { video: _v, ...noVideo } = good(); void _v;
    await assertFails(setDoc(doc(d, sp('l')), noVideo));
  });
  it('cannot be posted in someone else\'s name or with a made-up time', async () => {
    await assertFails(setDoc(doc(dbOf('admin'), sp('m')), good({ createdBy: 'res' })));
    await assertFails(setDoc(doc(dbOf('admin'), sp('n')), good({ createdByName: 'Someone' })));
    await assertFails(setDoc(doc(dbOf('admin'), sp('o')), good({ createdAt: new Date(2020, 1, 1) })));
  });
  it('everyone who can browse reads it; visitors and other societies do not', async () => {
    for (const u of ['res', 'guard', 'fac', 'admin']) { await assertSucceeds(getDoc(doc(dbOf(u), sp('seeded')))); await assertSucceeds(getDocs(collection(dbOf(u), 'societies/s1/showcase'))); }
    for (const u of ['visitor', 'pending', 'adminS2']) await assertFails(getDoc(doc(dbOf(u), sp('seeded'))));
  });
  it('an entry is never edited; only the admin removes it', async () => {
    await assertFails(updateDoc(doc(dbOf('admin'), sp('seeded')), { title: 'New' }));
    await assertFails(deleteDoc(doc(dbOf('res'), sp('seeded'))));
    await assertFails(deleteDoc(doc(dbOf('adminS2'), sp('seeded'))));
    await assertSucceeds(deleteDoc(doc(dbOf('admin'), sp('seeded'))));
  });
});
