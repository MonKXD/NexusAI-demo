import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { deleteDoc, doc, getDoc, getDocs, collection, setDoc, updateDoc, writeBatch, serverTimestamp, Timestamp } from 'firebase/firestore';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

let env: RulesTestEnvironment;
const P = (o: Record<string, unknown>) => ({ name: 'X', email: 'x@example.com', phone: '9', societyId: 's1', flat: 'A-1', status: 'active', role: 'resident', ...o });
const USERS: Record<string, Record<string, unknown>> = {
  res: P({}), res2: P({}), resS2: P({ societyId: 's2' }), admin: P({ role: 'societyAdmin' }), adminS2: P({ role: 'societyAdmin', societyId: 's2' }),
  fac: P({ role: 'facility' }), guard: P({ role: 'guard' }), guardS2: P({ role: 'guard', societyId: 's2' }), acct: P({ role: 'accountant' }), visitor: P({ role: 'visitor' }), pending: P({ status: 'pending' }),
};
const ctx = (u: string) => env.authenticatedContext(u, { email: `${u}@example.com` }).firestore();
const at = (u: string, path: string) => doc(ctx(u), path);
const SDP = (type: string) => ({ type, sdp: 'v=0\r\n' });
const inMin = (m: number) => Timestamp.fromMillis(Date.now() + m * 60_000);
const camera = (o: Record<string, unknown> = {}) => ({ name: 'Gate', location: 'Main gate', cameraUid: '', pairCode: '', createdBy: 'admin', createdAt: new Date(), ...o });
const pairing = (o: Record<string, unknown> = {}) => ({ cameraId: 'c1', expires: inMin(10), used: false, claimedBy: '', createdBy: 'admin', ...o });

beforeAll(async () => { env = await initializeTestEnvironment({ projectId: 'demo-nexus-rules', firestore: { rules: readFileSync('firestore.rules', 'utf8') } }); });
afterAll(async () => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore();
    await setDoc(doc(db, 'societies/s1'), { name: 'S1' });
    await setDoc(doc(db, 'societies/s2'), { name: 'S2' });
    for (const [u, d] of Object.entries(USERS)) await setDoc(doc(db, 'users', u), d);
    await setDoc(doc(db, 'societies/s1/cameras/c1'), camera());
  });
});

const seedPaired = () => env.withSecurityRulesDisabled(async (c) => {
  const db = c.firestore();
  await setDoc(doc(db, 'societies/s1/cameras/c1'), camera({ cameraUid: 'res' }));
  await setDoc(doc(db, 'societies/s1/cameras/c1/calls/k1'), { viewerUid: 'guard', offer: SDP('offer'), createdAt: new Date() });
});

