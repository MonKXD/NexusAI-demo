import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { Timestamp, collection, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

let env: RulesTestEnvironment;
const P = (o: Record<string, unknown>) => ({ name: 'X', email: 'x@example.com', phone: '9', societyId: 's1', flat: 'A-1', status: 'active', role: 'resident', ...o });
const USERS: Record<string, Record<string, unknown>> = {
  res: P({ name: 'Ravi', flat: 'A-1' }), res2: P({ name: 'Rita', flat: 'A-2' }), res3: P({ name: 'Third', flat: 'A-3' }), resS2: P({ societyId: 's2' }),
  admin: P({ role: 'societyAdmin', name: 'Asha' }), adminS2: P({ role: 'societyAdmin', societyId: 's2' }),
  guard: P({ role: 'guard', name: 'Gita' }), guardS2: P({ role: 'guard', societyId: 's2' }),
  fac: P({ role: 'facility' }), acct: P({ role: 'accountant' }), visitor: P({ role: 'visitor' }), pending: P({ status: 'pending' }),
  super: P({ role: 'superAdmin' }),
};
const ctx = (u: string) => env.authenticatedContext(u, { email: `${u}@example.com` }).firestore();
const at = (u: string, path: string) => doc(ctx(u), path);
const minutes = (m: number) => Timestamp.fromMillis(Date.now() + m * 60_000);

beforeAll(async () => { env = await initializeTestEnvironment({ projectId: 'demo-nexus-rules', firestore: { rules: readFileSync('firestore.rules', 'utf8') } }); });
afterAll(async () => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore();
    await setDoc(doc(db, 'societies/s1'), { name: 'S1' });
    await setDoc(doc(db, 'societies/s2'), { name: 'S2' });
    for (const [u, d] of Object.entries(USERS)) await setDoc(doc(db, 'users', u), d);
    await setDoc(doc(db, 'societies/s1/passes/p1'), { visitorName: 'Rahul', purpose: 'Dinner', flat: 'A-1', createdBy: 'res', createdByName: 'Ravi', validFrom: minutes(-30), validUntil: minutes(120), maxEntries: 1, entries: 0, status: 'active', createdAt: minutes(-40) });
    await setDoc(doc(db, 'societies/s1/passes/p2'), { visitorName: 'Rina', purpose: '', flat: 'A-2', createdBy: 'res2', createdByName: 'Rita', validFrom: minutes(-30), validUntil: minutes(120), maxEntries: 3, entries: 0, status: 'active', createdAt: minutes(-40) });
    await setDoc(doc(db, 'societies/s1/passes/future'), { visitorName: 'Later', purpose: '', flat: 'A-1', createdBy: 'res', createdByName: 'Ravi', validFrom: minutes(60), validUntil: minutes(120), maxEntries: 1, entries: 0, status: 'active', createdAt: minutes(-40) });
    await setDoc(doc(db, 'societies/s1/passes/expired'), { visitorName: 'Old', purpose: '', flat: 'A-1', createdBy: 'res', createdByName: 'Ravi', validFrom: minutes(-120), validUntil: minutes(-60), maxEntries: 1, entries: 0, status: 'active', createdAt: minutes(-140) });
    await setDoc(doc(db, 'societies/s1/passes/used'), { visitorName: 'Used', purpose: '', flat: 'A-1', createdBy: 'res', createdByName: 'Ravi', validFrom: minutes(-30), validUntil: minutes(120), maxEntries: 1, entries: 1, status: 'active', createdAt: minutes(-40) });
    await setDoc(doc(db, 'societies/s1/passes/cancelled'), { visitorName: 'Gone', purpose: '', flat: 'A-1', createdBy: 'res', createdByName: 'Ravi', validFrom: minutes(-30), validUntil: minutes(120), maxEntries: 1, entries: 0, status: 'cancelled', createdAt: minutes(-40) });
    await setDoc(doc(db, 'societies/s1/amenities/gym'), { name: 'Gym', openTime: '06:00', closeTime: '22:00', slotMinutes: 60, capacity: 2, active: true });
    await setDoc(doc(db, 'societies/s1/amenities/closed'), { name: 'Closed', openTime: '06:00', closeTime: '22:00', slotMinutes: 60, capacity: 2, active: false });
    await setDoc(doc(db, 'societies/s1/parkingSlots/v1'), { label: 'V-1', kind: 'visitor', flat: '', occupied: false, note: '', updatedBy: 'admin', updatedAt: new Date() });
    await setDoc(doc(db, 'societies/s1/parkingSlots/r1'), { label: 'R-1', kind: 'resident', flat: 'A-1', occupied: false, note: '', updatedBy: 'admin', updatedAt: new Date() });
  });
});

