import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc, serverTimestamp } from 'firebase/firestore';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

let env: RulesTestEnvironment;
const P = (o: Record<string, unknown>) => ({ name: 'X', email: 'x@example.com', phone: '9', societyId: 's1', flat: 'A-1', status: 'active', role: 'resident', ...o });
const USERS: Record<string, Record<string, unknown>> = {
  res: P({}), resS2: P({ societyId: 's2' }), admin: P({ role: 'societyAdmin' }), adminS2: P({ role: 'societyAdmin', societyId: 's2' }),
  fac: P({ role: 'facility' }), guard: P({ role: 'guard' }), acct: P({ role: 'accountant' }), visitor: P({ role: 'visitor' }), pending: P({ status: 'pending' }),
};
const ctx = (u: string) => env.authenticatedContext(u, { email: `${u}@example.com` }).firestore();
const at = (u: string, path: string) => doc(ctx(u), path);
const bucket = (type = 'leakAlert') => Math.floor(Date.now() / (type === 'waterAlert' || type === 'deviceAlert' || type === 'cameraAlert' || type === 'tankSoon' ? 6 * 3_600_000 : 3_600_000));

beforeAll(async () => { env = await initializeTestEnvironment({ projectId: 'demo-nexus-rules', firestore: { rules: readFileSync('firestore.rules', 'utf8') } }); });
afterAll(async () => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore();
    await setDoc(doc(db, 'societies/s1'), { name: 'S1' });
    await setDoc(doc(db, 'societies/s2'), { name: 'S2' });
    for (const [u, d] of Object.entries(USERS)) await setDoc(doc(db, 'users', u), d);
    await setDoc(doc(db, 'societies/s1/settings/limits'), { powerLimitW: 5000 });
    await setDoc(doc(db, 'societies/s1/devices/dev1'), { label: 'Tank room', location: 'Block A roof', retired: false, updatedBy: 'admin', updatedAt: new Date() });
  });
});

describe('power limit setting', () => {
  it('only the society admin sets or clears it', async () => {
    await assertSucceeds(setDoc(at('admin', 'societies/s1/settings/limits'), { powerLimitW: 8000 }));
    await assertSucceeds(deleteDoc(at('admin', 'societies/s1/settings/limits')));
    for (const u of ['res', 'fac', 'guard', 'acct', 'visitor', 'adminS2', 'pending']) await assertFails(setDoc(at(u, 'societies/s1/settings/limits'), { powerLimitW: 8000 }));
  });
  it('refuses bad values and extra fields', async () => {
    for (const powerLimitW of [0, 99, 1000001, 50.5, '5000', null]) await assertFails(setDoc(at('admin', 'societies/s1/settings/limits'), { powerLimitW }));
    await assertFails(setDoc(at('admin', 'societies/s1/settings/limits'), { powerLimitW: 5000, extra: 1 }));
  });
  it('accepts the water alert settings, together or alone', async () => {
    await assertSucceeds(setDoc(at('admin', 'societies/s1/settings/limits'), { tankLowPct: 20, tankFullPct: 95, dropPoints: 12, nightFlowLpm: 0.8, quietStart: 23, quietEnd: 24 }));
    await assertSucceeds(setDoc(at('admin', 'societies/s1/settings/limits'), { tankLowPct: 20 }));
    await assertSucceeds(setDoc(at('admin', 'societies/s1/settings/limits'), { nightFlowLpm: 1 }));
    await assertSucceeds(setDoc(at('admin', 'societies/s1/settings/limits'), {}));
  });
  it('refuses bad water alert settings', async () => {
    const bad = [{ tankLowPct: 0 }, { tankLowPct: 100 }, { tankFullPct: 1 }, { tankFullPct: 101 }, { tankLowPct: 80, tankFullPct: 70 }, { tankLowPct: 50, tankFullPct: 50 }, { tankLowPct: 20.5 },
      { dropPoints: 4 }, { dropPoints: 51 }, { nightFlowLpm: 0.05 }, { nightFlowLpm: 21 }, { nightFlowLpm: '1' }, { quietStart: 0 }, { quietEnd: 5 }, { quietStart: 5, quietEnd: 5 },
      { quietStart: 6, quietEnd: 2 }, { quietStart: 24, quietEnd: 24 }, { quietStart: 0, quietEnd: 25 }, { quietStart: -1, quietEnd: 5 }, { other: 1 }];
    for (const d of bad) await assertFails(setDoc(at('admin', 'societies/s1/settings/limits'), d));
  });
  it('residents and staff cannot change the water alert settings', async () => {
    for (const u of ['res', 'fac', 'guard', 'acct']) await assertFails(setDoc(at(u, 'societies/s1/settings/limits'), { tankLowPct: 20 }));
  });
  it('members read it, visitors and other societies do not', async () => {
    for (const u of ['res', 'fac', 'guard', 'acct', 'admin']) await assertSucceeds(getDoc(at(u, 'societies/s1/settings/limits')));
    for (const u of ['visitor', 'resS2', 'pending']) await assertFails(getDoc(at(u, 'societies/s1/settings/limits')));
  });
});

