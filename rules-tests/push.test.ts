import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { deleteDoc, doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

let env: RulesTestEnvironment;
const P = (o: Record<string, unknown>) => ({ name: 'X', email: 'x@example.com', phone: '9', societyId: 's1', flat: 'A-1', status: 'active', role: 'resident', ...o });
const USERS: Record<string, Record<string, unknown>> = {
  res: P({}), res2: P({}), resS2: P({ societyId: 's2' }), admin: P({ role: 'societyAdmin' }), fac: P({ role: 'facility' }), guard: P({ role: 'guard' }), acct: P({ role: 'accountant' }), pending: P({ status: 'pending' }),
};
const ctx = (u: string) => env.authenticatedContext(u, { email: `${u}@example.com` }).firestore();
const at = (u: string, path: string) => doc(ctx(u), path);
const slot = () => Math.floor(Date.now() / 600_000);
const SUB = (uid: string, role = 'resident', o: Record<string, unknown> = {}) => ({ uid, role, endpoint: 'https://fcm.googleapis.com/fcm/send/abcdefgh', p256dh: 'B'.repeat(87), auth: 'a'.repeat(22), updatedAt: serverTimestamp(), ...o });
const FIRE = (audience: string, o: Record<string, unknown> = {}) => ({ audience, type: 'fireAlert', title: 'FIRE DETECTED', body: 'The fire sensor reports fire.', complaintId: '', by: 'admin', readBy: [], createdAt: serverTimestamp(), ...o });

beforeAll(async () => { env = await initializeTestEnvironment({ projectId: 'demo-nexus-rules', firestore: { rules: readFileSync('firestore.rules', 'utf8') } }); });
afterAll(async () => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore();
    await setDoc(doc(db, 'societies/s1'), { name: 'S1' });
    await setDoc(doc(db, 'societies/s2'), { name: 'S2' });
    for (const [u, d] of Object.entries(USERS)) await setDoc(doc(db, 'users', u), d);
    await setDoc(doc(db, 'societies/s1/notifications/mine'), { audience: 'role:facility', type: 'complaintNew', title: 'T', body: '', complaintId: 'c', by: 'res', readBy: [], createdAt: new Date() });
    await setDoc(doc(db, 'societies/s1/pushSubs/res_abcdef12'), SUB('res'));
  });
});

describe('push devices (pushSubs)', () => {
  it('a person saves, updates and removes only their own device', async () => {
    await assertSucceeds(setDoc(at('res2', 'societies/s1/pushSubs/res2_abcdef12'), SUB('res2')));
    await assertSucceeds(setDoc(at('res2', 'societies/s1/pushSubs/res2_abcdef12'), SUB('res2', 'resident', { endpoint: 'https://push.example.com/other/endpoint' })));
    await assertSucceeds(deleteDoc(at('res2', 'societies/s1/pushSubs/res2_abcdef12')));
    await assertFails(setDoc(at('res2', 'societies/s1/pushSubs/res_abcdef12'), SUB('res')));
    await assertFails(deleteDoc(at('res2', 'societies/s1/pushSubs/res_abcdef12')));
  });
  it('the saved role must be your real role, and the address must be https', async () => {
    await assertFails(setDoc(at('res2', 'societies/s1/pushSubs/res2_abcdef12'), SUB('res2', 'societyAdmin')));
    await assertFails(setDoc(at('res2', 'societies/s1/pushSubs/res2_abcdef12'), SUB('res2', 'resident', { endpoint: 'http://insecure.example.com/xxxxxxxx' })));
    await assertFails(setDoc(at('res2', 'societies/s1/pushSubs/res2_abcdef12'), SUB('res2', 'resident', { extra: 1 })));
    await assertFails(setDoc(at('res2', 'societies/s1/pushSubs/res2_abcdef12'), SUB('res2', 'resident', { uid: 'res' })));
    await assertFails(setDoc(at('res2', 'societies/s1/pushSubs/res2_bad!'), SUB('res2')));
  });
  it('only active members of the same society can read them; other societies and pending people cannot', async () => {
    await assertSucceeds(getDoc(at('admin', 'societies/s1/pushSubs/res_abcdef12')));
    await assertSucceeds(getDoc(at('res2', 'societies/s1/pushSubs/res_abcdef12')));
    await assertFails(getDoc(at('resS2', 'societies/s1/pushSubs/res_abcdef12')));
    await assertFails(getDoc(at('pending', 'societies/s1/pushSubs/res_abcdef12')));
    await assertFails(setDoc(at('resS2', 'societies/s1/pushSubs/resS2_abcdef12'), SUB('resS2')));
  });
});

describe('reading back a notice you wrote', () => {
  it('the writer can, someone else outside the audience cannot', async () => {
    await assertSucceeds(getDoc(at('res', 'societies/s1/notifications/mine')));
    await assertFails(getDoc(at('res2', 'societies/s1/notifications/mine')));
    await assertFails(getDoc(at('resS2', 'societies/s1/notifications/mine')));
  });
});

describe('fire push notices', () => {
  it('staff raise one per role per 10-minute slot', async () => {
    for (const r of ['societyAdmin', 'facility', 'guard', 'resident', 'maintenance', 'accountant'])
      await assertSucceeds(setDoc(at('admin', `societies/s1/notifications/fireAlert_${r}_${slot()}`), FIRE(`role:${r}`)));
  });
  it('the guard and facility manager can too', async () => {
    await assertSucceeds(setDoc(at('guard', `societies/s1/notifications/fireAlert_resident_${slot()}`), FIRE('role:resident', { by: 'guard' })));
    await assertSucceeds(setDoc(at('fac', `societies/s1/notifications/fireAlert_guard_${slot()}`), FIRE('role:guard', { by: 'fac' })));
  });
  it('residents and accountants cannot raise it', async () => {
    await assertFails(setDoc(at('res', `societies/s1/notifications/fireAlert_resident_${slot()}`), FIRE('role:resident', { by: 'res' })));
    await assertFails(setDoc(at('acct', `societies/s1/notifications/fireAlert_resident_${slot()}`), FIRE('role:resident', { by: 'acct' })));
  });
  it('refuses a wrong id, an old slot, someone else as author, a stranger audience and a single uid audience', async () => {
    await assertFails(setDoc(at('admin', `societies/s1/notifications/fireAlert_resident_${slot() - 1}`), FIRE('role:resident')));
    await assertFails(setDoc(at('admin', `societies/s1/notifications/random_${slot()}`), FIRE('role:resident')));
    await assertFails(setDoc(at('admin', `societies/s1/notifications/fireAlert_guard_${slot()}`), FIRE('role:resident')));
    await assertFails(setDoc(at('admin', `societies/s1/notifications/fireAlert_resident_${slot()}`), FIRE('role:resident', { by: 'res' })));
    await assertFails(setDoc(at('admin', `societies/s1/notifications/fireAlert_x_${slot()}`), FIRE('role:visitor')));
    await assertFails(setDoc(at('admin', `societies/s1/notifications/fireAlert_x_${slot()}`), FIRE('uid:res')));
  });
  it('a second attempt in the same slot is refused (it is an update the rules do not allow)', async () => {
    const p = `societies/s1/notifications/fireAlert_resident_${slot()}`;
    await assertSucceeds(setDoc(at('admin', p), FIRE('role:resident')));
    await assertFails(setDoc(at('admin', p), FIRE('role:resident')));
  });
  it('another society\'s staff cannot raise it here', async () => {
    await assertFails(setDoc(at('resS2', `societies/s1/notifications/fireAlert_resident_${slot()}`), FIRE('role:resident', { by: 'resS2' })));
  });
});
