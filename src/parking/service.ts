import { collection, doc, onSnapshot, query, serverTimestamp, writeBatch } from 'firebase/firestore';
import type { Profile } from '../auth/types';
import { commitOfflineSafe } from '../data/service';
import { getFirebase } from '../firebase/config';

export interface ParkingSlot { id: string; label: string; kind: 'resident' | 'visitor'; flat: string; occupied: boolean; note: string; passId: string; visitorName: string }

const col = (sid: string) => collection(getFirebase().db, 'societies', sid, 'parkingSlots');

export function watchParking(me: Profile, cb: (l: ParkingSlot[]) => void, onError: (e: Error) => void) {
  return onSnapshot(query(col(me.societyId)), (s) => cb(s.docs.map((d) => ({ id: d.id, label: String(d.data().label), kind: d.data().kind === 'visitor' ? 'visitor' as const : 'resident' as const, flat: String(d.data().flat ?? ''), occupied: d.data().occupied === true, note: String(d.data().note ?? ''), passId: String(d.data().passId ?? ''), visitorName: String(d.data().visitorName ?? '') })).sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }))), onError);
}

export async function addSlot(me: Profile, label: string, kind: 'resident' | 'visitor', flat: string) {
  const { db } = getFirebase();
  const batch = writeBatch(db);
  batch.set(doc(col(me.societyId)), { label: label.trim(), kind, flat: kind === 'resident' ? flat.trim() : '', occupied: false, note: '', passId: '', visitorName: '', updatedBy: me.uid, updatedAt: serverTimestamp() });
  await commitOfflineSafe(batch, `Slot ${label.trim()} could not be saved`);
}

export async function assignSlot(me: Profile, s: ParkingSlot, flat: string) {
  const { db } = getFirebase();
  const batch = writeBatch(db);
  batch.set(doc(col(me.societyId), s.id), { label: s.label, kind: s.kind, flat: flat.trim(), occupied: s.occupied, note: s.note, passId: s.passId, visitorName: s.visitorName, updatedBy: me.uid, updatedAt: serverTimestamp() });
  await commitOfflineSafe(batch, 'The assignment could not be saved');
}

export async function removeSlot(me: Profile, s: ParkingSlot) {
  const { db } = getFirebase();
  const batch = writeBatch(db);
  batch.delete(doc(col(me.societyId), s.id));
  await commitOfflineSafe(batch, 'The slot could not be removed');
}

/** Guard: mark a visitor slot in use (with a short vehicle note) or free. Always a manual mark, never sensor data. */
export async function markSlot(me: Profile, s: ParkingSlot, occupied: boolean, note: string) {
  const { db } = getFirebase();
  const batch = writeBatch(db);
  batch.update(doc(col(me.societyId), s.id), { occupied, note: occupied ? note.trim().slice(0, 40) : '', ...(occupied ? {} : { passId: '', visitorName: '' }), updatedBy: me.uid, updatedAt: serverTimestamp() });
  await commitOfflineSafe(batch, 'The parking mark could not be saved');
}

/** Guard: put a visitor's pass on a free visitor bay. The bay shows the visitor's name and is marked in use. */
export async function assignPassToBay(me: Profile, s: ParkingSlot, pass: { id: string; visitorName: string }, vehicle: string) {
  const { db } = getFirebase();
  const batch = writeBatch(db);
  batch.update(doc(col(me.societyId), s.id), { occupied: true, note: vehicle.trim().slice(0, 40), passId: pass.id, visitorName: pass.visitorName.slice(0, 60), updatedBy: me.uid, updatedAt: serverTimestamp() });
  await commitOfflineSafe(batch, 'The bay could not be assigned');
}

export type ParkingFilter = 'all' | 'free' | 'inuse';
export interface ParkingSummary { total: number; free: number; inUse: number; visitorFree: number; visitorTotal: number }
export function summarise(slots: ParkingSlot[]): ParkingSummary {
  const visitor = slots.filter((s) => s.kind === 'visitor');
  return { total: slots.length, free: slots.filter((s) => !s.occupied).length, inUse: slots.filter((s) => s.occupied).length, visitorFree: visitor.filter((s) => !s.occupied).length, visitorTotal: visitor.length };
}
export function filterSlots(slots: ParkingSlot[], kind: 'all' | 'resident' | 'visitor', status: ParkingFilter, q: string): ParkingSlot[] {
  const t = q.trim().toLowerCase();
  return slots.filter((s) => (kind === 'all' || s.kind === kind) && (status === 'all' || (status === 'free' ? !s.occupied : s.occupied))
    && (!t || [s.label, s.flat, s.note, s.visitorName].some((x) => x.toLowerCase().includes(t))));
}