describe('device names', () => {
  const d = (o: Record<string, unknown> = {}) => ({ label: 'Garden board', location: 'Gate', retired: false, updatedBy: 'admin', updatedAt: serverTimestamp(), ...o });
  it('the admin and the facility manager can name, hide and show a board', async () => {
    await assertSucceeds(setDoc(at('admin', 'societies/s1/devices/dev2'), d()));
    await assertSucceeds(setDoc(at('fac', 'societies/s1/devices/dev2'), d({ updatedBy: 'fac', retired: true })));
  });
  it('they are signed with the real person and time, and cannot be deleted', async () => {
    await assertFails(setDoc(at('admin', 'societies/s1/devices/dev2'), d({ updatedBy: 'fac' })));
    await assertFails(setDoc(at('admin', 'societies/s1/devices/dev2'), d({ updatedAt: new Date(0) })));
    await assertFails(deleteDoc(at('admin', 'societies/s1/devices/dev1')));
  });
  it('refuses bad labels, locations and extra fields', async () => {
    for (const o of [{ label: '' }, { label: 'x'.repeat(61) }, { location: 'x'.repeat(61) }, { retired: 'no' }, { extra: 1 }]) await assertFails(setDoc(at('admin', 'societies/s1/devices/dev2'), d(o)));
  });
  it('residents, guards, accountants, visitors and other societies can neither read nor write them', async () => {
    for (const u of ['res', 'guard', 'acct', 'visitor', 'adminS2', 'resS2']) {
      await assertFails(setDoc(at(u, 'societies/s1/devices/dev2'), d({ updatedBy: u })));
      await assertFails(getDoc(at(u, 'societies/s1/devices/dev1')));
    }
    await assertFails(getDocs(collection(ctx('res'), 'societies/s1/devices')));
    await assertSucceeds(getDocs(collection(ctx('fac'), 'societies/s1/devices')));
  });
});

