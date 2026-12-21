import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

let env: RulesTestEnvironment;
const P = (o: Record<string, unknown>) => ({ name: 'X', email: 'x@example.com', phone: '9', societyId: 's1', flat: 'A-1', status: 'active', role: 'resident', ...o });
const USERS: Record<string, Record<string, unknown>> = {
  res: P({ name: 'Asha' }), res2: P({ name: 'Ben' }), resS2: P({ societyId: 's2' }), admin: P({ role: 'societyAdmin' }), guard: P({ role: 'guard' }),
  guardS2: P({ role: 'guard', societyId: 's2' }), fac: P({ role: 'facility' }), visitor: P({ role: 'visitor' }),
};
const dbOf = (u: string) => env.authenticatedContext(u, { email: `${u}@example.com` }).firestore();
const PH = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ';
const path = (code = '123456') => `societies/s1/helperPhotos/${code}`;
const body = (o: Record<string, unknown> = {}) => ({ photo: PH, ownerUid: 'res', updatedAt: serverTimestamp(), ...o });
const seedHelper = (code = '123456', owner = 'res') => env.withSecurityRulesDisabled(async (c) => { await setDoc(doc(c.firestore(), `societies/s1/helpers/${code}`), { name: 'Maya', kind: 'maid', phone: '', code, flat: 'A-1', createdBy: owner, createdByName: 'A', active: true, createdAt: new Date() }); });
const seedPhoto = () => env.withSecurityRulesDisabled(async (c) => { await setDoc(doc(c.firestore(), path()), { photo: PH, ownerUid: 'res', updatedAt: new Date() }); });

beforeAll(async () => { env = await initializeTestEnvironment({ projectId: 'demo-nexus-rules', firestore: { rules: readFileSync('firestore.rules', 'utf8') } }); });
afterAll(async () => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => {
    const d = c.firestore();
    await setDoc(doc(d, 'societies/s1'), { name: 'S1' });
    await setDoc(doc(d, 'societies/s2'), { name: 'S2' });
    for (const [u, x] of Object.entries(USERS)) await setDoc(doc(d, 'users', u), x);
  });
});

describe('helper photos', () => {
  it('the resident who registered the helper can add, change and remove the photo', async () => {
    await seedHelper();
    await assertSucceeds(setDoc(doc(dbOf('res'), path()), body()));
    await assertSucceeds(setDoc(doc(dbOf('res'), path()), body({ photo: PH + 'AAAA' })));
    await assertSucceeds(deleteDoc(doc(dbOf('res'), path())));
  });
  it('is refused for someone else\'s helper, a missing helper, or another role', async () => {
    await seedHelper();
    await assertFails(setDoc(doc(dbOf('res2'), path()), body({ ownerUid: 'res2' })));
    await assertFails(setDoc(doc(dbOf('res'), path('999999')), body()));
    await assertFails(setDoc(doc(dbOf('guard'), path()), body({ ownerUid: 'guard' })));
    await assertFails(setDoc(doc(dbOf('admin'), path()), body({ ownerUid: 'admin' })));
    await assertFails(setDoc(doc(dbOf('resS2'), path()), body({ ownerUid: 'resS2' })));
  });
  it('is refused when it is not a small JPEG, has extra fields or a faked time', async () => {
    await seedHelper();
    const w = (o: Record<string, unknown>) => setDoc(doc(dbOf('res'), path()), body(o));
    await assertFails(w({ photo: 'data:image/png;base64,AAAA' })); await assertFails(w({ photo: 'hello' })); await assertFails(w({ photo: 5 }));
    await assertFails(w({ photo: 'data:image/jpeg;base64,' + 'A'.repeat(40000) })); await assertFails(w({ photo: 'data:image/jpeg;base64,<script>' }));
    await assertFails(w({ extra: 1 })); await assertFails(w({ updatedAt: new Date() })); await assertFails(w({ ownerUid: 'res2' }));
  });
  it('the guard fetches one by its code but cannot list them; others cannot read it', async () => {
    await seedPhoto();
    await assertSucceeds(getDoc(doc(dbOf('guard'), path())));
    await assertFails(getDocs(collection(dbOf('guard'), 'societies/s1/helperPhotos')));
    await assertFails(getDocs(query(collection(dbOf('guard'), 'societies/s1/helperPhotos'), where('ownerUid', '==', 'res'))));
    await assertSucceeds(getDoc(doc(dbOf('res'), path())));
    await assertSucceeds(getDocs(query(collection(dbOf('res'), 'societies/s1/helperPhotos'), where('ownerUid', '==', 'res'))));
    for (const u of ['res2', 'admin', 'fac', 'visitor', 'guardS2']) await assertFails(getDoc(doc(dbOf(u), path())));
  });
  it('only the owner can delete it', async () => {
    await seedPhoto();
    for (const u of ['guard', 'admin', 'res2']) await assertFails(deleteDoc(doc(dbOf(u), path())));
    await assertSucceeds(deleteDoc(doc(dbOf('res'), path())));
  });
});
