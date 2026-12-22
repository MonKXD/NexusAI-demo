import { Timestamp, collection, deleteDoc, doc, onSnapshot, query, serverTimestamp, where, writeBatch, type DocumentData } from 'firebase/firestore';
import type { Profile } from '../auth/types';
import { commitOfflineSafe } from '../data/service';
import { getFirebase } from '../firebase/config';
import { sendPushAll } from '../push/send';
import { KEEP_DAYS, DAY_MS, STATUSES, arrivedText, checkParcel, type Parcel, type ParcelStatus } from './types';

const col = (sid: string, name: string) => collection(getFirebase().db, 'societies', sid, name);
const ms = (v: unknown) => (v as Timestamp | null | undefined)?.toMillis?.() ?? null;
const toParcel = (id: string, d: DocumentData): Parcel => ({
  id, flat: String(d.flat ?? ''), ownerUid: String(d.ownerUid ?? ''), ownerName: String(d.ownerName ?? ''), courier: String(d.courier ?? ''), note: String(d.note ?? ''), shelf: String(d.shelf ?? ''),
  photo: String(d.photo ?? ''), status: (STATUSES as readonly string[]).includes(d.status) ? (d.status as ParcelStatus) : 'waiting', createdBy: String(d.createdBy ?? ''), createdByName: String(d.createdByName ?? ''),
  createdAt: ms(d.createdAt) ?? Date.now(), receivedAt: ms(d.receivedAt), collectedAt: ms(d.collectedAt), collectedBy: String(d.collectedBy ?? ''),
});

/**
 * A resident sees their own parcels. The guard, admin and facility manager see every parcel still expected or waiting, plus those
 * collected in the last 30 days. (Two small queries so no extra index is needed.)
 */
export function watchParcels(me: Profile, cb: (l: Parcel[]) => void, onError: (e: Error) => void, now = Date.now()) {
  if (me.role === 'resident') return onSnapshot(query(col(me.societyId, 'parcels'), where('ownerUid', '==', me.uid)), (s) => cb(s.docs.map((d) => toParcel(d.id, d.data({ serverTimestamps: 'estimate' })))), onError);
  let open: Parcel[] = []; let done: Parcel[] = [];
  const push = () => { const seen = new Set<string>(); cb([...open, ...done].filter((p) => !seen.has(p.id) && !!seen.add(p.id))); };
  const a = onSnapshot(query(col(me.societyId, 'parcels'), where('status', 'in', ['expected', 'waiting'])), (s) => { open = s.docs.map((d) => toParcel(d.id, d.data({ serverTimestamps: 'estimate' }))); push(); }, onError);
  const b = onSnapshot(query(col(me.societyId, 'parcels'), where('collectedAt', '>=', Timestamp.fromMillis(now - KEEP_DAYS * DAY_MS))), (s) => { done = s.docs.map((d) => toParcel(d.id, d.data({ serverTimestamps: 'estimate' }))); push(); }, onError);
  return () => { a(); b(); };
}

export interface NewParcel { courier: string; note: string; shelf: string; photo: string }

/** The guard logs a parcel that has arrived for a resident, and tells that resident in the same all-or-nothing write. */
export async function logParcel(me: Profile, owner: { uid: string; name: string; flat: string }, input: NewParcel): Promise<void> {
  const bad = checkParcel(input.courier, input.note, input.shelf);
  if (bad) throw new Error(bad);
  const batch = writeBatch(getFirebase().db);
  const ref = doc(col(me.societyId, 'parcels'));
  const data = { flat: owner.flat, ownerUid: owner.uid, ownerName: owner.name, courier: input.courier.trim(), note: input.note.trim(), shelf: input.shelf.trim(), photo: input.photo, status: 'waiting', createdBy: me.uid, createdByName: me.name, createdAt: serverTimestamp(), receivedAt: serverTimestamp(), collectedAt: null, collectedBy: '' };
  batch.set(ref, data);
  const n = doc(col(me.societyId, 'notifications'));
  batch.set(n, { audience: `uid:${owner.uid}`, type: 'parcelArrived', ...arrivedText({ ...data }), complaintId: ref.id, by: me.uid, readBy: [], createdAt: serverTimestamp() });
  await commitOfflineSafe(batch, 'The parcel could not be saved');
  sendPushAll(me.societyId, [n.id]);
}

/** The guard receives a parcel the resident said was expected, adding where it is kept and an optional photo. */
export async function receiveExpected(me: Profile, p: Parcel, shelf: string, photo: string): Promise<void> {
  const bad = checkParcel(p.courier, p.note, shelf);
  if (bad) throw new Error(bad);
  const batch = writeBatch(getFirebase().db);
  batch.update(doc(col(me.societyId, 'parcels'), p.id), { status: 'waiting', shelf: shelf.trim(), photo, receivedAt: serverTimestamp() });
  const n = doc(col(me.societyId, 'notifications'));
  batch.set(n, { audience: `uid:${p.ownerUid}`, type: 'parcelArrived', ...arrivedText({ ...p, shelf }), complaintId: p.id, by: me.uid, readBy: [], createdAt: serverTimestamp() });
  await commitOfflineSafe(batch, 'The parcel could not be saved');
  sendPushAll(me.societyId, [n.id]);
}

/** A resident says a parcel is expected. The guard sees it and matches it at the gate. */
export async function expectParcel(me: Profile, input: { courier: string; note: string }): Promise<void> {
  const bad = checkParcel(input.courier, input.note, '');
  if (bad) throw new Error(bad);
  const batch = writeBatch(getFirebase().db);
  batch.set(doc(col(me.societyId, 'parcels')), { flat: me.flat, ownerUid: me.uid, ownerName: me.name, courier: input.courier.trim(), note: input.note.trim(), shelf: '', photo: '', status: 'expected', createdBy: me.uid, createdByName: me.name, createdAt: serverTimestamp(), receivedAt: null, collectedAt: null, collectedBy: '' });
  await commitOfflineSafe(batch, 'The expected parcel could not be saved');
}

export async function cancelExpected(me: Profile, p: Parcel): Promise<void> {
  await deleteDoc(doc(col(me.societyId, 'parcels'), p.id));
}

export async function markCollected(me: Profile, p: Parcel): Promise<void> {
  const batch = writeBatch(getFirebase().db);
  batch.update(doc(col(me.societyId, 'parcels'), p.id), { status: 'collected', collectedAt: serverTimestamp(), collectedBy: me.name });
  await commitOfflineSafe(batch, 'The parcel could not be marked collected');
}