describe('cameras', () => {
  it('only the admin creates, renames and deletes cameras', async () => {
    await assertSucceeds(setDoc(at('admin', 'societies/s1/cameras/c2'), { name: 'Lobby', location: '', cameraUid: '', pairCode: '', createdBy: 'admin', createdAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(at('admin', 'societies/s1/cameras/c1'), { name: 'Back gate' }));
    for (const u of ['fac', 'guard', 'res', 'acct', 'adminS2', 'visitor']) {
      await assertFails(setDoc(at(u, 'societies/s1/cameras/c3'), { name: 'X', location: '', cameraUid: '', pairCode: '', createdBy: u, createdAt: serverTimestamp() }));
      await assertFails(updateDoc(at(u, 'societies/s1/cameras/c1'), { name: 'Hacked' }));
      await assertFails(deleteDoc(at(u, 'societies/s1/cameras/c1')));
    }
    await assertSucceeds(deleteDoc(at('admin', 'societies/s1/cameras/c1')));
  });
  it('refuses a camera that starts paired or has a bad name', async () => {
    const mk = (o: Record<string, unknown>) => ({ name: 'X', location: '', cameraUid: '', pairCode: '', createdBy: 'admin', createdAt: serverTimestamp(), ...o });
    await assertFails(setDoc(at('admin', 'societies/s1/cameras/c2'), mk({ cameraUid: 'res' })));
    await assertFails(setDoc(at('admin', 'societies/s1/cameras/c2'), mk({ pairCode: '123456' })));
    await assertFails(setDoc(at('admin', 'societies/s1/cameras/c2'), mk({ name: '' })));
    await assertFails(setDoc(at('admin', 'societies/s1/cameras/c2'), mk({ name: 'x'.repeat(61) })));
    await assertFails(setDoc(at('admin', 'societies/s1/cameras/c2'), mk({ extra: 1 })));
  });
  it('admin, facility and guard of the society see the cameras; others do not', async () => {
    for (const u of ['admin', 'fac', 'guard']) { await assertSucceeds(getDoc(at(u, 'societies/s1/cameras/c1'))); await assertSucceeds(getDocs(collection(ctx(u), 'societies/s1/cameras'))); }
    for (const u of ['res', 'acct', 'visitor', 'resS2', 'guardS2', 'adminS2', 'pending']) await assertFails(getDoc(at(u, 'societies/s1/cameras/c1')));
  });
  it('the admin can unpair a camera but cannot give it to someone', async () => {
    await seedPaired();
    await assertFails(updateDoc(at('admin', 'societies/s1/cameras/c1'), { cameraUid: 'guard' }));
    await assertSucceeds(updateDoc(at('admin', 'societies/s1/cameras/c1'), { cameraUid: '' }));
  });
});

describe('pairing codes', () => {
  const issue = (u: string, code = '123456', o: Record<string, unknown> = {}) => {
    const db = ctx(u); const b = writeBatch(db);
    b.update(doc(db, 'societies/s1/cameras/c1'), { pairCode: code });
    b.set(doc(db, `societies/s1/cameraPairing/${code}`), pairing(o));
    return b.commit();
  };
  const claim = (u: string, code = '123456') => {
    const db = ctx(u); const b = writeBatch(db);
    b.update(doc(db, `societies/s1/cameraPairing/${code}`), { used: true, claimedBy: u });
    b.update(doc(db, 'societies/s1/cameras/c1'), { cameraUid: u });
    return b.commit();
  };
  it('only the admin issues a code, and only a 6-digit one that lasts at most 10 minutes', async () => {
    await assertSucceeds(issue('admin'));
    await env.clearFirestore(); await beforeEachSeed();
    for (const u of ['fac', 'guard', 'res']) await assertFails(issue(u));
    await assertFails(issue('admin', '12345'));
    await assertFails(issue('admin', 'abcdef'));
    await assertFails(issue('admin', '123456', { expires: inMin(30) }));
    await assertFails(issue('admin', '123456', { expires: inMin(-1) }));
    await assertFails(issue('admin', '123456', { used: true }));
    await assertFails(issue('admin', '123456', { cameraId: 'nope' }));
  });
  it('a member of the society claims it once; the camera then belongs to them', async () => {
    await assertSucceeds(issue('admin'));
    await assertSucceeds(getDoc(at('res', 'societies/s1/cameraPairing/123456')));
    await assertSucceeds(claim('res'));
    await assertFails(claim('res2'));
    await assertSucceeds(getDoc(at('res', 'societies/s1/cameras/c1')));
    await assertFails(getDoc(at('res2', 'societies/s1/cameras/c1')));
  });
  it('refuses an expired code, a stolen camera, another society and the wrong person in the camera field', async () => {
    await assertSucceeds(issue('admin'));
    await env.withSecurityRulesDisabled(async (c) => { await setDoc(doc(c.firestore(), 'societies/s1/cameraPairing/123456'), pairing({ expires: inMin(-1) })); });
    await assertFails(claim('res'));
    await env.withSecurityRulesDisabled(async (c) => { await setDoc(doc(c.firestore(), 'societies/s1/cameraPairing/123456'), pairing()); });
    const db = ctx('res'); const b = writeBatch(db);
    b.update(doc(db, 'societies/s1/cameraPairing/123456'), { used: true, claimedBy: 'res' });
    b.update(doc(db, 'societies/s1/cameras/c1'), { cameraUid: 'res2' });
    await assertFails(b.commit());
    await assertFails(claim('resS2'));
    await assertFails(claim('visitor'));
    await assertFails(claim('pending'));
    await assertFails(updateDoc(at('res', 'societies/s1/cameras/c1'), { cameraUid: 'res' })); // without marking the code used
  });
  it('codes cannot be listed and others cannot read them', async () => {
    await assertSucceeds(issue('admin'));
    await assertFails(getDocs(collection(ctx('res'), 'societies/s1/cameraPairing')));
    await assertFails(getDoc(at('resS2', 'societies/s1/cameraPairing/123456')));
    await assertFails(getDoc(at('visitor', 'societies/s1/cameraPairing/123456')));
  });
  const beforeEachSeed = () => env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore();
    await setDoc(doc(db, 'societies/s1'), { name: 'S1' }); await setDoc(doc(db, 'societies/s2'), { name: 'S2' });
    for (const [u, d] of Object.entries(USERS)) await setDoc(doc(db, 'users', u), d);
    await setDoc(doc(db, 'societies/s1/cameras/c1'), camera());
  });
});

