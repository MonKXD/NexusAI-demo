import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { deleteDoc, doc, getDoc, getDocs, collection, serverTimestamp, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

let env: RulesTestEnvironment;
const P = (o: Record<string, unknown>) => ({ name: 'X', email: 'x@example.com', phone: '9', societyId: 's1', flat: 'A-1', status: 'active', role: 'resident', ...o });
const USERS: Record<string, Record<string, unknown>> = {
  res: P({ name: 'Asha' }), res2: P({ name: 'Ben', flat: 'B-2' }), resS2: P({ societyId: 's2' }), admin: P({ role: 'societyAdmin', name: 'Adm' }), guard: P({ role: 'guard', name: 'Gita' }),
  fac: P({ role: 'facility', name: 'Fay' }), acct: P({ role: 'accountant' }), visitor: P({ role: 'visitor' }), pending: P({ status: 'pending' }),
};
const dbOf = (u: string) => env.authenticatedContext(u, { email: `${u}@example.com` }).firestore();
const PH = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ';
const lp = (id = 'l1') => `societies/s1/lostFound/${id}`;
const base = (o: Record<string, unknown> = {}) => ({
  kind: 'lost', title: 'Blue umbrella', description: 'Near the lift', place: 'Lobby', date: '2030-01-05', keptAt: '', photo: '', status: 'open', createdBy: 'res', createdByName: 'Asha',
  createdAt: serverTimestamp(), closedAt: null, closedBy: '', ...o,
});
const seed = (id: string, o: Record<string, unknown> = {}) => env.withSecurityRulesDisabled(async (c) => { await setDoc(doc(c.firestore(), lp(id)), { ...base(), createdAt: new Date(), ...o }); });
const notice = (o: Record<string, unknown> = {}) => ({ audience: 'role:resident', type: 'lostFoundNew', title: 'Lost: Blue umbrella', body: 'Posted', complaintId: 'l1', by: 'res', readBy: [], createdAt: serverTimestamp(), ...o });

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

describe('lost and found: posting', () => {
  it('a resident, the guard and the admin can post; with or without a photo; found items may say where they are kept', async () => {
    await assertSucceeds(setDoc(doc(dbOf('res'), lp('a')), base()));
    await assertSucceeds(setDoc(doc(dbOf('res'), lp('b')), base({ photo: PH, date: '' })));
    await assertSucceeds(setDoc(doc(dbOf('guard'), lp('c')), base({ kind: 'found', keptAt: 'Guard room', createdBy: 'guard', createdByName: 'Gita' })));
    await assertSucceeds(setDoc(doc(dbOf('admin'), lp('d')), base({ createdBy: 'admin', createdByName: 'Adm' })));
  });
  it('facility, accountant, visitors, pending people and other societies cannot post', async () => {
    for (const u of ['fac', 'acct', 'visitor', 'pending', 'resS2']) await assertFails(setDoc(doc(dbOf(u), lp('x')), base({ createdBy: u, createdByName: USERS[u].name as string })));
  });
  it('refuses a post made for someone else, a wrong name, a time not from the server, or a post that starts closed', async () => {
    await assertFails(setDoc(doc(dbOf('res'), lp('a')), base({ createdBy: 'res2' })));
    await assertFails(setDoc(doc(dbOf('res'), lp('a')), base({ createdByName: 'Other' })));
    await assertFails(setDoc(doc(dbOf('res'), lp('a')), base({ createdAt: new Date() })));
    await assertFails(setDoc(doc(dbOf('res'), lp('a')), base({ status: 'returned' })));
    await assertFails(setDoc(doc(dbOf('res'), lp('a')), base({ closedAt: new Date(), closedBy: 'x' })));
  });
  it('refuses bad kinds, long or empty text, bad dates, kept-at on a lost item, bad photos and extra fields', async () => {
    const bad: Record<string, unknown>[] = [{ kind: 'stolen' }, { title: '' }, { title: 'x'.repeat(61) }, { description: 'x'.repeat(301) }, { place: 'x'.repeat(61) }, { date: '2030-13-01' }, { date: 'soon' },
      { keptAt: 'Guard room' }, { kind: 'found', keptAt: 'x'.repeat(41) }, { photo: 'http://evil/x.jpg' }, { photo: 'data:image/jpeg;base64,' + 'A'.repeat(40001) }, { extra: 1 }];
    for (const o of bad) await assertFails(setDoc(doc(dbOf('res'), lp('z')), base(o)));
  });
});

describe('lost and found: reading', () => {
  it('members except visitors read the board; other societies and visitors do not', async () => {
    await seed('a');
    for (const u of ['res', 'res2', 'guard', 'admin', 'fac', 'acct']) await assertSucceeds(getDoc(doc(dbOf(u), lp('a'))));
    for (const u of ['visitor', 'resS2', 'pending']) await assertFails(getDoc(doc(dbOf(u), lp('a'))));
    await assertSucceeds(getDocs(collection(dbOf('res2'), 'societies/s1/lostFound')));
  });
});

describe('lost and found: closing and removing', () => {
  it('the poster, the guard and the admin mark an item returned; nobody else', async () => {
    const close = (u: string) => ({ status: 'returned', closedAt: serverTimestamp(), closedBy: USERS[u].name as string });
    await seed('a'); await seed('b'); await seed('c');
    await assertSucceeds(updateDoc(doc(dbOf('res'), lp('a')), close('res')));
    await assertSucceeds(updateDoc(doc(dbOf('guard'), lp('b')), close('guard')));
    await assertSucceeds(updateDoc(doc(dbOf('admin'), lp('c')), close('admin')));
    await seed('d');
    for (const u of ['res2', 'fac', 'acct', 'visitor', 'resS2']) await assertFails(updateDoc(doc(dbOf(u), lp('d')), close(u)));
  });
  it('closing changes only the status, time and name, and cannot be undone or edited', async () => {
    await seed('a');
    await assertFails(updateDoc(doc(dbOf('res'), lp('a')), { status: 'returned', closedAt: serverTimestamp(), closedBy: 'Asha', title: 'Changed' }));
    await assertFails(updateDoc(doc(dbOf('res'), lp('a')), { status: 'returned', closedAt: new Date(), closedBy: 'Asha' }));
    await assertFails(updateDoc(doc(dbOf('res'), lp('a')), { status: 'returned', closedAt: serverTimestamp(), closedBy: 'Someone else' }));
    await assertFails(updateDoc(doc(dbOf('res'), lp('a')), { title: 'Edited' }));
    await seed('r', { status: 'returned', closedAt: new Date(), closedBy: 'Asha' });
    await assertFails(updateDoc(doc(dbOf('res'), lp('r')), { status: 'open', closedAt: null, closedBy: '' }));
  });
  it('the poster and the admin remove a post; others cannot', async () => {
    await seed('a'); await seed('b'); await seed('c');
    await assertFails(deleteDoc(doc(dbOf('res2'), lp('a'))));
    await assertFails(deleteDoc(doc(dbOf('guard'), lp('a'))));
    await assertSucceeds(deleteDoc(doc(dbOf('res'), lp('a'))));
    await assertSucceeds(deleteDoc(doc(dbOf('admin'), lp('b'))));
  });
});

describe('lost and found: alerts', () => {
  it('a new post may tell all residents, in the same write as the post', async () => {
    const d = dbOf('res'); const b = writeBatch(d);
    b.set(doc(d, lp('l1')), base()); b.set(doc(d, 'societies/s1/notifications/n1'), notice());
    await assertSucceeds(b.commit());
  });
  it('refuses a new-post alert with no post, someone else\'s post, a wrong audience or the wrong sender', async () => {
    await assertFails(setDoc(doc(dbOf('res'), 'societies/s1/notifications/n1'), notice()));
    await seed('l1', { createdBy: 'res2' });
    await assertFails(setDoc(doc(dbOf('res'), 'societies/s1/notifications/n2'), notice()));
    const d = dbOf('res'); const b = writeBatch(d);
    b.set(doc(d, lp('l2')), base()); b.set(doc(d, 'societies/s1/notifications/n3'), notice({ complaintId: 'l2', audience: 'role:guard' }));
    await assertFails(b.commit());
    const d2 = dbOf('res'); const b2 = writeBatch(d2);
    b2.set(doc(d2, lp('l3')), base()); b2.set(doc(d2, 'societies/s1/notifications/n4'), notice({ complaintId: 'l3', by: 'res2' }));
    await assertFails(b2.commit());
    await assertFails(setDoc(doc(dbOf('fac'), 'societies/s1/notifications/n5'), notice({ by: 'fac' })));
  });
  it('when someone else closes a post, the poster may be told, and only the poster', async () => {
    await seed('l1');
    const g = dbOf('guard'); const b = writeBatch(g);
    b.update(doc(g, lp('l1')), { status: 'returned', closedAt: serverTimestamp(), closedBy: 'Gita' });
    b.set(doc(g, 'societies/s1/notifications/n1'), notice({ type: 'lostFoundReturned', audience: 'uid:res', by: 'guard' }));
    await assertSucceeds(b.commit());
    await seed('l2');
    const g2 = dbOf('guard'); const b2 = writeBatch(g2);
    b2.update(doc(g2, lp('l2')), { status: 'returned', closedAt: serverTimestamp(), closedBy: 'Gita' });
    b2.set(doc(g2, 'societies/s1/notifications/n2'), notice({ type: 'lostFoundReturned', audience: 'uid:res2', complaintId: 'l2', by: 'guard' }));
    await assertFails(b2.commit());
  });
  it('the poster closing their own post cannot send a returned alert (nobody to tell)', async () => {
    await seed('l1');
    const d = dbOf('res'); const b = writeBatch(d);
    b.update(doc(d, lp('l1')), { status: 'returned', closedAt: serverTimestamp(), closedBy: 'Asha' });
    b.set(doc(d, 'societies/s1/notifications/n1'), notice({ type: 'lostFoundReturned', audience: 'uid:res' }));
    await assertFails(b.commit());
  });
});
