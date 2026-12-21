import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { deleteDoc, doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

let env: RulesTestEnvironment;
const P = (o: Record<string, unknown>) => ({ name: 'X', email: 'x@example.com', phone: '9', societyId: 's1', flat: 'A-1', status: 'active', role: 'resident', ...o });
const USERS: Record<string, Record<string, unknown>> = {
  res: P({}), resS2: P({ societyId: 's2' }), admin: P({ role: 'societyAdmin' }), fac: P({ role: 'facility' }), guard: P({ role: 'guard' }),
  visitor: P({ role: 'visitor' }), pending: P({ status: 'pending' }),
};
const at = (u: string, path: string) => doc(env.authenticatedContext(u, { email: `${u}@example.com` }).firestore(), path);
const C = (u: string, o: Record<string, unknown> = {}) => ({ name: 'Dr. Mehta', category: 'doctor', phone: '98765 43210', note: 'Evenings', updatedBy: u, updatedAt: serverTimestamp(), ...o });
const A = (u: string, society = 's1') => ({ actor: u, societyId: society, action: 'contacts', detail: 'Added contact', at: serverTimestamp() });
const P1 = 'societies/s1/usefulContacts/c1';

beforeAll(async () => { env = await initializeTestEnvironment({ projectId: 'demo-nexus-rules', firestore: { rules: readFileSync('firestore.rules', 'utf8') } }); });
afterAll(async () => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore();
    await setDoc(doc(db, 'societies/s1'), { name: 'S1' });
    await setDoc(doc(db, 'societies/s2'), { name: 'S2' });
    for (const [u, d] of Object.entries(USERS)) await setDoc(doc(db, 'users', u), d);
    await setDoc(doc(db, P1), C('admin', { updatedAt: new Date() }));
  });
});

describe('contacts directory', () => {
  it('everyone active in the society reads it, visitors included; other societies and pending people do not', async () => {
    for (const u of ['res', 'admin', 'fac', 'guard', 'visitor']) await assertSucceeds(getDoc(at(u, P1)));
    for (const u of ['resS2', 'pending']) await assertFails(getDoc(at(u, P1)));
  });
  it('the admin and the facility manager add, change and remove', async () => {
    for (const u of ['admin', 'fac']) {
      await assertSucceeds(setDoc(at(u, `societies/s1/usefulContacts/${u}`), C(u)));
      await assertSucceeds(setDoc(at(u, `societies/s1/usefulContacts/${u}`), C(u, { note: 'Changed' })));
      await assertSucceeds(deleteDoc(at(u, `societies/s1/usefulContacts/${u}`)));
    }
  });
  it('residents, guards, visitors and other societies cannot write or delete', async () => {
    for (const u of ['res', 'guard', 'visitor', 'resS2', 'pending']) {
      await assertFails(setDoc(at(u, `societies/s1/usefulContacts/${u}`), C(u)));
      await assertFails(setDoc(at(u, P1), C(u)));
      await assertFails(deleteDoc(at(u, P1)));
    }
  });
  it('refuses a bad category, number, name, note, extra field or someone else\'s name', async () => {
    const bad: Record<string, unknown>[] = [{ category: 'spy' }, { phone: 'call me' }, { phone: '1' }, { name: '' }, { name: 'x'.repeat(41) }, { note: 'x'.repeat(121) }, { extra: 1 }, { updatedBy: 'res' }, { updatedAt: new Date(0) }];
    for (const o of bad) await assertFails(setDoc(at('admin', 'societies/s1/usefulContacts/z'), C('admin', o)));
  });
  it('the facility manager may write the audit row for contacts only', async () => {
    await assertSucceeds(setDoc(at('fac', 'auditLog/a1'), A('fac')));
    await assertSucceeds(setDoc(at('admin', 'auditLog/a2'), A('admin')));
    await assertFails(setDoc(at('fac', 'auditLog/a3'), { ...A('fac'), action: 'approve' }));
    await assertFails(setDoc(at('fac', 'auditLog/a4'), A('fac', 's2')));
    await assertFails(setDoc(at('res', 'auditLog/a5'), A('res')));
  });
});
