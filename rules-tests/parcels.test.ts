import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

let env: RulesTestEnvironment;
const P = (o: Record<string, unknown>) => ({ name: 'X', email: 'x@example.com', phone: '9', societyId: 's1', flat: 'A-1', status: 'active', role: 'resident', ...o });
const USERS: Record<string, Record<string, unknown>> = {
  res: P({ name: 'Asha' }), res2: P({ name: 'Ben', flat: 'B-2' }), resS2: P({ societyId: 's2' }), admin: P({ role: 'societyAdmin', name: 'Adm' }), guard: P({ role: 'guard', name: 'Gita' }),
  guardS2: P({ role: 'guard', societyId: 's2' }), fac: P({ role: 'facility' }), acct: P({ role: 'accountant' }), visitor: P({ role: 'visitor' }),
};
const dbOf = (u: string) => env.authenticatedContext(u, { email: `${u}@example.com` }).firestore();
const PH = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ';
const pp = (id = 'p1') => `societies/s1/parcels/${id}`;
const base = (o: Record<string, unknown> = {}) => ({
  flat: 'A-1', ownerUid: 'res', ownerName: 'Asha', courier: 'Amazon', note: '', shelf: 'S3', photo: '', status: 'waiting', createdBy: 'guard', createdByName: 'Gita',
  createdAt: serverTimestamp(), receivedAt: serverTimestamp(), collectedAt: null, collectedBy: '', ...o,
});
const expected = (o: Record<string, unknown> = {}) => base({ status: 'expected', receivedAt: null, shelf: '', createdBy: 'res', createdByName: 'Asha', ...o });
const seed = (id: string, o: Record<string, unknown>) => env.withSecurityRulesDisabled(async (c) => { await setDoc(doc(c.firestore(), pp(id)), { ...base(), createdAt: new Date(), receivedAt: new Date(), ...o }); });
const notice = (o: Record<string, unknown> = {}) => ({ audience: 'uid:res', type: 'parcelArrived', title: 'Parcel for A-1', body: 'Amazon', complaintId: 'p1', by: 'guard', readBy: [], createdAt: serverTimestamp(), ...o });

beforeAll(async () => { env = await initializeTestEnvironment({ projectId: 'demo-nexus-rules', firestore: { rules: readFileSync('firestore.rules', 'utf8') } }); });
afterAll(async () => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => {
    const d = c.firestore();
    await setDoc(doc(d, 'societies/s1'), { name: 'S1' });
    await setDoc(doc(d, 'societies/s2'), { name: 'S2' });
    for (const [u, x] of Object.entries(USERS)) await setDoc(doc(d, 'users', u), x);
    await setDoc(doc(d, 'societies/s1/directory/res'), { name: 'Asha', flat: 'A-1', role: 'resident' });
    await setDoc(doc(d, 'societies/s1/directory/res2'), { name: 'Ben', flat: 'B-2', role: 'resident' });
    await setDoc(doc(d, 'societies/s1/directory/guard'), { name: 'Gita', flat: '', role: 'guard' });
  });
});

describe('parcels: logging', () => {
  it('the guard logs a waiting parcel for a resident of that flat, with or without a photo', async () => {
    await assertSucceeds(setDoc(doc(dbOf('guard'), pp('a')), base()));
    await assertSucceeds(setDoc(doc(dbOf('guard'), pp('b')), base({ photo: PH })));
  });
  it('the guard cannot log for a non-resident, the wrong flat or name, or in another role\'s name', async () => {
    const g = dbOf('guard');
    await assertFails(setDoc(doc(g, pp('a')), base({ ownerUid: 'guard', ownerName: 'Gita' })));
    await assertFails(setDoc(doc(g, pp('b')), base({ flat: 'B-2' })));
    await assertFails(setDoc(doc(g, pp('c')), base({ ownerName: 'Someone' })));
    await assertFails(setDoc(doc(g, pp('d')), base({ ownerUid: 'nobody' })));
    await assertFails(setDoc(doc(g, pp('e')), base({ createdBy: 'res' })));
  });
  it('is refused for bad content: empty courier, long text, bad photo, extra fields, faked times or status', async () => {
    const g = dbOf('guard');
    for (const [i, o] of [{ courier: '' }, { courier: 'x'.repeat(61) }, { note: 'x'.repeat(201) }, { shelf: 'x'.repeat(21) }, { photo: 'data:image/png;base64,AAAA' }, { photo: 'data:image/jpeg;base64,' + 'A'.repeat(40000) },
      { extra: 1 }, { createdAt: new Date() }, { receivedAt: new Date() }, { status: 'collected' }, { collectedAt: new Date() }, { collectedBy: 'x' }].entries()) await assertFails(setDoc(doc(g, pp('x' + i)), base(o)));
  });
  it('the resident pre-registers a parcel for their own flat only, with no shelf or photo', async () => {
    const r = dbOf('res');
    await assertSucceeds(setDoc(doc(r, pp('a')), expected()));
    await assertFails(setDoc(doc(r, pp('b')), expected({ ownerUid: 'res2', ownerName: 'Ben', flat: 'B-2' })));
    await assertFails(setDoc(doc(r, pp('c')), expected({ flat: 'B-2' })));
    await assertFails(setDoc(doc(r, pp('d')), expected({ shelf: 'S1' })));
    await assertFails(setDoc(doc(r, pp('e')), expected({ photo: PH })));
    await assertFails(setDoc(doc(r, pp('f')), base({ createdBy: 'res', createdByName: 'Asha' }))); // a resident cannot make a waiting one
  });
  it('other roles and other societies cannot create', async () => {
    for (const u of ['admin', 'fac', 'acct', 'visitor', 'guardS2', 'resS2']) await assertFails(setDoc(doc(dbOf(u), pp(u)), base({ createdBy: u })));
  });
});