describe('water and power alert notices', () => {
  const n = (o: Record<string, unknown> = {}) => ({ audience: 'role:societyAdmin', type: 'leakAlert', title: 'Water tank is falling fast', body: 'It fell 20 points.', complaintId: '', by: 'res', readBy: [], createdAt: serverTimestamp(), ...o });
  const id = (type: string, who: 'admin' | 'facility', b = bucket(type)) => `societies/s1/notifications/${type}_${who}_${b}`;
  it('an open app of a resident can tell the admin and the facility manager, once an hour', async () => {
    await assertSucceeds(setDoc(at('res', id('leakAlert', 'admin')), n()));
    await assertSucceeds(setDoc(at('res', id('leakAlert', 'facility')), n({ audience: 'role:facility' })));
    await assertSucceeds(setDoc(at('guard', id('powerAlert', 'admin')), n({ type: 'powerAlert', by: 'guard', title: 'Power use is over the limit' })));
  });
  it('tank and offline-board notices are allowed too, once every six hours', async () => {
    await assertSucceeds(setDoc(at('fac', id('waterAlert', 'admin')), n({ type: 'waterAlert', by: 'fac', title: 'Water tank is low' })));
    await assertSucceeds(setDoc(at('admin', id('deviceAlert', 'facility')), n({ type: 'deviceAlert', audience: 'role:facility', by: 'admin', title: 'A sensor board is offline' })));
    await assertFails(setDoc(at('res', id('waterAlert', 'admin', Math.floor(Date.now() / 3_600_000))), n({ type: 'waterAlert' }))); // an hour bucket is not accepted for these
    await assertFails(setDoc(at('res', id('waterAlert', 'admin')), n({ type: 'waterAlert' }))); // a duplicate in the same six hours
  });
  it('the tank-may-run-low-soon notice is once every six hours', async () => {
    await assertSucceeds(setDoc(at('admin', id('tankSoon', 'admin')), n({ type: 'tankSoon', by: 'admin', title: 'Water tank may run low soon' })));
    await assertFails(setDoc(at('fac', id('tankSoon', 'admin')), n({ type: 'tankSoon', by: 'fac' }))); // a duplicate in the same six hours
    await assertFails(setDoc(at('fac', id('tankSoon', 'facility', Math.floor(Date.now() / 3_600_000))), n({ type: 'tankSoon', audience: 'role:facility', by: 'fac' }))); // an hour bucket is not accepted
  });
  it('a second app cannot add a duplicate in the same hour', async () => {
    await assertSucceeds(setDoc(at('res', id('leakAlert', 'admin')), n()));
    await assertFails(setDoc(at('fac', id('leakAlert', 'admin')), n({ by: 'fac' })));
  });
  it('the id must match the hour, the kind and the audience', async () => {
    await assertFails(setDoc(at('res', id('leakAlert', 'admin', bucket() - 5)), n()));
    await assertFails(setDoc(at('res', id('leakAlert', 'facility')), n())); // facility id with admin audience
    await assertFails(setDoc(at('res', `societies/s1/notifications/anything`), n()));
    await assertFails(setDoc(at('res', id('powerAlert', 'admin')), n())); // id says power, type says leak
  });
  it('only the two staff roles can be the audience, and the writer signs it', async () => {
    await assertFails(setDoc(at('res', id('leakAlert', 'admin')), n({ audience: 'role:resident' })));
    await assertFails(setDoc(at('res', id('leakAlert', 'admin')), n({ audience: 'uid:admin' })));
    await assertFails(setDoc(at('res', id('leakAlert', 'admin')), n({ by: 'fac' })));
    await assertFails(setDoc(at('res', id('leakAlert', 'admin')), n({ readBy: ['res'] })));
    await assertFails(setDoc(at('res', id('leakAlert', 'admin')), n({ createdAt: new Date(0) })));
    await assertFails(setDoc(at('res', id('leakAlert', 'admin')), n({ complaintId: 'c1' })));
    await assertFails(setDoc(at('res', id('leakAlert', 'admin')), n({ type: 'complaintNew' })));
  });
  it('visitors, pending people and other societies cannot raise alerts', async () => {
    for (const u of ['visitor', 'pending', 'resS2']) await assertFails(setDoc(at(u, id('leakAlert', 'admin')), n({ by: u })));
  });
  it('refuses empty or very long text', async () => {
    await assertFails(setDoc(at('res', id('leakAlert', 'admin')), n({ title: '' })));
    await assertFails(setDoc(at('res', id('leakAlert', 'admin')), n({ body: 'x'.repeat(301) })));
  });
  it('the admin reads the alert; the resident who raised it can read it back, other people cannot', async () => {
    await assertSucceeds(setDoc(at('res', id('leakAlert', 'admin')), n()));
    await assertSucceeds(getDoc(at('admin', id('leakAlert', 'admin'))));
    await assertSucceeds(getDoc(at('res', id('leakAlert', 'admin')))); // Phase 19: authors read back their own notice
    await assertFails(getDoc(at('guard', id('leakAlert', 'admin'))));
  });
});
