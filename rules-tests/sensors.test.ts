import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { addDoc, collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

let env: RulesTestEnvironment;
const P = (o: Record<string, unknown>) => ({ name: 'X', email: 'x@example.com', phone: '9', societyId: 's1', flat: 'A-1', status: 'active', role: 'resident', ...o });
const USERS: Record<string, Record<string, unknown>> = {
  dev1: P({ role: 'device' }),
  dev2: P({ role: 'device' }),
  devS2: P({ role: 'device', societyId: 's2' }),
  devPending: P({ role: 'device', status: 'pending' }),
  res: P({}), admin: P({ role: 'societyAdmin' }), fac: P({ role: 'facility' }), maint: P({ role: 'maintenance' }),
  guard: P({ role: 'guard' }), acct: P({ role: 'accountant' }), visitor: P({ role: 'visitor' }), pending: P({ status: 'pending' }),
  resS2: P({ societyId: 's2' }), super: P({ role: 'superAdmin' }),
};
const ctx = (u: string) => env.authenticatedContext(u, { email: `${u}@example.com` }).firestore();
const reading = (uid: string, o: Record<string, unknown> = {}) => ({
  deviceId: uid, uptimeMs: 12345, demo: false, voltage: 230.1, current: 2.4, power: 551, energy: 12.3, flowRate: 4.5, totalWater: 120,
  pressure: 2.7, tankLevel: 72, turbidityVoltage: 3.9, fireDetected: false, receivedAt: serverTimestamp(), ...o,
});
const L = (u: string, id: string, sid = 's1') => doc(ctx(u), `societies/${sid}/sensorLatest/${id}`);

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-nexus-rules', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
});
afterAll(async () => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore();
    await setDoc(doc(db, 'societies/s1'), { name: 'S1' });
    await setDoc(doc(db, 'societies/s2'), { name: 'S2' });
    for (const [u, d] of Object.entries(USERS)) await setDoc(doc(db, 'users', u), d);
    await setDoc(doc(db, 'societies/s1/sensorLatest/dev1'), { ...reading('dev1'), receivedAt: new Date() });
    await setDoc(doc(db, 'societies/s1/sensorHistory/h1'), { ...reading('dev1'), receivedAt: new Date() });
  });
});

describe('a device writing its own readings', () => {
  it('can write its own latest reading, repeatedly', async () => {
    await assertSucceeds(setDoc(L('dev1', 'dev1'), reading('dev1')));
    await assertSucceeds(setDoc(L('dev1', 'dev1'), reading('dev1', { uptimeMs: 99999 })));
  });
  it('accepts null for sensors that are missing or invalid', async () => {
    await assertSucceeds(setDoc(L('dev1', 'dev1'), reading('dev1', { voltage: null, current: null, power: null, tankLevel: null, fireDetected: null })));
  });
  it('can add history entries', async () => {
    await assertSucceeds(addDoc(collection(ctx('dev1'), 'societies/s1/sensorHistory'), reading('dev1')));
  });
  it('cannot write another device\'s document, or claim another device id', async () => {
    await assertFails(setDoc(L('dev1', 'dev2'), reading('dev1')));
    await assertFails(setDoc(L('dev1', 'dev1'), reading('dev2')));
    await assertFails(addDoc(collection(ctx('dev1'), 'societies/s1/sensorHistory'), reading('dev2')));
  });
  it('cannot write into another society', async () => {
    await assertFails(setDoc(L('devS2', 'devS2', 's1'), reading('devS2')));
  });
  it('a pending device account cannot write', async () => {
    await assertFails(setDoc(L('devPending', 'devPending'), reading('devPending')));
  });
  it.each([
    ['text instead of a number', { voltage: '230' }],
    ['an extra field', { note: 'hi' }],
    ['a fire flag that is not true, false or null', { fireDetected: 'no' }],
    ['a tank level above 100', { tankLevel: 120 }],
    ['a negative tank level', { tankLevel: -1 }],
    ['a made-up time', { receivedAt: new Date(2020, 1, 1) }],
    ['a negative uptime', { uptimeMs: -5 }],
    ['demo that is not a boolean', { demo: 'yes' }],
  ])('refuses %s', async (_n, o) => {
    await assertFails(setDoc(L('dev1', 'dev1'), reading('dev1', o)));
  });
  it('cannot delete, and history cannot be edited or deleted', async () => {
    await assertFails(deleteDoc(L('dev1', 'dev1')));
    await assertFails(updateDoc(doc(ctx('dev1'), 'societies/s1/sensorHistory/h1'), { power: 1 }));
    await assertFails(deleteDoc(doc(ctx('dev1'), 'societies/s1/sensorHistory/h1')));
  });
});

describe('people never write sensor data', () => {
  it.each(['res', 'admin', 'fac', 'maint', 'guard', 'acct', 'visitor', 'pending', 'super'])('%s cannot write a reading', async (u) => {
    await assertFails(setDoc(L(u, u), reading(u)));
    await assertFails(setDoc(L(u, 'dev1'), reading('dev1')));
    await assertFails(addDoc(collection(ctx(u), 'societies/s1/sensorHistory'), reading(u)));
  });
  it('signed-out people cannot write or read', async () => {
    const db = env.unauthenticatedContext().firestore();
    await assertFails(setDoc(doc(db, 'societies/s1/sensorLatest/dev1'), reading('dev1')));
    await assertFails(getDoc(doc(db, 'societies/s1/sensorLatest/dev1')));
  });
});

describe('who can read sensor data', () => {
  it.each(['res', 'admin', 'fac', 'maint', 'guard', 'acct', 'super'])('%s can read latest and history', async (u) => {
    await assertSucceeds(getDoc(L(u, 'dev1')));
    await assertSucceeds(getDocs(collection(ctx(u), 'societies/s1/sensorLatest')));
    await assertSucceeds(getDocs(collection(ctx(u), 'societies/s1/sensorHistory')));
  });
  it.each(['visitor', 'pending', 'resS2', 'devS2'])('%s cannot read', async (u) => {
    await assertFails(getDoc(L(u, 'dev1')));
    await assertFails(getDocs(collection(ctx(u), 'societies/s1/sensorLatest')));
  });
});