const newPass = (o: Record<string, unknown> = {}) => ({
  visitorName: 'Rahul', purpose: 'Dinner', flat: 'A-1', createdBy: 'res', createdByName: 'Ravi', validFrom: minutes(5), validUntil: minutes(300),
  maxEntries: 1, entries: 0, status: 'active', createdAt: serverTimestamp(), ...o,
});

describe('visitor passes: creating', () => {
  it('a resident can create a pass for their own flat', async () => { await assertSucceeds(setDoc(at('res', 'societies/s1/passes/new1'), newPass())); });
  it('a repeat-visitor pass can allow several entries over several days', async () => {
    await assertSucceeds(setDoc(at('res', 'societies/s1/passes/rep'), newPass({ maxEntries: 20, validUntil: minutes(60 * 24 * 14) })));
  });
  it('refuses a pass in someone else\'s name or flat', async () => {
    await assertFails(setDoc(at('res', 'societies/s1/passes/x'), newPass({ createdBy: 'res2' })));
    await assertFails(setDoc(at('res', 'societies/s1/passes/x'), newPass({ flat: 'A-2' })));
    await assertFails(setDoc(at('res', 'societies/s1/passes/x'), newPass({ createdByName: 'Someone' })));
  });
  it('refuses bad windows and limits', async () => {
    await assertFails(setDoc(at('res', 'societies/s1/passes/x'), newPass({ validUntil: minutes(1), validFrom: minutes(5) })));
    await assertFails(setDoc(at('res', 'societies/s1/passes/x'), newPass({ validFrom: minutes(-600), validUntil: minutes(-300) }))); // already over
    await assertFails(setDoc(at('res', 'societies/s1/passes/x'), newPass({ validUntil: minutes(60 * 24 * 40) }))); // over 31 days
    await assertFails(setDoc(at('res', 'societies/s1/passes/x'), newPass({ maxEntries: 0 })));
    await assertFails(setDoc(at('res', 'societies/s1/passes/x'), newPass({ maxEntries: 101 })));
    await assertFails(setDoc(at('res', 'societies/s1/passes/x'), newPass({ maxEntries: 1.5 })));
  });
  it('refuses a pass that starts already used, cancelled or with a made-up time', async () => {
    await assertFails(setDoc(at('res', 'societies/s1/passes/x'), newPass({ entries: 1 })));
    await assertFails(setDoc(at('res', 'societies/s1/passes/x'), newPass({ status: 'cancelled' })));
    await assertFails(setDoc(at('res', 'societies/s1/passes/x'), newPass({ createdAt: minutes(-5) })));
  });
  it('refuses empty or long names and extra fields', async () => {
    await assertFails(setDoc(at('res', 'societies/s1/passes/x'), newPass({ visitorName: '' })));
    await assertFails(setDoc(at('res', 'societies/s1/passes/x'), newPass({ visitorName: 'x'.repeat(61) })));
    await assertFails(setDoc(at('res', 'societies/s1/passes/x'), newPass({ admin: true })));
  });
  it('only residents create passes', async () => {
    for (const u of ['admin', 'guard', 'fac', 'acct', 'visitor', 'pending', 'resS2']) await assertFails(setDoc(at(u, 'societies/s1/passes/x'), newPass({ createdBy: u })));
  });
});

describe('visitor passes: reading', () => {
  it('the owner, admin, guard and super admin can read a pass', async () => {
    for (const u of ['res', 'admin', 'guard', 'super']) await assertSucceeds(getDoc(at(u, 'societies/s1/passes/p1')));
  });
  it('neighbours, other staff, visitors and other societies cannot', async () => {
    for (const u of ['res2', 'fac', 'acct', 'visitor', 'pending', 'resS2', 'guardS2', 'adminS2']) await assertFails(getDoc(at(u, 'societies/s1/passes/p1')));
  });
  it('a resident can list only their own passes', async () => {
    await assertSucceeds(getDocs(query(collection(ctx('res'), 'societies/s1/passes'), where('createdBy', '==', 'res'))));
    await assertFails(getDocs(collection(ctx('res'), 'societies/s1/passes')));
  });
  it('the guard and admin can list all passes', async () => {
    await assertSucceeds(getDocs(collection(ctx('guard'), 'societies/s1/passes')));
    await assertSucceeds(getDocs(collection(ctx('admin'), 'societies/s1/passes')));
  });
});

