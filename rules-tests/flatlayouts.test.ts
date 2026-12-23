import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc } from 'firebase/firestore';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

let env: RulesTestEnvironment;
const P = (o: Record<string, unknown>) => ({ name: 'X', email: 'x@example.com', phone: '9', societyId: 's1', flat: 'A-1', status: 'active', role: 'resident', ...o });
const USERS: Record<string, Record<string, unknown>> = {
  res: P({}), resS2: P({ societyId: 's2' }), admin: P({ role: 'societyAdmin' }), adminS2: P({ role: 'societyAdmin', societyId: 's2' }), guard: P({ role: 'guard' }),
  fac: P({ role: 'facility' }), acct: P({ role: 'accountant' }), visitor: P({ role: 'visitor' }), pending: P({ status: 'pending' }),
};
const dbOf = (u: string) => env.authenticatedContext(u, { email: `${u}@example.com` }).firestore();
const lp = (id = 'f1') => `societies/s1/flatLayouts/${id}`;

beforeAll(async () => { env = await initializeTestEnvironment({ projectId: 'demo-nexus-rules', firestore: { rules: readFileSync('firestore.rules', 'utf8') } }); });
afterAll(async () => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => {
    const d = c.firestore();
    await setDoc(doc(d, 'societies/s1'), { name: 'S1' }); await setDoc(doc(d, 'societies/s2'), { name: 'S2' });
    for (const [u, x] of Object.entries(USERS)) await setDoc(doc(d, 'users', u), x);
    await setDoc(doc(d, lp('seeded')), { type: '3bhk', updatedAt: new Date() });
  });
});

describe('flat layouts (Phase 39)', () => {
  it('only the admin writes, with a known type and the server time', async () => {
    await assertSucceeds(setDoc(doc(dbOf('admin'), lp()), { type: '1bhk', updatedAt: serverTimestamp() }));
    await assertSucceeds(setDoc(doc(dbOf('admin'), lp()), { type: '3bhk', updatedAt: serverTimestamp() })); // change it
    await assertFails(setDoc(doc(dbOf('admin'), lp('x')), { type: '5bhk', updatedAt: serverTimestamp() }));
    await assertFails(setDoc(doc(dbOf('admin'), lp('x')), { type: '1bhk', updatedAt: new Date() }));
    await assertFails(setDoc(doc(dbOf('admin'), lp('x')), { type: '1bhk', updatedAt: serverTimestamp(), extra: 1 }));
    await assertFails(setDoc(doc(dbOf('admin'), lp('x')), { type: '1bhk' }));
    await assertFails(setDoc(doc(dbOf('admin'), lp('x'.repeat(81))), { type: '1bhk', updatedAt: serverTimestamp() }));
  });
  it('nobody else writes or deletes, in this society or another', async () => {
    for (const u of ['res', 'guard', 'fac', 'acct', 'visitor', 'pending', 'adminS2', 'resS2']) {
      await assertFails(setDoc(doc(dbOf(u), lp()), { type: '1bhk', updatedAt: serverTimestamp() }));
      await assertFails(deleteDoc(doc(dbOf(u), lp('seeded'))));
    }
  });
  it('the admin can reset a flat to the default by deleting its layout', async () => { await assertSucceeds(deleteDoc(doc(dbOf('admin'), lp('seeded')))); });
  it('members who can browse read; visitors, pending and other societies do not', async () => {
    for (const u of ['res', 'admin', 'guard', 'fac', 'acct']) { await assertSucceeds(getDoc(doc(dbOf(u), lp('seeded')))); await assertSucceeds(getDocs(collection(dbOf(u), 'societies/s1/flatLayouts'))); }
    for (const u of ['visitor', 'pending', 'resS2', 'adminS2']) await assertFails(getDoc(doc(dbOf(u), lp('seeded'))));
  });
});
