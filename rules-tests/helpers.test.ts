import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc, writeBatch, deleteDoc } from 'firebase/firestore';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

let env: RulesTestEnvironment;
const P = (o: Record<string, unknown>) => ({ name: 'X', email: 'x@example.com', phone: '9', societyId: 's1', flat: 'A-1', status: 'active', role: 'resident', ...o });
const USERS: Record<string, Record<string, unknown>> = {
  res: P({ name: 'Asha' }), res2: P({ name: 'Ben', flat: 'B-2' }), resS2: P({ societyId: 's2' }), admin: P({ role: 'societyAdmin' }), guard: P({ role: 'guard', name: 'Gita' }),
  fac: P({ role: 'facility' }), visitor: P({ role: 'visitor' }), pending: P({ status: 'pending' }),
};
const ctx = (u: string) => env.authenticatedContext(u, { email: `${u}@example.com` }).firestore();
const at = (u: string, path: string) => doc(ctx(u), path);
const HP = (c: string) => `societies/s1/helpers/${c}`;
const LP = (id: string) => `societies/s1/helperLog/${id}`;
const NP = (id: string) => `societies/s1/notifications/${id}`;
const helper = (code: string, uid = 'res', o: Record<string, unknown> = {}) => ({ name: 'Sunita', kind: 'maid', phone: '98765', code, flat: uid === 'res' ? 'A-1' : 'B-2', createdBy: uid, createdByName: uid === 'res' ? 'Asha' : 'Ben', active: true, createdAt: serverTimestamp(), ...o });
const entry = (o: Record<string, unknown> = {}) => ({ helperId: '123456', helperName: 'Sunita', kind: 'maid', flat: 'A-1', owner: 'res', guardUid: 'guard', guardName: 'Gita', result: 'in', reason: '', at: serverTimestamp(), ...o });
const arrival = (logId: string, o: Record<string, unknown> = {}) => ({ audience: 'uid:res', type: 'helperArrival', title: 'Sunita (Maid) has arrived', body: 'Logged in', complaintId: logId, by: 'guard', readBy: [], createdAt: serverTimestamp(), ...o });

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
const seed = (code = '123456', uid = 'res', o: Record<string, unknown> = {}) => env.withSecurityRulesDisabled(async (c) => { await setDoc(doc(c.firestore(), HP(code)), helper(code, uid, o)); });

describe('helpers', () => {
  it('a resident adds a helper under their own name and flat', async () => {
    await assertSucceeds(setDoc(at('res', HP('123456')), helper('123456')));
  });
  it('admin, guard, visitors, pending people and other societies cannot add', async () => {
    for (const u of ['admin', 'guard', 'fac', 'visitor', 'pending', 'resS2']) await assertFails(setDoc(at(u, HP('123456')), helper('123456', u === 'resS2' ? 'resS2' : 'res', { createdBy: u })));
  });
  it('refuses someone else\'s name or flat, a code that is not the id, bad kind, inactive start, long name', async () => {
    await assertFails(setDoc(at('res', HP('123456')), helper('123456', 'res', { createdBy: 'res2' })));
    await assertFails(setDoc(at('res', HP('123456')), helper('123456', 'res', { flat: 'Z-9' })));
    await assertFails(setDoc(at('res', HP('123456')), helper('654321')));
    await assertFails(setDoc(at('res', HP('12345')), helper('12345')));
    await assertFails(setDoc(at('res', HP('123456')), helper('123456', 'res', { kind: 'spy' })));
    await assertFails(setDoc(at('res', HP('123456')), helper('123456', 'res', { active: false })));
    await assertFails(setDoc(at('res', HP('123456')), helper('123456', 'res', { name: 'x'.repeat(61) })));
    await assertFails(setDoc(at('res', HP('123456')), helper('123456', 'res', { phone: 'call me' })));
  });
  it('a code in use cannot be taken over, even by the same resident', async () => {
    await seed();
    await assertFails(setDoc(at('res2', HP('123456')), helper('123456', 'res2')));
    await assertFails(setDoc(at('res', HP('123456')), helper('123456')));
  });
  it('only the owner stops, resumes or renames, and never changes the code or owner; nobody deletes', async () => {
    await seed();
    await assertSucceeds(updateDoc(at('res', HP('123456')), { active: false }));
    await assertSucceeds(updateDoc(at('res', HP('123456')), { active: true, name: 'Sunita B' }));
    await assertFails(updateDoc(at('res', HP('123456')), { code: '000000' }));
    await assertFails(updateDoc(at('res', HP('123456')), { createdBy: 'res2' }));
    await assertFails(updateDoc(at('res', HP('123456')), { flat: 'Z-9' }));
    await assertFails(updateDoc(at('res2', HP('123456')), { active: false }));
    await assertFails(updateDoc(at('guard', HP('123456')), { active: false }));
    await assertFails(updateDoc(at('admin', HP('123456')), { active: false }));
    await assertFails(deleteDoc(at('res', HP('123456'))));
  });
  it('the owner, guard and admin read; other residents, visitors and other societies do not', async () => {
    await seed();
    for (const u of ['res', 'guard', 'admin']) await assertSucceeds(getDoc(at(u, HP('123456'))));
    for (const u of ['res2', 'visitor', 'resS2', 'fac']) await assertFails(getDoc(at(u, HP('123456'))));
  });
});