describe('visitor passes: cancelling and using', () => {
  it('the owner can cancel an active pass, only that', async () => {
    await assertSucceeds(updateDoc(at('res', 'societies/s1/passes/p1'), { status: 'cancelled' }));
    await assertFails(updateDoc(at('res', 'societies/s1/passes/p2'), { status: 'cancelled' })); // not theirs
  });
  it('the owner cannot change the window, limit or entries', async () => {
    await assertFails(updateDoc(at('res', 'societies/s1/passes/p1'), { maxEntries: 50 }));
    await assertFails(updateDoc(at('res', 'societies/s1/passes/p1'), { validUntil: minutes(9999) }));
    await assertFails(updateDoc(at('res', 'societies/s1/passes/p1'), { entries: 0, status: 'cancelled', visitorName: 'Other' }));
  });
  it('the guard can count one entry inside the window', async () => {
    await assertSucceeds(updateDoc(at('guard', 'societies/s1/passes/p1'), { entries: 1, lastEntryAt: serverTimestamp() }));
  });
  it('the guard cannot count entries past the limit, outside the window or on a cancelled pass', async () => {
    await assertFails(updateDoc(at('guard', 'societies/s1/passes/used'), { entries: 2, lastEntryAt: serverTimestamp() }));
    await assertFails(updateDoc(at('guard', 'societies/s1/passes/future'), { entries: 1, lastEntryAt: serverTimestamp() }));
    await assertFails(updateDoc(at('guard', 'societies/s1/passes/expired'), { entries: 1, lastEntryAt: serverTimestamp() }));
    await assertFails(updateDoc(at('guard', 'societies/s1/passes/cancelled'), { entries: 1, lastEntryAt: serverTimestamp() }));
  });
  it('the guard cannot count two at once, go backwards, or change anything else', async () => {
    await assertFails(updateDoc(at('guard', 'societies/s1/passes/p2'), { entries: 2, lastEntryAt: serverTimestamp() }));
    await assertFails(updateDoc(at('guard', 'societies/s1/passes/p1'), { entries: 1, lastEntryAt: serverTimestamp(), maxEntries: 9 }));
    await assertFails(updateDoc(at('guard', 'societies/s1/passes/p1'), { status: 'cancelled' }));
  });
  it('a guard of another society cannot use it', async () => {
    await assertFails(updateDoc(at('guardS2', 'societies/s1/passes/p1'), { entries: 1, lastEntryAt: serverTimestamp() }));
  });
  it('nobody deletes passes', async () => {
    for (const u of ['res', 'admin', 'guard', 'super']) await assertFails(deleteDoc(at(u, 'societies/s1/passes/p1')));
  });
});

