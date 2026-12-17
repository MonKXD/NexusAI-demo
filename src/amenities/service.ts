import { collection, doc, onSnapshot, query, runTransaction, serverTimestamp, where, writeBatch } from 'firebase/firestore';
import type { Profile } from '../auth/types';
import { commitOfflineSafe } from '../data/service';
import { getFirebase } from '../firebase/config';
import { bookingId, slotId, type Amenity, type Booking } from './types';

const col = (sid: string, name: string) => collection(getFirebase().db, 'societies', sid, name);

export function watchAmenities(me: Profile, cb: (l: Amenity[]) => void, onError: (e: Error) => void) {
  return onSnapshot(query(col(me.societyId, 'amenities')), (s) => cb(s.docs.map((d) => ({ id: d.id, name: String(d.data().name), openTime: String(d.data().openTime), closeTime: String(d.data().closeTime), slotMinutes: Number(d.data().slotMinutes), capacity: Number(d.data().capacity), active: d.data().active === true, cover: String(d.data().cover ?? '') })).sort((a, b) => a.name.localeCompare(b.name))), onError);
}

/** Counts of booked people per slot for one date. */
export function watchCounts(me: Profile, date: string, cb: (m: Map<string, number>) => void, onError: (e: Error) => void) {
  return onSnapshot(query(col(me.societyId, 'slotCounts'), where('date', '==', date)), (s) => cb(new Map(s.docs.map((d) => [d.id, Number(d.data().count)]))), onError);
}

export function toBooking(id: string, d: Record<string, unknown>): Booking {
  return { id, amenityId: String(d.amenityId), amenityName: String(d.amenityName), date: String(d.date), start: String(d.start), end: String(d.end), uid: String(d.uid), name: String(d.name), flat: String(d.flat), status: d.status === 'cancelled' ? 'cancelled' : 'booked' };
}

/** Residents see their own bookings; the admin sees all. */
export function watchBookings(me: Profile, cb: (l: Booking[]) => void, onError: (e: Error) => void) {
  const q = me.role === 'resident' ? query(col(me.societyId, 'bookings'), where('uid', '==', me.uid)) : query(col(me.societyId, 'bookings'));
  return onSnapshot(q, (s) => cb(s.docs.map((d) => toBooking(d.id, d.data())).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))), onError);
}

export async function saveAmenity(me: Profile, id: string | null, a: Omit<Amenity, 'id'>) {
  const { db } = getFirebase();
  const batch = writeBatch(db);
  const { cover, ...rest } = a;
  batch.set(id ? doc(col(me.societyId, 'amenities'), id) : doc(col(me.societyId, 'amenities')), { ...rest, ...(cover ? { cover } : {}), name: a.name.trim() });
  await commitOfflineSafe(batch, `${a.name.trim()} could not be saved`);
}

/**
 * Booking needs the live counter, so it is a transaction and needs a connection (it is refused, not queued, while offline).
 * The booking and the counter change together; the security rules check both.
 */
export async function bookSlot(me: Profile, a: Amenity, date: string, start: string, end: string) {
  const { db } = getFirebase();
  const sref = doc(col(me.societyId, 'slotCounts'), slotId(a.id, date, start));
  const bref = doc(col(me.societyId, 'bookings'), bookingId(a.id, date, start, me.uid));
  await runTransaction(db, async (tx) => {
    const [slot, mine] = await Promise.all([tx.get(sref), tx.get(bref)]);
    const count = slot.exists() ? Number(slot.data().count) : 0;
    if (mine.exists() && mine.data().status === 'booked') throw new Error('already-booked');
    if (count >= a.capacity) throw new Error('slot-full');
    tx.set(bref, { amenityId: a.id, amenityName: a.name, date, start, end, uid: me.uid, name: me.name, flat: me.flat, status: 'booked', createdAt: serverTimestamp() });
    if (slot.exists()) tx.update(sref, { count: count + 1 });
    else tx.set(sref, { amenityId: a.id, date, start, count: 1 });
  });
}

export async function cancelBooking(me: Profile, b: Booking) {
  const { db } = getFirebase();
  const sref = doc(col(me.societyId, 'slotCounts'), slotId(b.amenityId, b.date, b.start));
  const bref = doc(col(me.societyId, 'bookings'), b.id);
  await runTransaction(db, async (tx) => {
    const slot = await tx.get(sref);
    const count = slot.exists() ? Number(slot.data().count) : 1;
    tx.update(bref, { status: 'cancelled' });
    tx.update(sref, { count: Math.max(0, count - 1) });
  });
}

export function bookingProblem(e: unknown): string {
  const m = (e as Error)?.message ?? '';
  if (m === 'slot-full') return 'That slot has just filled up. Pick another.';
  if (m === 'already-booked') return 'You already have this slot.';
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'Booking needs an internet connection. Try again when you are online.';
  if ((e as { code?: string })?.code === 'permission-denied') return 'That booking is not allowed (the slot may be full or closed).';
  return 'Could not book. Check your connection and try again.';
}
