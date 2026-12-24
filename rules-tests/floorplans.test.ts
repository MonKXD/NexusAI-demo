import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

let env: RulesTestEnvironment;
const P = (o: Record<string, unknown>) => ({ name: 'X', email: 'x@example.com', phone: '9', societyId: 's1', flat: 'A-1', status: 'active', role: 'resident', ...o });
const USERS: Record<string, Record<string, unknown>> = {
  res: P({}), admin: P({ role: 'societyAdmin', name: 'Asha' }), adminS2: P({ role: 'societyAdmin', societyId: 's2' }), guard: P({ role: 'guard' }),
  fac: P({ role: 'facility' }), visitor: P({ role: 'visitor' }), pending: P({ status: 'pending' }),
};
const dbOf = (u: string) => env.authenticatedContext(u, { email: `${u}@example.com` }).firestore();
const pp = (id = 'p1') => `societies/s1/floorPlans/${id}`;
const pic = (n = 1000) => 'data:image/jpeg;base64,' + 'A'.repeat(n);
const plan = (o: Record<string, unknown> = {}) => ({ block: 'Tower A', floorFrom: 1, floorTo: 12, image: pic(), layout: '{"width":20}', version: 1, updatedAt: serverTimestamp(), updatedBy: 'admin', updatedByName: 'Asha', ...o });
const ver = (o: Record<string, unknown> = {}) => ({ version: 1, layout: '{"width":20}', savedAt: serverTimestamp(), savedBy: 'admin', savedByName: 'Asha', ...o });

beforeAll(async () => { env = await initializeTestEnvironment({ projectId: 'demo-nexus-rules', firestore: { rules: readFileSync('firestore.rules', 'utf8') } }); });
afterAll(async () => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => {
    const d = c.firestore();
    await setDoc(doc(d, 'societies/s1'), { name: 'S1' }); await setDoc(doc(d, 'societies/s2'), { name: 'S2' });
    for (const [u, x] of Object.entries(USERS)) await setDoc(doc(d, 'users', u), x);
    await setDoc(doc(d, pp('seeded')), { ...plan(), updatedAt: new Date() });
    await setDoc(doc(d, pp('seeded') + '/versions/v1'), { ...ver(), savedAt: new Date() });
  });
});

describe('floor plans (Phase 40)', () => {
  it('the admin saves a plan and its first version together', async () => {
    const d = dbOf('admin');
    const b = writeBatch(d);
    b.set(doc(d, pp()), plan()); b.set(doc(d, pp() + '/versions/v1'), ver());
    await assertSucceeds(b.commit());
    await assertSucceeds(setDoc(doc(d, pp('big')), plan({ image: pic(110_000), layout: 'x'.repeat(59_000) })));
    await assertSucceeds(setDoc(doc(d, pp('noimg')), plan({ image: '' })));
  });
  it('refuses everyone else, other societies and pending people', async () => {
    for (const u of ['res', 'guard', 'fac', 'visitor', 'pending', 'adminS2']) await assertFails(setDoc(doc(dbOf(u), pp(u)), plan({ updatedBy: u })));
  });
  it('refuses bad pictures, text, floors, extra fields and a made-up author or time', async () => {
    const d = dbOf('admin');
    await assertFails(setDoc(doc(d, pp('a')), plan({ image: 'data:image/png;base64,AAAA' })));
    await assertFails(setDoc(doc(d, pp('b')), plan({ image: pic(130_000) })));
    await assertFails(setDoc(doc(d, pp('c')), plan({ layout: '' })));
    await assertFails(setDoc(doc(d, pp('d')), plan({ layout: 'x'.repeat(60_001) })));
    await assertFails(setDoc(doc(d, pp('e')), plan({ block: '' })));
    await assertFails(setDoc(doc(d, pp('f')), plan({ floorFrom: 5, floorTo: 2 })));
    await assertFails(setDoc(doc(d, pp('g')), plan({ floorFrom: 1.5 })));
    await assertFails(setDoc(doc(d, pp('h')), plan({ floorFrom: 0, floorTo: 120 })));
    await assertFails(setDoc(doc(d, pp('i')), plan({ floorTo: 500 })));
    await assertFails(setDoc(doc(d, pp('j')), { ...plan(), extra: 1 }));
    await assertFails(setDoc(doc(d, pp('k')), plan({ updatedBy: 'res' })));
    await assertFails(setDoc(doc(d, pp('l')), plan({ updatedByName: 'Someone' })));
    await assertFails(setDoc(doc(d, pp('m')), plan({ updatedAt: new Date(2020, 1, 1) })));
    await assertFails(setDoc(doc(d, pp('n')), plan({ version: 2 })));
  });
  it('an update must be the next version', async () => {
    const d = dbOf('admin');
    await assertSucceeds(setDoc(doc(d, pp('seeded')), plan({ version: 2 })));
    await assertFails(setDoc(doc(d, pp('seeded')), plan({ version: 2 }))); // now at 2, so 2 again is refused
    await assertFails(setDoc(doc(d, pp('seeded')), plan({ version: 9 })));
    await assertFails(updateDoc(doc(dbOf('res'), pp('seeded')), { version: 3 }));
  });
  it('everyone who can browse reads plans; visitors and other societies do not', async () => {
    for (const u of ['res', 'guard', 'fac', 'admin']) { await assertSucceeds(getDoc(doc(dbOf(u), pp('seeded')))); await assertSucceeds(getDocs(collection(dbOf(u), 'societies/s1/floorPlans'))); }
    for (const u of ['visitor', 'pending', 'adminS2']) await assertFails(getDoc(doc(dbOf(u), pp('seeded'))));
  });
  it('versions are written and read by the admin only, never changed', async () => {
    const d = dbOf('admin');
    await assertSucceeds(setDoc(doc(d, pp('seeded') + '/versions/v2'), ver({ version: 2 })));
    await assertFails(setDoc(doc(d, pp('seeded') + '/versions/v3'), ver({ savedBy: 'res' })));
    await assertFails(setDoc(doc(d, pp('seeded') + '/versions/v4'), ver({ savedByName: 'Someone' })));
    await assertFails(setDoc(doc(d, pp('seeded') + '/versions/v5'), ver({ layout: '' })));
    await assertFails(setDoc(doc(d, pp('seeded') + '/versions/v6'), { ...ver(), extra: 1 }));
    await assertFails(updateDoc(doc(d, pp('seeded') + '/versions/v1'), { layout: 'x' }));
    await assertSucceeds(getDocs(collection(d, pp('seeded') + '/versions')));
    for (const u of ['res', 'guard', 'fac', 'visitor']) { await assertFails(getDocs(collection(dbOf(u), pp('seeded') + '/versions'))); await assertFails(setDoc(doc(dbOf(u), pp('seeded') + `/versions/${u}`), ver({ savedBy: u }))); }
  });
  it('only the admin deletes a plan or a version', async () => {
    await assertFails(deleteDoc(doc(dbOf('res'), pp('seeded'))));
    await assertFails(deleteDoc(doc(dbOf('adminS2'), pp('seeded'))));
    await assertSucceeds(deleteDoc(doc(dbOf('admin'), pp('seeded') + '/versions/v1')));
    await assertSucceeds(deleteDoc(doc(dbOf('admin'), pp('seeded'))));
  });
});