describe('live call set-up messages', () => {
  const callCreate = (u: string, id = 'k9', o: Record<string, unknown> = {}) => setDoc(at(u, `societies/s1/cameras/c1/calls/${id}`), { viewerUid: u, offer: SDP('offer'), createdAt: serverTimestamp(), ...o });
  it('staff and guards start a call as themselves; residents and others cannot', async () => {
    await seedPaired();
    for (const u of ['admin', 'fac', 'guard']) await assertSucceeds(callCreate(u, `k-${u}`));
    for (const u of ['res', 'acct', 'visitor', 'resS2', 'guardS2', 'pending']) await assertFails(callCreate(u));
    await assertFails(callCreate('guard', 'k8', { viewerUid: 'admin' }));
    await assertFails(callCreate('guard', 'k8', { offer: SDP('answer') }));
    await assertFails(callCreate('guard', 'k8', { offer: { type: 'offer', sdp: 'x'.repeat(20001) } }));
    await assertFails(callCreate('guard', 'k8', { answer: SDP('answer') }));
  });
  it('only the camera phone reads the list and answers; the viewer reads only their own call', async () => {
    await seedPaired();
    await assertSucceeds(getDocs(collection(ctx('res'), 'societies/s1/cameras/c1/calls')));
    await assertFails(getDocs(collection(ctx('guard'), 'societies/s1/cameras/c1/calls')));
    await assertSucceeds(getDoc(at('guard', 'societies/s1/cameras/c1/calls/k1')));
    await assertFails(getDoc(at('fac', 'societies/s1/cameras/c1/calls/k1')));
    await assertSucceeds(updateDoc(at('res', 'societies/s1/cameras/c1/calls/k1'), { answer: SDP('answer') }));
    await assertFails(updateDoc(at('res', 'societies/s1/cameras/c1/calls/k1'), { answer: SDP('offer') }));
    for (const u of ['guard', 'admin', 'res2']) await assertFails(updateDoc(at(u, 'societies/s1/cameras/c1/calls/k1'), { answer: SDP('answer') }));
    await assertFails(updateDoc(at('res', 'societies/s1/cameras/c1/calls/k1'), { viewerUid: 'res' }));
  });
  it('an unpaired camera lets nobody read calls as a camera phone', async () => {
    await seedPaired();
    await env.withSecurityRulesDisabled(async (c) => { await setDoc(doc(c.firestore(), 'societies/s1/cameras/c1'), camera()); });
    await assertFails(getDocs(collection(ctx('res'), 'societies/s1/cameras/c1/calls')));
  });
  it('network candidates: viewer writes one side, the camera the other, nobody else reads', async () => {
    await seedPaired();
    await assertSucceeds(setDoc(at('guard', 'societies/s1/cameras/c1/calls/k1/viewerCandidates/a'), { data: '{}' }));
    await assertFails(setDoc(at('fac', 'societies/s1/cameras/c1/calls/k1/viewerCandidates/b'), { data: '{}' }));
    await assertFails(setDoc(at('res', 'societies/s1/cameras/c1/calls/k1/viewerCandidates/c'), { data: '{}' }));
    await assertFails(setDoc(at('guard', 'societies/s1/cameras/c1/calls/k1/viewerCandidates/d'), { data: 'x'.repeat(2001) }));
    await assertSucceeds(setDoc(at('res', 'societies/s1/cameras/c1/calls/k1/cameraCandidates/a'), { data: '{}' }));
    await assertFails(setDoc(at('guard', 'societies/s1/cameras/c1/calls/k1/cameraCandidates/b'), { data: '{}' }));
    await assertSucceeds(getDocs(collection(ctx('res'), 'societies/s1/cameras/c1/calls/k1/viewerCandidates')));
    await assertSucceeds(getDocs(collection(ctx('guard'), 'societies/s1/cameras/c1/calls/k1/cameraCandidates')));
    for (const u of ['fac', 'admin', 'res2', 'resS2']) {
      await assertFails(getDocs(collection(ctx(u), 'societies/s1/cameras/c1/calls/k1/viewerCandidates')));
      await assertFails(getDocs(collection(ctx(u), 'societies/s1/cameras/c1/calls/k1/cameraCandidates')));
    }
  });
  it('either side can clean up a call; others cannot', async () => {
    await seedPaired();
    await assertFails(deleteDoc(at('fac', 'societies/s1/cameras/c1/calls/k1')));
    await assertFails(deleteDoc(at('res2', 'societies/s1/cameras/c1/calls/k1')));
    await assertSucceeds(deleteDoc(at('guard', 'societies/s1/cameras/c1/calls/k1')));
    await seedPaired();
    await assertSucceeds(deleteDoc(at('res', 'societies/s1/cameras/c1/calls/k1')));
  });
});

