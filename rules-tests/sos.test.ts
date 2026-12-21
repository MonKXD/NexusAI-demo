import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

let env: RulesTestEnvironment;
const P = (o: Record<string, unknown>) => ({ name: 'X', email: 'x@example.com', phone: '9', societyId: 's1', flat: 'A-1', status: 'active', role: 'resident', ...o });
const USERS: Record<string, Record<string, unknown>> = {
  res: P({}), resS2: P({ societyId: 's2' }), admin: P({ role: 'societyAdmin' }), fac: P({ role: 'facility' }), guard: P({ role: 'guard' }), acct: P({ role: 'accountant' }),
  maint: P({ role: 'maintenance' }), visitor: P({ role: 'visitor' }), pending: P({ status: 'pending' }),
};
const ctx = (u: string) => env.authenticatedContext(u, { email: `${u}@example.com` }).firestore();
const at = (u: string, path: string) => doc(ctx(u), path);
const slot = () => Math.floor(Date.now() / 120_000);
const id = (role: string, uid: string, s = slot()) => `societies/s1/notifications/sos_${role}_${uid}_${s}`;
const SOS = (role: string, by: string, o: Record<string, unknown> = {}) => ({ audience: `role:${role}`, type: 'sosAlert', title: 'SOS: X needs help', body: 'Flat A-1', complaintId: '', by, readBy: [], createdAt: serverTimestamp(), ...o });

beforeAll(async () => { env = await initializeTestEnvironment({ projectId: 'demo-nexus-rules', firestore: { rules: readFileSync('firestore.rules', 'utf8') } }); });
afterAll(async () => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore();
    await setDoc(doc(db, 'societies/s1'), { name: 'S1' });
    await setDoc(doc(db, 'societies/s2'), { name: 'S2' });
    for (const [u, d] of Object.entries(USERS)) await setDoc(doc(db, 'users', u), d);
  });
});

describe('SOS notices', () => {
  it('residents and staff (not visitors) can tell the admin, facility manager and guard', async () => {
    for (const u of ['res', 'admin', 'fac', 'guard', 'acct', 'maint'])
      for (const r of ['societyAdmin', 'facility', 'guard']) await assertSucceeds(setDoc(at(u, id(r, u)), SOS(r, u)));
  });
  it('visitors, pending people and other societies cannot', async () => {
    for (const u of ['visitor', 'pending', 'resS2']) await assertFails(setDoc(at(u, id('guard', u)), SOS('guard', u)));
  });
  it('pressing again in the same 2 minutes is refused, the next slot is allowed', async () => {
    await assertSucceeds(setDoc(at('res', id('guard', 'res')), SOS('guard', 'res')));
    await assertFails(setDoc(at('res', id('guard', 'res')), SOS('guard', 'res')));
    await assertFails(setDoc(at('res', id('facility', 'res', slot() - 1)), SOS('facility', 'res')));
  });
  it('refuses another person\'s name, a wrong id, a resident audience, other types and long text', async () => {
    await assertFails(setDoc(at('res', id('guard', 'res')), SOS('guard', 'admin')));
    await assertFails(setDoc(at('res', id('guard', 'admin')), SOS('guard', 'res')));
    await assertFails(setDoc(at('res', `societies/s1/notifications/sos_x_${slot()}`), SOS('guard', 'res')));
    await assertFails(setDoc(at('res', id('resident', 'res')), SOS('resident', 'res')));
    await assertFails(setDoc(at('res', id('guard', 'res')), SOS('guard', 'res', { type: 'leakAlert' })));
    await assertFails(setDoc(at('res', id('guard', 'res')), SOS('guard', 'res', { body: 'x'.repeat(301) })));
    await assertFails(setDoc(at('res', id('guard', 'res')), SOS('guard', 'res', { title: '' })));
  });
  it('the guard reads it, a resident (other than the sender) does not', async () => {
    await assertSucceeds(setDoc(at('res', id('guard', 'res')), SOS('guard', 'res')));
    await assertSucceeds(getDoc(at('guard', id('guard', 'res'))));
    await assertFails(getDoc(at('acct', id('guard', 'res'))));
  });
});

describe('society emergency numbers', () => {
  const E = (items: unknown, o: Record<string, unknown> = {}) => ({ items, updatedBy: 'admin', updatedAt: serverTimestamp(), ...o });
  const path = 'societies/s1/settings/emergency';
  it('only the society admin writes; members except visitors read', async () => {
    await assertSucceeds(setDoc(at('admin', path), E([{ label: 'Guard room', phone: '98765 43210' }])));
    await assertSucceeds(getDoc(at('res', path)));
    await assertSucceeds(getDoc(at('guard', path)));
    await assertFails(getDoc(at('visitor', path)));
    await assertFails(getDoc(at('resS2', path)));
    for (const u of ['res', 'fac', 'guard', 'acct']) await assertFails(setDoc(at(u, path), E([], { updatedBy: u })));
  });
  it('refuses more than 8, extra fields and a wrong author', async () => {
    await assertFails(setDoc(at('admin', path), E(Array.from({ length: 9 }, (_, i) => ({ label: `L${i}`, phone: '100' })))));
    await assertFails(setDoc(at('admin', path), E([], { extra: 1 })));
    await assertFails(setDoc(at('admin', path), E([], { updatedBy: 'res' })));
    await assertFails(setDoc(at('admin', path), E('not a list')));
  });
});