const log = (o: Record<string, unknown> = {}) => ({ passId: 'p1', passOwner: 'res', visitorName: 'Rahul', flat: 'A-1', guardUid: 'guard', guardName: 'Gita', result: 'entry', at: serverTimestamp(), ...o });
describe('visitor log', () => {
  it('the guard can add rows', async () => {
    await assertSucceeds(setDoc(at('guard', 'societies/s1/visitLog/l1'), log()));
    await assertSucceeds(setDoc(at('guard', 'societies/s1/visitLog/l2'), log({ result: 'denied', reason: 'Expired', passOwner: null })));
  });
  it('refuses rows in another guard\'s name, a fake time, or an odd result', async () => {
    await assertFails(setDoc(at('guard', 'societies/s1/visitLog/l'), log({ guardUid: 'admin' })));
    await assertFails(setDoc(at('guard', 'societies/s1/visitLog/l'), log({ guardName: 'Someone' })));
    await assertFails(setDoc(at('guard', 'societies/s1/visitLog/l'), log({ at: minutes(-500) })));
    await assertFails(setDoc(at('guard', 'societies/s1/visitLog/l'), log({ result: 'ok' })));
  });
  it('nobody else writes the log, and it never changes', async () => {
    for (const u of ['res', 'admin', 'fac', 'acct', 'visitor']) await assertFails(setDoc(at(u, 'societies/s1/visitLog/lx'), log({ guardUid: u })));
    await env.withSecurityRulesDisabled(async (c) => setDoc(doc(c.firestore(), 'societies/s1/visitLog/l9'), log({ at: new Date() })));
    await assertFails(updateDoc(at('guard', 'societies/s1/visitLog/l9'), { result: 'exit' }));
    await assertFails(deleteDoc(at('guard', 'societies/s1/visitLog/l9')));
  });
  it('the owner sees their own visitors\' rows, not neighbours\'', async () => {
    await env.withSecurityRulesDisabled(async (c) => {
      await setDoc(doc(c.firestore(), 'societies/s1/visitLog/m1'), log({ at: new Date() }));
      await setDoc(doc(c.firestore(), 'societies/s1/visitLog/m2'), log({ passOwner: 'res2', at: new Date() }));
    });
    await assertSucceeds(getDoc(at('res', 'societies/s1/visitLog/m1')));
    await assertFails(getDoc(at('res', 'societies/s1/visitLog/m2')));
    await assertSucceeds(getDocs(query(collection(ctx('res'), 'societies/s1/visitLog'), where('passOwner', '==', 'res'))));
    await assertSucceeds(getDoc(at('admin', 'societies/s1/visitLog/m2')));
    await assertSucceeds(getDoc(at('guard', 'societies/s1/visitLog/m2')));
    await assertFails(getDoc(at('fac', 'societies/s1/visitLog/m2')));
  });
});

const amen = (o: Record<string, unknown> = {}) => ({ name: 'Pool', openTime: '06:00', closeTime: '21:00', slotMinutes: 30, capacity: 5, active: true, ...o });
describe('amenities', () => {
  it('members read, the admin writes', async () => {
    for (const u of ['res', 'guard', 'fac', 'acct', 'admin', 'super']) await assertSucceeds(getDoc(at(u, 'societies/s1/amenities/gym')));
    for (const u of ['visitor', 'pending', 'resS2']) await assertFails(getDoc(at(u, 'societies/s1/amenities/gym')));
    await assertSucceeds(setDoc(at('admin', 'societies/s1/amenities/pool'), amen()));
    for (const u of ['res', 'guard', 'fac', 'adminS2']) await assertFails(setDoc(at(u, 'societies/s1/amenities/pool'), amen()));
  });
  it('refuses bad hours, slot lengths, capacities and extra fields', async () => {
    for (const bad of [{ openTime: '25:00' }, { openTime: '9:00' }, { closeTime: '05:00' }, { slotMinutes: 5 }, { slotMinutes: 600 }, { slotMinutes: 20.5 }, { capacity: 0 }, { capacity: 500 }, { name: '' }, { active: 'yes' }, { extra: 1 }]) {
      await assertFails(setDoc(at('admin', 'societies/s1/amenities/pool'), amen(bad)));
    }
  });
  it('is never deleted', async () => { await assertFails(deleteDoc(at('admin', 'societies/s1/amenities/gym'))); });
});

