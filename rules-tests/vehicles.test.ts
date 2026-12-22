import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

let env: RulesTestEnvironment;
const P = (o: Record<string, unknown>) => ({ name: 'X', email: 'x@example.com', phone: '9', societyId: 's1', flat: 'A-1', status: 'active', role: 'resident', ...o });
const USERS: Record<string, Record<string, unknown>> = {
  res: P({ name: 'Asha' }), mate: P({ name: 'Anil' }), res2: P({ name: 'Ben', flat: 'B 2' }), resS2: P({ societyId: 's2' }), admin: P({ role: 'societyAdmin', name: 'Adm' }), adminS2: P({ role: 'societyAdmin', societyId: 's2' }),
  guard: P({ role: 'guard', name: 'Gita' }), guardS2: P({ role: 'guard', societyId: 's2' }), fac: P({ role: 'facility' }), acct: P({ role: 'accountant' }), visitor: P({ role: 'visitor' }),
};
const dbOf = (u: string) => env.authenticatedContext(u, { email: `${u}@example.com` }).firestore();
const vp = (id: string) => `societies/s1/vehicles/${id}`;
const sp = (id: string) => `societies/s1/vehicleSlots/${id}`;
const veh = (o: Record<string, unknown> = {}) => ({ plate: 'MH 12 AB 1234', kind: 'car', make: 'Honda City', colour: 'White', parking: 'B-14', sticker: 'S-77', flat: 'A-1', flatKey: 'a1', ownerUid: 'res', ownerName: 'Asha', slot: 1, createdAt: serverTimestamp(), ...o });
const seedV = (id: string, slot: number, o: Record<string, unknown> = {}) => env.withSecurityRulesDisabled(async (c) => {
  const d = c.firestore();
  await setDoc(doc(d, vp(id)), { ...veh({ slot }), createdAt: new Date(), ...o });
  await setDoc(doc(d, sp(`${(o.flatKey as string) ?? 'a1'}_${slot}`)), { plate: id });
});
/** Registers a vehicle the way the app does: the vehicle and its slot in one write. */
const register = async (u: string, id: string, o: Record<string, unknown> = {}) => {
  const d = dbOf(u); const b = writeBatch(d);
  const data = veh(o);
  b.set(doc(d, vp(id)), data); b.set(doc(d, sp(`${data.flatKey}_${data.slot}`)), { plate: id });
  return b.commit();
};

beforeAll(async () => { env = await initializeTestEnvironment({ projectId: 'demo-nexus-rules', firestore: { rules: readFileSync('firestore.rules', 'utf8') } }); });
afterAll(async () => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => {
    const d = c.firestore();
    await setDoc(doc(d, 'societies/s1'), { name: 'S1' }); await setDoc(doc(d, 'societies/s2'), { name: 'S2' });
    for (const [u, x] of Object.entries(USERS)) await setDoc(doc(d, 'users', u), x);
  });
});

describe('vehicles: registering', () => {
  it('a resident registers a vehicle with its slot in one write; the flat key ignores spaces and dashes', async () => {
    await assertSucceeds(register('res', 'MH12AB1234'));
  });
  it('flat names with a space register under a key without it', async () => {
    await assertSucceeds(register('res2', 'KA01XY9999', { plate: 'KA 01 XY 9999', flat: 'B 2', flatKey: 'b2', ownerUid: 'res2', ownerName: 'Ben' }));
  });
  it('a flat can hold three vehicles and not a fourth, even by a flat-mate', async () => {
    await assertSucceeds(register('res', 'AAAA0001', { slot: 1, plate: 'AAAA0001' }));
    await assertSucceeds(register('res', 'AAAA0002', { slot: 2, plate: 'AAAA0002' }));
    await assertSucceeds(register('mate', 'AAAA0003', { slot: 3, plate: 'AAAA0003', ownerUid: 'mate', ownerName: 'Anil' }));
    await assertFails(register('res', 'AAAA0004', { slot: 3, plate: 'AAAA0004' })); // slot 3 is taken
    await assertFails(register('res', 'AAAA0005', { slot: 4, plate: 'AAAA0005' })); // no fourth slot
    await assertFails(register('res', 'AAAA0006', { slot: 0, plate: 'AAAA0006' }));
  });
  it('a plate can be registered only once in the society', async () => {
    await assertSucceeds(register('res', 'MH12AB1234'));
    await assertFails(register('res2', 'MH12AB1234', { flat: 'B 2', flatKey: 'b2', ownerUid: 'res2', ownerName: 'Ben' }));
  });
  it('refuses a vehicle without its slot, a slot without its vehicle, or a slot for a different plate or flat', async () => {
    await assertFails(setDoc(doc(dbOf('res'), vp('MH12AB1234')), veh()));
    await assertFails(setDoc(doc(dbOf('res'), sp('a1_1')), { plate: 'MH12AB1234' }));
    const d = dbOf('res'); const b = writeBatch(d);
    b.set(doc(d, vp('MH12AB1234')), veh()); b.set(doc(d, sp('a1_1')), { plate: 'OTHER0001' });
    await assertFails(b.commit());
    const d2 = dbOf('res'); const b2 = writeBatch(d2);
    b2.set(doc(d2, vp('MH12AB1234')), veh()); b2.set(doc(d2, sp('z9_1')), { plate: 'MH12AB1234' });
    await assertFails(b2.commit());
  });
  it('refuses another person\'s flat, owner or name, and a plate that does not match its id', async () => {
    await assertFails(register('res', 'MH12AB1234', { flat: 'B 2', flatKey: 'b2' }));
    await assertFails(register('res', 'MH12AB1234', { ownerUid: 'res2' }));
    await assertFails(register('res', 'MH12AB1234', { ownerName: 'Ben' }));
    await assertFails(register('res', 'MH12AB1234', { plate: 'KA 01 XY 9999' }));
    await assertFails(register('res', 'MH12AB1234', { createdAt: new Date() }));
  });
  it('refuses a bad id, a bad kind, long text, extra fields', async () => {
    await assertFails(register('res', 'ab', { plate: 'ab' }));
    await assertFails(register('res', 'mh12ab1234'));
    await assertFails(register('res', 'MH12AB1234', { kind: 'boat' }));
    await assertFails(register('res', 'MH12AB1234', { make: 'x'.repeat(41) }));
    await assertFails(register('res', 'MH12AB1234', { colour: 'x'.repeat(31) }));
    await assertFails(register('res', 'MH12AB1234', { parking: 'x'.repeat(21) }));
    await assertFails(register('res', 'MH12AB1234', { sticker: 'x'.repeat(21) }));
    await assertFails(register('res', 'MH12AB1234', { extra: 1 }));
  });
  it('the guard, admin, facility, accountant, visitors and other societies cannot register', async () => {
    for (const u of ['guard', 'admin', 'fac', 'acct', 'visitor', 'resS2']) await assertFails(register(u, 'MH12AB1234', { ownerUid: u, ownerName: USERS[u].name as string }));
  });
});