describe('camera heartbeat', () => {
  it('only the paired phone says it is sending or has stopped', async () => {
    await seedPaired();
    await assertSucceeds(updateDoc(at('res', 'societies/s1/cameras/c1'), { lastSeen: serverTimestamp() }));
    await assertSucceeds(updateDoc(at('res', 'societies/s1/cameras/c1'), { lastSeen: null }));
    await assertFails(updateDoc(at('res', 'societies/s1/cameras/c1'), { lastSeen: new Date(0) })); // not a made-up time
    await assertFails(updateDoc(at('res', 'societies/s1/cameras/c1'), { lastSeen: serverTimestamp(), name: 'X' }));
    for (const u of ['res2', 'guard', 'fac', 'admin', 'resS2']) await assertFails(updateDoc(at(u, 'societies/s1/cameras/c1'), { lastSeen: serverTimestamp() }));
  });
  it('the admin can clear it when unpairing but cannot invent a time', async () => {
    await seedPaired();
    await assertSucceeds(updateDoc(at('res', 'societies/s1/cameras/c1'), { lastSeen: serverTimestamp() }));
    await assertSucceeds(updateDoc(at('admin', 'societies/s1/cameras/c1'), { name: 'Renamed' })); // renaming keeps the time
    await assertFails(updateDoc(at('admin', 'societies/s1/cameras/c1'), { lastSeen: serverTimestamp() }));
    await assertSucceeds(updateDoc(at('admin', 'societies/s1/cameras/c1'), { cameraUid: '', pairCode: '', lastSeen: null }));
  });
  it('motion notices are allowed once an hour, by anyone who watches', async () => {
    const id = (aud: string) => `motionAlert_${aud}_${Math.floor(Date.now() / 3_600_000)}`;
    const n = (by: string, o: Record<string, unknown> = {}) => ({ audience: 'role:societyAdmin', type: 'motionAlert', title: 'Motion seen on Gate', body: 'x', complaintId: '', by, readBy: [], createdAt: serverTimestamp(), ...o });
    await assertSucceeds(setDoc(at('guard', `societies/s1/notifications/${id('admin')}`), n('guard')));
    await assertFails(setDoc(at('guard', `societies/s1/notifications/${id('admin')}`), n('guard'))); // a second one in the same hour
    await assertSucceeds(setDoc(at('guard', `societies/s1/notifications/${id('facility')}`), n('guard', { audience: 'role:facility' })));
    await assertFails(setDoc(at('visitor', `societies/s1/notifications/${id('admin')}x`), n('visitor')));
  });
  it('camera offline notices are allowed once every six hours', async () => {
    const id = (aud: string) => `cameraAlert_${aud}_${Math.floor(Date.now() / (6 * 3_600_000))}`;
    const n = (o: Record<string, unknown> = {}) => ({ audience: 'role:societyAdmin', type: 'cameraAlert', title: 'A camera is offline', body: 'Gate', complaintId: '', by: 'admin', readBy: [], createdAt: serverTimestamp(), ...o });
    await assertSucceeds(setDoc(at('admin', `societies/s1/notifications/${id('admin')}`), n()));
    await assertFails(setDoc(at('admin', `societies/s1/notifications/${id('admin')}`), n()));
    await assertFails(setDoc(at('admin', `societies/s1/notifications/cameraAlert_admin_${Math.floor(Date.now() / 3_600_000)}`), n()));
  });
});

