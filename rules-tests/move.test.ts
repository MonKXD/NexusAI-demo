import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { arrayRemove, arrayUnion, deleteDoc, doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

let env: RulesTestEnvironment;
const P = (o: Record<string, unknown>) => ({ name: 'X', email: 'x@example.com', phone: '9', societyId: 's1', flat: 'A-1', status: 'active', role: 'resident', ...o });
const USERS: Record<string, Record<string, unknown>> = { res: P({}), res2: P({ flat: 'B-2' }), resS2: P({ societyId: 's2' }), admin: P({ role: 'societyAdmin', name: 'Ada' }), fac: P({ role: 'facility' }), guard: P({ role: 'guard' }), adminS2: P({ role: 'societyAdmin', societyId: 's2' }) };
const at = (u: string, path: string) => doc(env.authenticatedContext(u, { email: `${u}@example.com` }).firestore(), path);
const CP = (id = 'c1') => `societies/s1/moveChecklists/${id}`;
const C = (u = 'admin', o: Record<string, unknown> = {}) => ({ kind: 'in', flat: 'A-1', personUid: 'res', personName: 'Asha', done: [], skipped: [], status: 'open', createdBy: u, createdAt: serverTimestamp(), ...o });
const seed = (o: Record<string, unknown> = {}, id = 'c1') => env.withSecurityRulesDisabled(async (c) => { await setDoc(doc(c.firestore(), CP(id)), { ...C(), createdAt: new Date(), ...o }); });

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

describe('move checklists', () => {
  it('only the admin starts one', async () => {
    await assertSucceeds(setDoc(at('admin', CP('a')), C()));
    await assertSucceeds(setDoc(at('admin', CP('b')), C('admin', { personUid: '', kind: 'out' })));
    for (const u of ['res', 'fac', 'guard', 'resS2', 'adminS2']) await assertFails(setDoc(at(u, CP('x' + u)), C(u)));
  });
  it('refuses bad starts', async () => {
    const bad: Record<string, unknown>[] = [{ kind: 'sideways' }, { flat: '' }, { flat: 'x'.repeat(21) }, { personName: '' }, { personUid: 'x'.repeat(41) }, { done: ['documents'] }, { skipped: ['documents'] }, { status: 'complete' }, { extra: 1 }, { createdBy: 'res' }, { createdAt: new Date(0) }];
    for (const o of bad) await assertFails(setDoc(at('admin', CP('z')), C('admin', o)));
  });
  it('the admin reads all; the person reads their own; others do not', async () => {
    await seed();
    await assertSucceeds(getDoc(at('admin', CP())));
    await assertSucceeds(getDoc(at('res', CP())));
    for (const u of ['res2', 'fac', 'guard', 'resS2']) await assertFails(getDoc(at(u, CP())));
  });
  it('the admin ticks, skips and undoes steps; nobody else can', async () => {
    await seed();
    await assertSucceeds(updateDoc(at('admin', CP()), { done: arrayUnion('documents') }));
    await assertSucceeds(updateDoc(at('admin', CP()), { skipped: arrayUnion('parking') }));
    await assertSucceeds(updateDoc(at('admin', CP()), { done: arrayRemove('documents') }));
    for (const u of ['res', 'fac', 'guard', 'adminS2']) await assertFails(updateDoc(at(u, CP()), { done: arrayUnion('documents') }));
  });
  it('refuses an unknown step or changing who or what the list is for', async () => {
    await seed();
    await assertFails(updateDoc(at('admin', CP()), { done: arrayUnion('hacked') }));
    await assertFails(updateDoc(at('admin', CP()), { personUid: 'res2' }));
    await assertFails(updateDoc(at('admin', CP()), { flat: 'Z-9' }));
    await assertFails(updateDoc(at('admin', CP()), { kind: 'out' }));
    await assertFails(updateDoc(at('admin', CP()), { status: 'weird' }));
  });
  it('ending needs the server time; reopening clears it', async () => {
    await seed();
    await assertFails(updateDoc(at('admin', CP()), { status: 'complete', completedAt: new Date(0) }));
    await assertFails(updateDoc(at('admin', CP()), { status: 'complete' }));
    await assertSucceeds(updateDoc(at('admin', CP()), { status: 'complete', completedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(at('admin', CP()), { status: 'open', completedAt: null }));
  });
  it('only the admin deletes', async () => {
    await seed();
    await assertFails(deleteDoc(at('res', CP())));
    await assertFails(deleteDoc(at('fac', CP())));
    await assertSucceeds(deleteDoc(at('admin', CP())));
  });
});
