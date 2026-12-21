import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

let env: RulesTestEnvironment;
const P = (o: Record<string, unknown>) => ({ name: 'X', email: 'x@example.com', phone: '9', societyId: 's1', flat: 'A-1', status: 'active', role: 'resident', ...o });
const USERS: Record<string, Record<string, unknown>> = {
  res: P({ name: 'Asha' }), res2: P({ name: 'Ben' }), resS2: P({ societyId: 's2' }), admin: P({ role: 'societyAdmin', name: 'Ada' }),
  guard: P({ role: 'guard', name: 'Gita' }), fac: P({ role: 'facility', name: 'Fay' }), visitor: P({ role: 'visitor' }), guardS2: P({ role: 'guard', societyId: 's2' }),
};
const dbOf = (u: string) => env.authenticatedContext(u, { email: `${u}@example.com` }).firestore();
const slot = () => Math.floor(Date.now() / 120000);
const LP = (sender: string, s: number) => `societies/s1/sosLocations/${sender}_${s}`;
const loc = (o: Record<string, unknown> = {}) => ({ senderUid: 'res', slot: slot(), lat: 12.97, lng: 77.59, accM: 20, createdAt: serverTimestamp(), ...o });
const seedSos = (role = 'guard', sender = 'res', s = slot()) => env.withSecurityRulesDisabled(async (c) => { await setDoc(doc(c.firestore(), `societies/s1/notifications/sos_${role}_${sender}_${s}`), { audience: `role:${role}`, type: 'sosAlert', title: 'SOS', body: 'b', complaintId: '', by: sender, readBy: [], createdAt: new Date() }); });
const seedLoc = () => env.withSecurityRulesDisabled(async (c) => { await setDoc(doc(c.firestore(), LP('res', slot())), { ...loc(), createdAt: new Date() }); });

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

describe('SOS locations', () => {
  it('the person who pressed SOS can share their own position once an SOS exists', async () => {
    await seedSos();
    await assertSucceeds(setDoc(doc(dbOf('res'), LP('res', slot())), loc()));
  });
  it('is refused without an SOS for that slot, for someone else, or for another slot', async () => {
    await assertFails(setDoc(doc(dbOf('res'), LP('res', slot())), loc()));
    await seedSos();
    await assertFails(setDoc(doc(dbOf('res2'), LP('res', slot())), loc({ senderUid: 'res' })));
    await assertFails(setDoc(doc(dbOf('res2'), LP('res2', slot())), loc({ senderUid: 'res2' })));
    await assertFails(setDoc(doc(dbOf('res'), LP('res', slot() - 1)), loc({ slot: slot() - 1 })));
    await assertFails(setDoc(doc(dbOf('resS2'), LP('resS2', slot())), loc({ senderUid: 'resS2' })));
  });
  it('is refused for impossible positions, extra fields, a wrong id or a faked time', async () => {
    await seedSos();
    const w = (o: Record<string, unknown>, id = LP('res', slot())) => setDoc(doc(dbOf('res'), id), loc(o));
    await assertFails(w({ lat: 91 })); await assertFails(w({ lng: -181 })); await assertFails(w({ accM: -1 })); await assertFails(w({ accM: 100001 }));
    await assertFails(w({ lat: '12' })); await assertFails(w({ extra: 1 })); await assertFails(w({ createdAt: new Date() }));
    await assertFails(w({}, 'societies/s1/sosLocations/res_wrong'));
  });
  it('responders and the sender read it; other residents, visitors and other societies do not', async () => {
    await seedLoc();
    for (const u of ['guard', 'fac', 'admin', 'res']) await assertSucceeds(getDoc(doc(dbOf(u), LP('res', slot()))));
    for (const u of ['res2', 'visitor', 'guardS2']) await assertFails(getDoc(doc(dbOf(u), LP('res', slot()))));
    await assertSucceeds(getDocs(query(collection(dbOf('guard'), 'societies/s1/sosLocations'), where('slot', '>=', slot() - 30))));
    await assertSucceeds(getDocs(query(collection(dbOf('res'), 'societies/s1/sosLocations'), where('senderUid', '==', 'res'))));
    await assertFails(getDocs(collection(dbOf('res2'), 'societies/s1/sosLocations')));
  });
  it('cannot be edited, and only the sender can stop sharing', async () => {
    await seedLoc();
    await assertFails(updateDoc(doc(dbOf('res'), LP('res', slot())), { lat: 1 }));
    await assertFails(deleteDoc(doc(dbOf('guard'), LP('res', slot()))));
    await assertFails(deleteDoc(doc(dbOf('res2'), LP('res', slot()))));
    await assertSucceeds(deleteDoc(doc(dbOf('res'), LP('res', slot()))));
  });
  it('responders may record that they opened a location in the audit log', async () => {
    for (const u of ['admin', 'guard', 'fac']) {
      const db = dbOf(u); const b = writeBatch(db);
      b.set(doc(collection(db, 'auditLog')), { actor: u, societyId: 's1', action: 'sos-location', at: serverTimestamp(), detail: 'opened' });
      await assertSucceeds(b.commit());
    }
    const db = dbOf('res'); const b = writeBatch(db);
    b.set(doc(collection(db, 'auditLog')), { actor: 'res', societyId: 's1', action: 'sos-location', at: serverTimestamp(), detail: 'x' });
    await assertFails(b.commit());
  });
});