describe('helper log and arrival notice', () => {
  it('the guard logs IN and OUT for an active helper with matching owner and flat', async () => {
    await seed();
    await assertSucceeds(setDoc(at('guard', LP('a')), entry()));
    await assertSucceeds(setDoc(at('guard', LP('b')), entry({ result: 'out' })));
  });
  it('nobody else can log; entries cannot be changed or deleted', async () => {
    await seed();
    for (const u of ['res', 'admin', 'fac', 'visitor']) await assertFails(setDoc(at(u, LP('a')), entry({ guardUid: u, guardName: 'X' })));
    await assertSucceeds(setDoc(at('guard', LP('a')), entry()));
    await assertFails(updateDoc(at('guard', LP('a')), { result: 'out' }));
    await assertFails(deleteDoc(at('guard', LP('a'))));
  });
  it('refuses in/out for a stopped helper, an unknown code, or a wrong owner or flat; a refusal is always allowed', async () => {
    await seed('123456', 'res', { active: false });
    await assertFails(setDoc(at('guard', LP('a')), entry()));
    await assertSucceeds(setDoc(at('guard', LP('b')), entry({ result: 'denied', reason: 'Stopped by the resident' })));
    await seed('222222');
    await assertFails(setDoc(at('guard', LP('c')), entry({ helperId: '999999' })));
    await assertFails(setDoc(at('guard', LP('d')), entry({ helperId: '222222', owner: 'res2' })));
    await assertFails(setDoc(at('guard', LP('e')), entry({ helperId: '222222', flat: 'Z-9' })));
    await assertSucceeds(setDoc(at('guard', LP('f')), entry({ helperId: '999999', owner: null, flat: '', result: 'denied', reason: 'Code not found' })));
  });
  it('refuses another guard\'s name, a fake time, extra fields and a wrong result', async () => {
    await seed();
    await assertFails(setDoc(at('guard', LP('a')), entry({ guardUid: 'admin' })));
    await assertFails(setDoc(at('guard', LP('a')), entry({ guardName: 'Someone' })));
    await assertFails(setDoc(at('guard', LP('a')), entry({ at: new Date(0) })));
    await assertFails(setDoc(at('guard', LP('a')), entry({ extra: 1 })));
    await assertFails(setDoc(at('guard', LP('a')), entry({ result: 'maybe' })));
  });
  it('the owner and the admin read the log; other residents do not', async () => {
    await seed();
    await assertSucceeds(setDoc(at('guard', LP('a')), entry()));
    for (const u of ['res', 'guard', 'admin']) await assertSucceeds(getDoc(at(u, LP('a'))));
    for (const u of ['res2', 'visitor', 'resS2']) await assertFails(getDoc(at(u, LP('a'))));
  });
  it('the guard sends the arrival notice only together with an IN row for that owner', async () => {
    await seed();
    const g = ctx('guard');
    const both = (o: Record<string, unknown> = {}, e: Record<string, unknown> = {}) => { const b = writeBatch(g); b.set(doc(g, LP('a')), entry(e)); b.set(doc(g, NP('n1')), arrival('a', o)); return b.commit(); };
    await assertSucceeds(both());
    await assertFails(both({ audience: 'uid:res2' }));
    await assertFails(both({}, { result: 'out' }));
    await assertFails(both({ complaintId: 'zzz' }));
    await assertFails(both({ by: 'admin' }));
    await assertFails(setDoc(at('guard', NP('n2')), arrival('nothing')));
    await assertFails(setDoc(at('res', NP('n3')), arrival('a', { by: 'res' })));
  });
});