const slot = (u: string, aid = 'gym', date = '2030-01-15', start = '10:00') => ({
  slotPath: `societies/s1/slotCounts/${aid}_${date}_${start}`, bookingPath: `societies/s1/bookings/${aid}_${date}_${start}_${u}`,
  booking: { amenityId: aid, amenityName: aid === 'gym' ? 'Gym' : 'Closed', date, start, end: '11:00', uid: u, name: USERS[u].name, flat: USERS[u].flat, status: 'booked', createdAt: serverTimestamp() },
});
async function book(u: string, aid = 'gym', date = '2030-01-15', start = '10:00', existing?: number) {
  const s = slot(u, aid, date, start);
  const db = ctx(u);
  const b = writeBatch(db);
  b.set(doc(db, s.bookingPath), s.booking);
  if (existing === undefined) b.set(doc(db, s.slotPath), { amenityId: aid, date, start, count: 1 });
  else b.update(doc(db, s.slotPath), { count: existing + 1 });
  return b.commit();
}
describe('booking an amenity slot (capacity enforced)', () => {
  it('you can look for your own booking before it exists, but not anyone else\'s', async () => {
    await assertSucceeds(getDoc(at('res', 'societies/s1/bookings/gym_2030-01-15_10:00_res')));
    await assertFails(getDoc(at('res', 'societies/s1/bookings/gym_2030-01-15_10:00_res2')));
    await assertSucceeds(getDoc(at('admin', 'societies/s1/bookings/gym_2030-01-15_10:00_res2')));
    await assertFails(getDoc(at('resS2', 'societies/s1/bookings/gym_2030-01-15_10:00_resS2')));
  });
  it('the first booking creates the counter at 1', async () => { await assertSucceeds(book('res')); });
  it('a second person books the same slot up to capacity, the third is refused', async () => {
    await assertSucceeds(book('res'));
    await assertSucceeds(book('res2', 'gym', '2030-01-15', '10:00', 1));
    await assertFails(book('res3', 'gym', '2030-01-15', '10:00', 2));
  });
  it('cannot book without raising the counter, or raise it by two', async () => {
    const s = slot('res'); const db = ctx('res');
    await assertFails(setDoc(doc(db, s.bookingPath), s.booking)); // booking alone
    const b = writeBatch(db); b.set(doc(db, s.bookingPath), s.booking); b.set(doc(db, s.slotPath), { amenityId: 'gym', date: '2030-01-15', start: '10:00', count: 2 });
    await assertFails(b.commit());
  });
  it('cannot raise the counter without a booking (blocking a slot for everyone)', async () => {
    await assertFails(setDoc(at('res', 'societies/s1/slotCounts/gym_2030-01-15_10:00'), { amenityId: 'gym', date: '2030-01-15', start: '10:00', count: 1 }));
  });
  it('cannot book twice for the same slot', async () => {
    await assertSucceeds(book('res'));
    await assertFails(book('res', 'gym', '2030-01-15', '10:00', 1));
  });
  it('cannot book in someone else\'s name or flat', async () => {
    const s = slot('res'); const db = ctx('res');
    const b = writeBatch(db); b.set(doc(db, s.bookingPath), { ...s.booking, name: 'Someone', flat: 'Z-9' }); b.set(doc(db, s.slotPath), { amenityId: 'gym', date: '2030-01-15', start: '10:00', count: 1 });
    await assertFails(b.commit());
  });
  it('cannot book outside opening hours, on a closed amenity, or with a bad date', async () => {
    for (const [aid, date, start] of [['gym', '2030-01-15', '23:00'], ['gym', '2030-01-15', '05:00'], ['closed', '2030-01-15', '10:00'], ['gym', '15-01-2030', '10:00']] as const) {
      await assertFails(book('res', aid, date, start));
    }
  });
  it('only residents book', async () => {
    for (const u of ['admin', 'guard', 'fac', 'acct', 'visitor', 'pending']) await assertFails(book(u));
  });
  it('a resident cancels their own booking and the counter goes down; they can book again', async () => {
    await assertSucceeds(book('res'));
    const s = slot('res'); const db = ctx('res');
    const c = writeBatch(db); c.update(doc(db, s.bookingPath), { status: 'cancelled' }); c.update(doc(db, s.slotPath), { count: 0 });
    await assertSucceeds(c.commit());
    const again = writeBatch(db); again.set(doc(db, s.bookingPath), s.booking); again.update(doc(db, s.slotPath), { count: 1 });
    await assertSucceeds(again.commit());
  });
  it('cannot cancel without lowering the counter, or lower it without cancelling', async () => {
    await assertSucceeds(book('res'));
    await assertFails(updateDoc(at('res', slot('res').bookingPath), { status: 'cancelled' }));
    await assertFails(updateDoc(at('res', slot('res').slotPath), { count: 0 }));
  });
  it('cannot cancel someone else\'s booking', async () => {
    await assertSucceeds(book('res'));
    const db = ctx('res2'); const s = slot('res');
    const c = writeBatch(db); c.update(doc(db, s.bookingPath), { status: 'cancelled' }); c.update(doc(db, s.slotPath), { count: 0 });
    await assertFails(c.commit());
  });
  it('people read only their own booking; the admin reads all; everyone can read counters', async () => {
    await assertSucceeds(book('res'));
    const s = slot('res');
    await assertSucceeds(getDoc(at('res', s.bookingPath)));
    await assertSucceeds(getDoc(at('admin', s.bookingPath)));
    await assertFails(getDoc(at('res2', s.bookingPath)));
    await assertSucceeds(getDoc(at('res2', s.slotPath)));
    await assertFails(getDoc(at('visitor', s.slotPath)));
  });
});