describe('parcels: receiving and collecting', () => {
  it('the guard receives an expected parcel (shelf, photo) and tells the resident in the same write', async () => {
    await seed('p1', { status: 'expected', receivedAt: null, shelf: '', createdBy: 'res', createdByName: 'Asha' });
    const g = dbOf('guard'); const b = writeBatch(g);
    b.update(doc(g, pp('p1')), { status: 'waiting', shelf: 'S2', photo: PH, receivedAt: serverTimestamp() });
    b.set(doc(g, 'societies/s1/notifications/n1'), notice());
    await assertSucceeds(b.commit());
  });
  it('the guard cannot change anything else when receiving, or receive a parcel that is not expected', async () => {
    await seed('p1', { status: 'expected', receivedAt: null, shelf: '', createdBy: 'res', createdByName: 'Asha' });
    await assertFails(updateDoc(doc(dbOf('guard'), pp('p1')), { status: 'waiting', courier: 'Other', receivedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(dbOf('guard'), pp('p1')), { status: 'collected', receivedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(dbOf('guard'), pp('p1')), { status: 'waiting', receivedAt: new Date() }));
    await seed('p2', {});
    await assertFails(updateDoc(doc(dbOf('guard'), pp('p2')), { status: 'waiting', shelf: 'S9', receivedAt: serverTimestamp() }));
  });
  it('the owner marks a waiting parcel collected with their name and the server time', async () => {
    await seed('p1', {});
    await assertSucceeds(updateDoc(doc(dbOf('res'), pp('p1')), { status: 'collected', collectedAt: serverTimestamp(), collectedBy: 'Asha' }));
  });
  it('collecting is refused for others, with a wrong name or time, other fields, or an expected parcel', async () => {
    await seed('p1', {});
    await assertFails(updateDoc(doc(dbOf('res2'), pp('p1')), { status: 'collected', collectedAt: serverTimestamp(), collectedBy: 'Ben' }));
    await assertFails(updateDoc(doc(dbOf('guard'), pp('p1')), { status: 'collected', collectedAt: serverTimestamp(), collectedBy: 'Gita' }));
    await assertFails(updateDoc(doc(dbOf('res'), pp('p1')), { status: 'collected', collectedAt: serverTimestamp(), collectedBy: 'Someone' }));
    await assertFails(updateDoc(doc(dbOf('res'), pp('p1')), { status: 'collected', collectedAt: new Date(), collectedBy: 'Asha' }));
    await assertFails(updateDoc(doc(dbOf('res'), pp('p1')), { status: 'collected', collectedAt: serverTimestamp(), collectedBy: 'Asha', courier: 'x' }));
    await seed('p2', { status: 'expected', receivedAt: null, shelf: '' });
    await assertFails(updateDoc(doc(dbOf('res'), pp('p2')), { status: 'collected', collectedAt: serverTimestamp(), collectedBy: 'Asha' }));
  });
  it('a collected parcel cannot be changed again', async () => {
    await seed('p1', { status: 'collected', collectedAt: new Date(), collectedBy: 'Asha' });
    await assertFails(updateDoc(doc(dbOf('res'), pp('p1')), { status: 'waiting' }));
    await assertFails(updateDoc(doc(dbOf('res'), pp('p1')), { status: 'collected', collectedAt: serverTimestamp(), collectedBy: 'Asha' }));
  });
  it('only the owner can delete, and only an expected parcel', async () => {
    await seed('p1', { status: 'expected', receivedAt: null, shelf: '' }); await seed('p2', {});
    await assertFails(deleteDoc(doc(dbOf('res2'), pp('p1')))); await assertFails(deleteDoc(doc(dbOf('guard'), pp('p1'))));
    await assertFails(deleteDoc(doc(dbOf('res'), pp('p2'))));
    await assertSucceeds(deleteDoc(doc(dbOf('res'), pp('p1'))));
  });
});

describe('parcels: reading and the alert', () => {
  it('the owner, guard, admin and facility manager read; other residents, accountants, visitors and other societies do not', async () => {
    await seed('p1', {});
    for (const u of ['res', 'guard', 'admin', 'fac']) await assertSucceeds(getDoc(doc(dbOf(u), pp('p1'))));
    for (const u of ['res2', 'acct', 'visitor', 'guardS2', 'resS2']) await assertFails(getDoc(doc(dbOf(u), pp('p1'))));
  });
  it('a resident lists only their own; listing everything is refused', async () => {
    await seed('p1', {}); await seed('p2', { ownerUid: 'res2', ownerName: 'Ben', flat: 'B-2' });
    await assertSucceeds(getDocs(query(collection(dbOf('res'), 'societies/s1/parcels'), where('ownerUid', '==', 'res'))));
    await assertFails(getDocs(collection(dbOf('res'), 'societies/s1/parcels')));
    await assertSucceeds(getDocs(collection(dbOf('guard'), 'societies/s1/parcels')));
  });
  it('the alert is allowed only with a waiting parcel in the same write, to its owner, from the guard', async () => {
    const g = dbOf('guard');
    let b = writeBatch(g); b.set(doc(g, pp('p1')), base()); b.set(doc(g, 'societies/s1/notifications/n1'), notice());
    await assertSucceeds(b.commit());
    await assertFails(setDoc(doc(g, 'societies/s1/notifications/n2'), notice({ complaintId: 'nope' })));
    b = writeBatch(g); b.set(doc(g, pp('p3')), base()); b.set(doc(g, 'societies/s1/notifications/n3'), notice({ audience: 'uid:res2', complaintId: 'p3' }));
    await assertFails(b.commit());
    await assertFails(setDoc(doc(dbOf('res'), 'societies/s1/notifications/n4'), notice({ by: 'res' })));
  });
});
