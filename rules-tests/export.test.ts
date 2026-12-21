import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

let env: RulesTestEnvironment;
const P = (o: Record<string, unknown>) => ({ name: 'X', email: 'x@example.com', phone: '9', societyId: 's1', flat: 'A-1', status: 'active', role: 'resident', ...o });
const USERS: Record<string, Record<string, unknown>> = { res: P({}), admin: P({ role: 'societyAdmin' }), acct: P({ role: 'accountant' }), fac: P({ role: 'facility' }), adminS2: P({ role: 'societyAdmin', societyId: 's2' }) };
const at = (u: string, path: string) => doc(env.authenticatedContext(u, { email: `${u}@example.com` }).firestore(), path);
const A = (u: string, o: Record<string, unknown> = {}) => ({ actor: u, societyId: 's1', action: 'export', detail: 'Saved 3 bills rows to a file', at: serverTimestamp(), ...o });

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

describe('export audit rows', () => {
  it('the admin and the accountant can record an export; residents, facility managers and other societies cannot', async () => {
    await assertSucceeds(setDoc(at('admin', 'auditLog/a1'), A('admin')));
    await assertSucceeds(setDoc(at('acct', 'auditLog/a2'), A('acct')));
    await assertFails(setDoc(at('res', 'auditLog/a3'), A('res')));
    await assertFails(setDoc(at('fac', 'auditLog/a4'), A('fac')));
    await assertFails(setDoc(at('adminS2', 'auditLog/a5'), A('adminS2')));
    await assertFails(setDoc(at('acct', 'auditLog/a6'), A('acct', { action: 'approve' })));
  });
});