describe('vehicles: reading and the gate check', () => {
  beforeEach(async () => { await seedV('MH12AB1234', 1); await seedV('KA01XY9999', 1, { flat: 'B 2', flatKey: 'b2', ownerUid: 'res2', ownerName: 'Ben' }); });
  it('the guard looks up one plate with get, but cannot list', async () => {
    await assertSucceeds(getDoc(doc(dbOf('guard'), vp('MH12AB1234'))));
    await assertSucceeds(getDoc(doc(dbOf('guard'), vp('NOPE0000')))); // a missing plate is a normal answer: "Not registered"
    await assertFails(getDocs(collection(dbOf('guard'), 'societies/s1/vehicles')));
    await assertFails(getDocs(query(collection(dbOf('guard'), 'societies/s1/vehicles'), where('ownerUid', '==', 'res'))));
  });
  it('the owner reads and lists their own vehicles only; the admin lists all', async () => {
    await assertSucceeds(getDoc(doc(dbOf('res'), vp('MH12AB1234'))));
    await assertFails(getDoc(doc(dbOf('res'), vp('KA01XY9999'))));
    await assertSucceeds(getDocs(query(collection(dbOf('res'), 'societies/s1/vehicles'), where('ownerUid', '==', 'res'))));
    await assertFails(getDocs(collection(dbOf('res'), 'societies/s1/vehicles')));
    await assertFails(getDoc(doc(dbOf('mate'), vp('MH12AB1234')))); // a flat-mate does not see another resident's vehicle
    await assertSucceeds(getDocs(collection(dbOf('admin'), 'societies/s1/vehicles')));
  });
  it('facility, accountant, visitors and other societies read nothing', async () => {
    for (const u of ['fac', 'acct', 'visitor', 'resS2', 'guardS2', 'adminS2']) await assertFails(getDoc(doc(dbOf(u), vp('MH12AB1234'))));
  });
});

describe('vehicles: editing and removing', () => {
  beforeEach(async () => { await seedV('MH12AB1234', 1); });
  it('the owner and the admin change the details, never the plate, flat, owner or slot', async () => {
    await assertSucceeds(updateDoc(doc(dbOf('res'), vp('MH12AB1234')), { colour: 'Black', parking: 'C-1' }));
    await assertSucceeds(updateDoc(doc(dbOf('admin'), vp('MH12AB1234')), { sticker: 'S-1', kind: 'bike' }));
    for (const o of [{ plate: 'X' }, { flat: 'Z-9' }, { ownerUid: 'res2' }, { slot: 2 }, { ownerName: 'Z' }, { kind: 'boat' }, { make: 'x'.repeat(41) }]) await assertFails(updateDoc(doc(dbOf('res'), vp('MH12AB1234')), o));
  });
  it('others cannot edit', async () => { for (const u of ['mate', 'res2', 'guard', 'fac', 'visitor', 'adminS2']) await assertFails(updateDoc(doc(dbOf(u), vp('MH12AB1234')), { colour: 'Red' })); });
  it('removing a vehicle must also free its slot; the owner and the admin may', async () => {
    await assertFails(deleteDoc(doc(dbOf('res'), vp('MH12AB1234')))); // slot left behind
    const d = dbOf('res'); const b = writeBatch(d); b.delete(doc(d, vp('MH12AB1234'))); b.delete(doc(d, sp('a1_1')));
    await assertSucceeds(b.commit());
    await assertSucceeds(register('res', 'ZZZZ0001', { plate: 'ZZZZ0001', slot: 1 })); // the slot is free again
    const a = dbOf('admin'); const ba = writeBatch(a); ba.delete(doc(a, vp('ZZZZ0001'))); ba.delete(doc(a, sp('a1_1')));
    await assertSucceeds(ba.commit());
  });
  it('a slot cannot be freed on its own, and others cannot remove', async () => {
    const d = dbOf('res');
    await assertFails(deleteDoc(doc(d, sp('a1_1'))));
    for (const u of ['mate', 'res2', 'guard', 'fac']) { const x = dbOf(u); const b = writeBatch(x); b.delete(doc(x, vp('MH12AB1234'))); b.delete(doc(x, sp('a1_1'))); await assertFails(b.commit()); }
  });
});
