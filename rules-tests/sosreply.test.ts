import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { deleteDoc, doc, getDoc, serverTimestamp, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

let env: RulesTestEnvironment;
const P = (o: Record<string, unknown>) => ({ name: 'X', email: 'x@example.com', phone: '9', societyId: 's1', flat: 'A-1', status: 'active', role: 'resident', ...o });
const USERS: Record<string, Record<string, unknown>> = {
  res: P({ name: 'Asha' }), res2: P({ name: 'Ben' }), resS2: P({ societyId: 's2' }), admin: P({ role: 'societyAdmin', name: 'Ada' }), guard: P({ role: 'guard', name: 'Gita' }),
  guard2: P({ role: 'guard', name: 'Gus' }), fac: P({ role: 'facility', name: 'Fay' }), visitor: P({ role: 'visitor' }), acc: P({ role: 'accountant' }), guardS2: P({ role: 'guard', societyId: 's2' }),
};
const at = (u: string, path: string) => doc(env.authenticatedContext(u, { email: `${u}@example.com` }).firestore(), path);
const dbOf = (u: string) => env.authenticatedContext(u, { email: `${u}@example.com` }).firestore();
const slot = () => Math.floor(Date.now() / 120000);
const RP = (sender: string, s: number, who: string) => `societies/s1/sosReplies/${sender}_${s}_${who}`;
const NP = (id: string) => `societies/s1/notifications/${id}`;
const reply = (who: string, o: Record<string, unknown> = {}) => ({ senderUid: 'res', slot: slot(), responderUid: who, responderName: USERS[who].name, responderRole: USERS[who].role, status: 'onit', createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...o });
const seedSos = (role = 'guard', sender = 'res', s = slot()) => env.withSecurityRulesDisabled(async (c) => { await setDoc(doc(c.firestore(), NP(`sos_${role}_${sender}_${s}`)), { audience: `role:${role}`, type: 'sosAlert', title: 'SOS', body: 'b', complaintId: '', by: sender, readBy: [], createdAt: new Date() }); });
const seedReply = (who: string, o: Record<string, unknown> = {}) => env.withSecurityRulesDisabled(async (c) => { await setDoc(doc(c.firestore(), RP('res', slot(), who)), { ...reply(who), createdAt: new Date(), updatedAt: new Date(), ...o }); });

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

describe('SOS replies', () => {
  it('a guard, facility manager and admin can say they are on an SOS that reached their role', async () => {
    for (const [u, role] of [['guard', 'guard'], ['fac', 'facility'], ['admin', 'societyAdmin']]) {
      await seedSos(role);
      await assertSucceeds(setDoc(at(u, RP('res', slot(), u)), reply(u)));
    }
  });
  it('is refused when no SOS reached that role, or for another slot', async () => {
    await seedSos('facility'); // the guard role was not told
    await assertFails(setDoc(at('guard', RP('res', slot(), 'guard')), reply('guard')));
    await seedSos('guard');
    await assertFails(setDoc(at('guard', RP('res', slot() - 1, 'guard')), reply('guard', { slot: slot() - 1 })));
    await assertFails(setDoc(at('guard', RP('res', slot() + 5, 'guard')), reply('guard', { slot: slot() + 5 })));
  });
  it('is refused for residents, visitors, accountants, other societies and pending people', async () => {
    await seedSos('guard');
    for (const u of ['res2', 'visitor', 'acc', 'guardS2', 'resS2']) await assertFails(setDoc(at(u, RP('res', slot(), u)), reply(u, { responderRole: 'guard' })));
  });
  it('cannot speak for someone else, change role or name, or start as resolved', async () => {
    await seedSos('guard');
    await assertFails(setDoc(at('guard', RP('res', slot(), 'guard2')), reply('guard2')));
    await assertFails(setDoc(at('guard', RP('res', slot(), 'guard')), reply('guard', { responderRole: 'societyAdmin' })));
    await assertFails(setDoc(at('guard', RP('res', slot(), 'guard')), reply('guard', { responderName: 'Someone else' })));
    await assertFails(setDoc(at('guard', RP('res', slot(), 'guard')), reply('guard', { status: 'resolved' })));
    await assertFails(setDoc(at('guard', RP('res', slot(), 'guard')), reply('guard', { createdAt: new Date(0) })));
    await assertFails(setDoc(at('guard', RP('res', slot(), 'guard')), reply('guard', { extra: 1 })));
  });
  it('the person who pressed SOS and the responders read; others do not', async () => {
    await seedReply('guard');
    await assertSucceeds(getDoc(at('res', RP('res', slot(), 'guard'))));
    await assertSucceeds(getDoc(at('guard2', RP('res', slot(), 'guard'))));
    await assertSucceeds(getDoc(at('admin', RP('res', slot(), 'guard'))));
    for (const u of ['res2', 'visitor', 'acc', 'guardS2']) await assertFails(getDoc(at(u, RP('res', slot(), 'guard'))));
  });
  it('only the responder marks it resolved, takes it back, and only status and time can change', async () => {
    await seedReply('guard');
    await assertFails(updateDoc(at('guard2', RP('res', slot(), 'guard')), { status: 'resolved', updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(at('res', RP('res', slot(), 'guard')), { status: 'resolved', updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(at('guard', RP('res', slot(), 'guard')), { status: 'weird', updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(at('guard', RP('res', slot(), 'guard')), { responderName: 'Z', updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(at('guard', RP('res', slot(), 'guard')), { status: 'resolved', updatedAt: new Date(0) }));
    await assertSucceeds(updateDoc(at('guard', RP('res', slot(), 'guard')), { status: 'resolved', updatedAt: serverTimestamp() }));
    await assertFails(deleteDoc(at('guard2', RP('res', slot(), 'guard'))));
    await assertFails(deleteDoc(at('res', RP('res', slot(), 'guard'))));
    await assertSucceeds(deleteDoc(at('guard', RP('res', slot(), 'guard'))));
  });
  it('the notice to the sender must come with the reply and point at the sender', async () => {
    await seedSos('guard');
    const n = (o: Record<string, unknown> = {}) => ({ audience: 'uid:res', type: 'sosReply', title: 'Gita is on it', body: 'on the way', complaintId: `res_${slot()}_guard`, by: 'guard', readBy: [], createdAt: serverTimestamp(), ...o });
    const id = `sosreply_res_${slot()}_guard`;
    const g1 = dbOf('guard'); const ok = writeBatch(g1); ok.set(doc(g1, RP('res', slot(), 'guard')), reply('guard')); ok.set(doc(g1, NP(id)), n());
    await assertSucceeds(ok.commit());
    await env.clearFirestore();
    await env.withSecurityRulesDisabled(async (c) => { for (const [u, x] of Object.entries(USERS)) await setDoc(doc(c.firestore(), 'users', u), x); await setDoc(doc(c.firestore(), 'societies/s1'), { name: 'S1' }); });
    await seedSos('guard');
    const g2 = dbOf('guard'); const alone = writeBatch(g2); alone.set(doc(g2, NP(id)), n());
    await assertFails(alone.commit());
    const g3 = dbOf('guard'); const wrong = writeBatch(g3); wrong.set(doc(g3, RP('res', slot(), 'guard')), reply('guard')); wrong.set(doc(g3, NP(id)), n({ audience: 'uid:res2' }));
    await assertFails(wrong.commit());
    const r2 = dbOf('res2'); const resident = writeBatch(r2); resident.set(doc(r2, NP(id)), n({ by: 'res2' }));
    await assertFails(resident.commit());
  });
  it('the guard and facility manager may record the audit row; a resident may not', async () => {
    const row = (u: string) => ({ actor: u, societyId: 's1', action: 'sos-reply', detail: 'x', at: serverTimestamp() });
    for (const u of ['guard', 'fac', 'admin']) await assertSucceeds(setDoc(doc(at(u, 'auditLog/x').firestore, 'auditLog', `a_${u}`), row(u)));
    await assertFails(setDoc(doc(at('res', 'auditLog/x').firestore, 'auditLog', 'a_res'), row('res')));
    await assertFails(setDoc(doc(at('guardS2', 'auditLog/x').firestore, 'auditLog', 'a_g2'), row('guardS2')));
  });
});
