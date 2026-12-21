import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

let env: RulesTestEnvironment;
const P = (o: Record<string, unknown>) => ({ name: 'X', email: 'x@example.com', phone: '9', societyId: 's1', flat: 'A-1', status: 'active', role: 'resident', ...o });
const USERS: Record<string, Record<string, unknown>> = {
  res: P({}), resS2: P({ societyId: 's2' }), admin: P({ role: 'societyAdmin', name: 'Ada' }), fac: P({ role: 'facility', name: 'Fay' }), guard: P({ role: 'guard' }),
  visitor: P({ role: 'visitor' }), pending: P({ status: 'pending' }),
};
const db = (u: string) => env.authenticatedContext(u, { email: `${u}@example.com` }).firestore();
const at = (u: string, path: string) => doc(db(u), path);
const NP = (id: string) => `societies/s1/notices/${id}`;
const N = (u: string, o: Record<string, unknown> = {}) => ({ title: 'Water cut', body: 'Tomorrow 9 to 11', audience: 'all', startDay: '2026-12-20', endDay: '2026-12-25', pinned: false, urgent: false, createdBy: u, createdByName: USERS[u].name, createdAt: serverTimestamp(), ...o });
const seed = (id: string, o: Record<string, unknown> = {}) => env.withSecurityRulesDisabled(async (c) => { await setDoc(doc(c.firestore(), NP(id)), { ...N('admin'), createdAt: new Date(), ...o }); });
const AL = (nid: string, role: string, o: Record<string, unknown> = {}) => ({ audience: `role:${role}`, type: 'societyNotice', title: 'Water cut', body: 'Tomorrow', complaintId: nid, by: 'admin', readBy: [], createdAt: serverTimestamp(), ...o });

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

describe('notice board rules', () => {
  it('the admin and the facility manager post; nobody else', async () => {
    await assertSucceeds(setDoc(at('admin', NP('a')), N('admin')));
    await assertSucceeds(setDoc(at('fac', NP('b')), N('fac')));
    for (const u of ['res', 'guard', 'visitor', 'pending', 'resS2']) await assertFails(setDoc(at(u, NP('c' + u)), N(u)));
  });
  it('refuses bad text, dates, audience, extra fields, someone else\'s name and a made-up time', async () => {
    const bad: Record<string, unknown>[] = [{ title: '' }, { title: 'x'.repeat(81) }, { body: '' }, { body: 'x'.repeat(601) }, { audience: 'spies' }, { startDay: '25-12-2026' }, { endDay: '2026-12-19' }, { pinned: 'yes' }, { urgent: 1 }, { extra: 1 }, { createdBy: 'fac' }, { createdByName: 'Bob' }, { createdAt: new Date(0) }];
    for (const o of bad) await assertFails(setDoc(at('admin', NP('z')), N('admin', o)));
  });
  it('everyone reads notices for all; a role-only notice is read by that role and managers only', async () => {
    await seed('all'); await seed('guards', { audience: 'guard' });
    for (const u of ['res', 'guard', 'visitor', 'admin', 'fac']) await assertSucceeds(getDoc(at(u, NP('all'))));
    for (const u of ['guard', 'admin', 'fac']) await assertSucceeds(getDoc(at(u, NP('guards'))));
    for (const u of ['res', 'visitor', 'resS2', 'pending']) await assertFails(getDoc(at(u, NP('guards'))));
    for (const u of ['resS2', 'pending']) await assertFails(getDoc(at(u, NP('all'))));
  });
  it('a resident can list with the audience filter, but not everything', async () => {
    await seed('all'); await seed('guards', { audience: 'guard' });
    const c = collection(db('res'), 'societies/s1/notices');
    await assertSucceeds(getDocs(query(c, where('audience', 'in', ['all', 'resident']))));
    await assertFails(getDocs(query(c)));
    await assertSucceeds(getDocs(query(collection(db('admin'), 'societies/s1/notices'))));
  });
  it('managers edit the text and dates only; residents cannot edit; only the admin deletes', async () => {
    await seed('a');
    await assertSucceeds(updateDoc(at('fac', NP('a')), { endDay: '2026-12-30', pinned: true }));
    await assertSucceeds(updateDoc(at('admin', NP('a')), { title: 'New' }));
    await assertFails(updateDoc(at('admin', NP('a')), { createdBy: 'fac' }));
    await assertFails(updateDoc(at('admin', NP('a')), { endDay: '2026-12-01' }));
    await assertFails(updateDoc(at('res', NP('a')), { pinned: true }));
    await assertFails(deleteDoc(at('fac', NP('a'))));
    await assertFails(deleteDoc(at('res', NP('a'))));
    await assertSucceeds(deleteDoc(at('admin', NP('a'))));
  });
  it('the phone alert is allowed only together with its notice and for the notice\'s audience', async () => {
    const d = db('admin');
    let i = 0;
    const both = (mk: (nid: string) => Record<string, unknown>, n: Record<string, unknown> = {}) => { const nid = `n${++i}`; const b = writeBatch(d); b.set(doc(d, NP(nid)), N('admin', n)); b.set(doc(d, `societies/s1/notifications/x${i}`), mk(nid)); return b.commit(); };
    await assertSucceeds(both((n) => AL(n, 'resident')));
    await assertFails(both((n) => AL(n, 'resident'), { audience: 'guard' }));
    await assertSucceeds(both((n) => AL(n, 'guard'), { audience: 'guard' }));
    await assertFails(both((n) => AL(n, 'resident', { type: 'leakAlert' })));
    await assertFails(both(() => AL('other', 'resident')));
    await assertFails(both((n) => AL(n, 'societyAdminX')));
    await assertFails(setDoc(at('admin', 'societies/s1/notifications/x2'), AL('nothing', 'resident')));
    await assertFails(setDoc(at('res', 'societies/s1/notifications/x3'), AL('n1', 'resident', { by: 'res' })));
  });
});