const park = (o: Record<string, unknown> = {}) => ({ label: 'V-2', kind: 'visitor', flat: '', occupied: false, note: '', updatedBy: 'admin', updatedAt: serverTimestamp(), ...o });
describe('parking (manual)', () => {
  it('members read, the admin writes', async () => {
    for (const u of ['res', 'guard', 'fac', 'acct']) await assertSucceeds(getDoc(at(u, 'societies/s1/parkingSlots/v1')));
    for (const u of ['visitor', 'pending', 'resS2']) await assertFails(getDoc(at(u, 'societies/s1/parkingSlots/v1')));
    await assertSucceeds(setDoc(at('admin', 'societies/s1/parkingSlots/v2'), park()));
    await assertSucceeds(setDoc(at('admin', 'societies/s1/parkingSlots/r2'), park({ label: 'R-2', kind: 'resident', flat: 'A-2' })));
    for (const u of ['res', 'guard', 'fac']) await assertFails(setDoc(at(u, 'societies/s1/parkingSlots/v3'), park({ updatedBy: u })));
  });
  it('the admin cannot fake the editor or the time', async () => {
    await assertFails(setDoc(at('admin', 'societies/s1/parkingSlots/v2'), park({ updatedBy: 'guard' })));
    await assertFails(setDoc(at('admin', 'societies/s1/parkingSlots/v2'), park({ updatedAt: minutes(-90) })));
    await assertFails(setDoc(at('admin', 'societies/s1/parkingSlots/v2'), park({ kind: 'reserved' })));
  });
  it('the guard marks a visitor slot occupied or free with a short note', async () => {
    await assertSucceeds(updateDoc(at('guard', 'societies/s1/parkingSlots/v1'), { occupied: true, note: 'MH12 AB 1234', updatedBy: 'guard', updatedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(at('guard', 'societies/s1/parkingSlots/v1'), { occupied: false, note: '', updatedBy: 'guard', updatedAt: serverTimestamp() }));
  });
  it('the guard cannot touch resident slots, labels or assignments', async () => {
    await assertFails(updateDoc(at('guard', 'societies/s1/parkingSlots/r1'), { occupied: true, note: '', updatedBy: 'guard', updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(at('guard', 'societies/s1/parkingSlots/v1'), { flat: 'A-9', occupied: true, note: '', updatedBy: 'guard', updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(at('guard', 'societies/s1/parkingSlots/v1'), { occupied: true, note: 'x'.repeat(41), updatedBy: 'guard', updatedAt: serverTimestamp() }));
    await assertFails(deleteDoc(at('guard', 'societies/s1/parkingSlots/v1')));
  });
  it('residents and other staff cannot mark slots', async () => {
    for (const u of ['res', 'fac', 'acct']) await assertFails(updateDoc(at(u, 'societies/s1/parkingSlots/v1'), { occupied: true, note: '', updatedBy: u, updatedAt: serverTimestamp() }));
  });
  it('the admin can remove a slot', async () => { await assertSucceeds(deleteDoc(at('admin', 'societies/s1/parkingSlots/v1'))); });
});

describe('amenity cover photos', () => {
  it('the admin may add a small JPEG data link; anything else is refused', async () => {
    const ok = 'data:image/jpeg;base64,' + 'A'.repeat(1000);
    await assertSucceeds(setDoc(at('admin', 'societies/s1/amenities/pool'), amen({ cover: ok })));
    await assertFails(setDoc(at('admin', 'societies/s1/amenities/pool'), amen({ cover: 'https://evil.example/x.png' })));
    await assertFails(setDoc(at('admin', 'societies/s1/amenities/pool'), amen({ cover: 'data:text/html;base64,AAAA' })));
    await assertFails(setDoc(at('admin', 'societies/s1/amenities/pool'), amen({ cover: 'data:image/jpeg;base64,' + 'A'.repeat(150_000) })));
    await assertFails(setDoc(at('admin', 'societies/s1/amenities/pool'), amen({ cover: 5 })));
    await assertFails(setDoc(at('res', 'societies/s1/amenities/pool'), amen({ cover: ok })));
  });
});

describe('household members, visitor phone and parking pass links (redesign additions)', () => {
  const member = (o: Record<string, unknown> = {}) => ({ ownerUid: 'res', flat: 'A-1', name: 'Meera', relation: 'Spouse', ...o });
  it('a resident lists their own household; members read names; nobody writes for someone else', async () => {
    await assertSucceeds(setDoc(at('res', 'societies/s1/householdMembers/m1'), member()));
    await assertSucceeds(getDoc(at('res2', 'societies/s1/householdMembers/m1')));
    await assertSucceeds(getDoc(at('guard', 'societies/s1/householdMembers/m1')));
    await assertFails(getDoc(at('visitor', 'societies/s1/householdMembers/m1')));
    await assertFails(getDoc(at('resS2', 'societies/s1/householdMembers/m1')));
    await assertFails(setDoc(at('res2', 'societies/s1/householdMembers/m2'), member()));          // not their uid
    await assertFails(setDoc(at('res', 'societies/s1/householdMembers/m3'), member({ flat: 'A-9' }))); // not their flat
    await assertFails(setDoc(at('res', 'societies/s1/householdMembers/m4'), member({ relation: 'Friend' })));
    await assertFails(setDoc(at('res', 'societies/s1/householdMembers/m5'), member({ name: '' })));
    await assertFails(setDoc(at('guard', 'societies/s1/householdMembers/m6'), member({ ownerUid: 'guard' })));
    await assertSucceeds(updateDoc(at('res', 'societies/s1/householdMembers/m1'), { name: 'Meera S', relation: 'Spouse' }));
    await assertFails(updateDoc(at('res2', 'societies/s1/householdMembers/m1'), { name: 'X' }));
    await assertFails(updateDoc(at('res', 'societies/s1/householdMembers/m1'), { flat: 'B-2' }));
    await assertFails(deleteDoc(at('res2', 'societies/s1/householdMembers/m1')));
    await assertSucceeds(deleteDoc(at('admin', 'societies/s1/householdMembers/m1')));
  });
  const passDoc = (o: Record<string, unknown> = {}) => ({ visitorName: 'Rahul', visitorPhone: '+91 98765 43210', purpose: '', flat: 'A-1', createdBy: 'res', createdByName: 'Ravi', validFrom: minutes(-1), validUntil: minutes(120), maxEntries: 1, entries: 0, status: 'active', createdAt: serverTimestamp(), ...o });
  it('a pass may carry a phone number made of digits only; the guard and admin read it, other residents cannot', async () => {
    await assertSucceeds(setDoc(at('res', 'societies/s1/passes/ph1'), passDoc()));
    await assertFails(setDoc(at('res', 'societies/s1/passes/ph2'), passDoc({ visitorPhone: 'call me <b>' })));
    await assertFails(setDoc(at('res', 'societies/s1/passes/ph3'), passDoc({ visitorPhone: 12345 })));
    await assertSucceeds(getDoc(at('guard', 'societies/s1/passes/ph1')));
    await assertSucceeds(getDoc(at('admin', 'societies/s1/passes/ph1')));
    await assertFails(getDoc(at('res2', 'societies/s1/passes/ph1')));
  });
  it('the guard links a pass to a visitor bay, and only the pass fields change', async () => {
    await env.withSecurityRulesDisabled(async (c) => { await setDoc(doc(c.firestore(), 'societies/s1/parkingSlots/v1'), { label: 'V-1', kind: 'visitor', flat: '', occupied: false, note: '', updatedBy: 'admin', updatedAt: minutes(-5) }); });
    await assertSucceeds(updateDoc(at('guard', 'societies/s1/parkingSlots/v1'), { occupied: true, note: 'KA01', passId: 'abc', visitorName: 'Rahul', updatedBy: 'guard', updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(at('guard', 'societies/s1/parkingSlots/v1'), { label: 'Hacked', updatedBy: 'guard', updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(at('res', 'societies/s1/parkingSlots/v1'), { passId: 'x', updatedBy: 'res', updatedAt: serverTimestamp() }));
  });
});
