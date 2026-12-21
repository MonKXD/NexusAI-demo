import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { deleteDoc, doc, getDoc, increment, serverTimestamp, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

let env: RulesTestEnvironment;
const P = (o: Record<string, unknown>) => ({ name: 'X', email: 'x@example.com', phone: '9', societyId: 's1', flat: 'A-1', status: 'active', role: 'resident', ...o });
const USERS: Record<string, Record<string, unknown>> = {
  res: P({ name: 'Asha' }), res2: P({ name: 'Ben', flat: 'B-2' }), res3: P({ name: 'Cy', flat: 'C-3' }), resS2: P({ societyId: 's2' }), admin: P({ role: 'societyAdmin', name: 'Ada' }),
  fac: P({ role: 'facility', name: 'Fay' }), guard: P({ role: 'guard', name: 'Gus' }), visitor: P({ role: 'visitor' }), pending: P({ status: 'pending' }),
};
const db = (u: string) => env.authenticatedContext(u, { email: `${u}@example.com` }).firestore();
const EV = (id = 'e1') => `societies/s1/events/${id}`;
const RS = (id: string, u: string) => `societies/s1/eventRsvps/${id}_${u}`;
const E = (u: string, o: Record<string, unknown> = {}) => ({ title: 'Diwali', description: 'Sweets', place: 'Clubhouse', type: 'festival', day: '2026-12-25', start: '18:00', end: '20:00', limit: 0, goingCount: 0, createdBy: u, createdByName: USERS[u].name, createdAt: serverTimestamp(), ...o });
const seed = (o: Record<string, unknown> = {}, id = 'e1') => env.withSecurityRulesDisabled(async (c) => { await setDoc(doc(c.firestore(), EV(id)), { ...E('admin'), createdAt: new Date(), ...o }); });
const go = (u: string, id = 'e1') => { const d = db(u); const b = writeBatch(d); b.set(doc(d, RS(id, u)), { eventId: id, uid: u, name: USERS[u].name, flat: USERS[u].flat, at: serverTimestamp() }); b.update(doc(d, EV(id)), { goingCount: increment(1) }); return b.commit(); };
const leave = (u: string, id = 'e1') => { const d = db(u); const b = writeBatch(d); b.delete(doc(d, RS(id, u))); b.update(doc(d, EV(id)), { goingCount: increment(-1) }); return b.commit(); };
const AL = (eid: string, role: string, o: Record<string, unknown> = {}) => ({ audience: `role:${role}`, type: 'eventNew', title: 'New event', body: 'x', complaintId: eid, by: 'admin', readBy: [], createdAt: serverTimestamp(), ...o });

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

describe('events', () => {
  it('the admin and facility manager create; nobody else', async () => {
    await assertSucceeds(setDoc(doc(db('admin'), EV('a')), E('admin')));
    await assertSucceeds(setDoc(doc(db('fac'), EV('b')), E('fac')));
    for (const u of ['res', 'guard', 'visitor', 'pending', 'resS2']) await assertFails(setDoc(doc(db(u), EV('c' + u)), E(u)));
  });
  it('refuses bad data, a starting count, extra fields and made-up names or times', async () => {
    const bad: Record<string, unknown>[] = [{ title: '' }, { type: 'x' }, { day: '25-12-2026' }, { start: '25:00' }, { end: '17:00' }, { limit: -1 }, { limit: 1001 }, { limit: '5' }, { goingCount: 5 }, { extra: 1 }, { createdBy: 'fac' }, { createdAt: new Date(0) }, { place: 'x'.repeat(81) }, { description: 'x'.repeat(601) }];
    for (const o of bad) await assertFails(setDoc(doc(db('admin'), EV('z')), E('admin', o)));
  });
  it('every active member reads, visitors included; other societies and pending people do not', async () => {
    await seed();
    for (const u of ['res', 'guard', 'visitor', 'admin', 'fac']) await assertSucceeds(getDoc(doc(db(u), EV())));
    for (const u of ['resS2', 'pending']) await assertFails(getDoc(doc(db(u), EV())));
  });
  it('managers edit details but never the count; residents cannot edit; only the admin deletes', async () => {
    await seed();
    await assertSucceeds(updateDoc(doc(db('fac'), EV()), { place: 'Hall', limit: 20 }));
    await assertFails(updateDoc(doc(db('admin'), EV()), { goingCount: 9 }));
    await assertFails(updateDoc(doc(db('admin'), EV()), { createdBy: 'fac' }));
    await assertFails(updateDoc(doc(db('res'), EV()), { place: 'Mine' }));
    await assertFails(deleteDoc(doc(db('fac'), EV())));
    await assertSucceeds(deleteDoc(doc(db('admin'), EV())));
  });
  it('going and leaving move the count by exactly one', async () => {
    await seed();
    await assertSucceeds(go('res'));
    await assertSucceeds(go('res2'));
    await assertSucceeds(leave('res'));
  });
  it('a reply that does not match the count is refused', async () => {
    await seed();
    const d = db('res');
    const jump = writeBatch(d); jump.set(doc(d, RS('e1', 'res')), { eventId: 'e1', uid: 'res', name: 'Asha', flat: 'A-1', at: serverTimestamp() }); jump.update(doc(d, EV()), { goingCount: increment(2) });
    await assertFails(jump.commit());
    const lone = writeBatch(d); lone.set(doc(d, RS('e1', 'res')), { eventId: 'e1', uid: 'res', name: 'Asha', flat: 'A-1', at: serverTimestamp() });
    await assertFails(lone.commit());
    await assertFails(updateDoc(doc(d, EV()), { goingCount: increment(1) }));
    await assertFails(updateDoc(doc(d, EV()), { goingCount: increment(-1) }));
  });
  it('a limited event cannot be overbooked; leaving frees a place', async () => {
    await seed({ limit: 2 });
    await assertSucceeds(go('res'));
    await assertSucceeds(go('res2'));
    await assertFails(go('res3'));
    await assertSucceeds(leave('res'));
    await assertSucceeds(go('res3'));
  });
  it('visitors, other societies, a wrong name and someone else\'s reply are refused', async () => {
    await seed();
    await assertFails(go('visitor'));
    await assertFails(go('resS2'));
    const d = db('res');
    const b = writeBatch(d); b.set(doc(d, RS('e1', 'res')), { eventId: 'e1', uid: 'res', name: 'Someone', flat: 'A-1', at: serverTimestamp() }); b.update(doc(d, EV()), { goingCount: increment(1) });
    await assertFails(b.commit());
    await assertSucceeds(go('res2'));
    await assertFails(leave('res'));
    const x = writeBatch(d); x.delete(doc(d, RS('e1', 'res2'))); x.update(doc(d, EV()), { goingCount: increment(-1) });
    await assertFails(x.commit());
  });
  it('a resident reads only their own reply; managers read all', async () => {
    await seed(); await go('res'); await go('res2');
    await assertSucceeds(getDoc(doc(db('res'), RS('e1', 'res'))));
    await assertFails(getDoc(doc(db('res'), RS('e1', 'res2'))));
    for (const u of ['admin', 'fac']) await assertSucceeds(getDoc(doc(db(u), RS('e1', 'res2'))));
    await assertFails(getDoc(doc(db('guard'), RS('e1', 'res2'))));
  });
  it('the phone alert only comes with its event, from its author, to non-visitor roles', async () => {
    const d = db('admin');
    let i = 0;
    const both = (mk: (id: string) => Record<string, unknown>) => { const id = `n${++i}`; const b = writeBatch(d); b.set(doc(d, EV(id)), E('admin')); b.set(doc(d, `societies/s1/notifications/x${i}`), mk(id)); return b.commit(); };
    await assertSucceeds(both((id) => AL(id, 'resident')));
    await assertFails(both((id) => AL(id, 'visitor')));
    await assertFails(both((id) => AL(id, 'resident', { type: 'leakAlert' })));
    await assertFails(both(() => AL('other', 'resident')));
    await assertFails(setDoc(doc(db('res'), 'societies/s1/notifications/y1'), AL('n1', 'resident', { by: 'res' })));
  });
});
