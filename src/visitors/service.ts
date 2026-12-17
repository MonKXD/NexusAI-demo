import { Timestamp, collection, doc, getDoc, onSnapshot, orderBy, query, serverTimestamp, where, writeBatch, limit, type DocumentData } from 'firebase/firestore';
import type { Profile } from '../auth/types';
import { commitOfflineSafe } from '../data/service';
import { getFirebase } from '../firebase/config';
import type { LogRow, NewPassInput, Pass } from './types';

const col = (sid: string, name: string) => collection(getFirebase().db, 'societies', sid, name);
const ms = (v: unknown) => (v as Timestamp | null | undefined)?.toMillis?.() ?? null;

export function toPass(id: string, d: DocumentData): Pass {
  return {
    id, visitorName: String(d.visitorName), visitorPhone: String(d.visitorPhone ?? ''), purpose: String(d.purpose ?? ''), flat: String(d.flat), createdBy: String(d.createdBy), createdByName: String(d.createdByName ?? ''),
    validFrom: ms(d.validFrom) ?? 0, validUntil: ms(d.validUntil) ?? 0, maxEntries: Number(d.maxEntries), entries: Number(d.entries), status: d.status === 'cancelled' ? 'cancelled' : 'active',
    lastEntryAt: ms(d.lastEntryAt),
  };
}
const toLog = (id: string, d: DocumentData): LogRow => ({
  id, passId: String(d.passId), visitorName: String(d.visitorName), flat: String(d.flat ?? ''), guardName: String(d.guardName), result: d.result, reason: String(d.reason ?? ''), at: ms(d.at) ?? Date.now(),
});

/** Residents see their own passes; the guard and admin see all of the society's. Matches firestore.rules. */
export function watchPasses(me: Profile, cb: (l: Pass[]) => void, onError: (e: Error) => void) {
  const q = me.role === 'resident' ? query(col(me.societyId, 'passes'), where('createdBy', '==', me.uid)) : query(col(me.societyId, 'passes'));
  return onSnapshot(q, (s) => cb(s.docs.map((d) => toPass(d.id, d.data({ serverTimestamps: 'estimate' }))).sort((a, b) => b.validFrom - a.validFrom)), onError);
}

export function watchLog(me: Profile, cb: (l: LogRow[]) => void, onError: (e: Error) => void) {
  const q = me.role === 'resident'
    ? query(col(me.societyId, 'visitLog'), where('passOwner', '==', me.uid))
    : query(col(me.societyId, 'visitLog'), orderBy('at', 'desc'), limit(50));
  return onSnapshot(q, (s) => cb(s.docs.map((d) => toLog(d.id, d.data({ serverTimestamps: 'estimate' }))).sort((a, b) => b.at - a.at).slice(0, 50)), onError);
}

export async function createPass(me: Profile, i: NewPassInput): Promise<string> {
  const { db } = getFirebase();
  const ref = doc(col(me.societyId, 'passes'));
  const batch = writeBatch(db);
  batch.set(ref, {
    visitorName: i.visitorName.trim(), ...(i.phone?.trim() ? { visitorPhone: i.phone.trim() } : {}), purpose: i.purpose.trim(), flat: me.flat, createdBy: me.uid, createdByName: me.name,
    validFrom: Timestamp.fromMillis(i.from), validUntil: Timestamp.fromMillis(i.until), maxEntries: i.entries, entries: 0, status: 'active', createdAt: serverTimestamp(),
  });
  await commitOfflineSafe(batch, `The pass for ${i.visitorName.trim()} could not be saved`);
  return ref.id;
}

export async function cancelPass(me: Profile, p: Pass) {
  const { db } = getFirebase();
  const batch = writeBatch(db);
  batch.update(doc(col(me.societyId, 'passes'), p.id), { status: 'cancelled' });
  await commitOfflineSafe(batch, 'The pass could not be cancelled');
}

/** Looks a pass up on the server (or the device cache when offline). Null if it does not exist or may not be read. */
export async function findPass(societyId: string, passId: string): Promise<Pass | null> {
  try {
    const snap = await getDoc(doc(col(societyId, 'passes'), passId));
    return snap.exists() ? toPass(snap.id, snap.data()) : null;
  } catch {
    return null;
  }
}

const base = (me: Profile, p: Pass | null, passId: string) => ({
  passId, passOwner: p?.createdBy ?? null, visitorName: p?.visitorName ?? 'Unknown', flat: p?.flat ?? '', guardUid: me.uid, guardName: me.name, at: serverTimestamp(),
});

/** One entry: counts it on the pass and writes the log row in the same all-or-nothing write. */
export async function recordEntry(me: Profile, p: Pass) {
  const { db } = getFirebase();
  const batch = writeBatch(db);
  batch.update(doc(col(me.societyId, 'passes'), p.id), { entries: p.entries + 1, lastEntryAt: serverTimestamp() });
  batch.set(doc(col(me.societyId, 'visitLog')), { ...base(me, p, p.id), result: 'entry' });
  await commitOfflineSafe(batch, `Entry for ${p.visitorName} could not be recorded`);
}

export async function recordExit(me: Profile, p: Pass) {
  const { db } = getFirebase();
  const batch = writeBatch(db);
  batch.set(doc(col(me.societyId, 'visitLog')), { ...base(me, p, p.id), result: 'exit' });
  await commitOfflineSafe(batch, 'The exit could not be recorded');
}

export async function recordDenied(me: Profile, p: Pass | null, passId: string, reason: string) {
  const { db } = getFirebase();
  const batch = writeBatch(db);
  batch.set(doc(col(me.societyId, 'visitLog')), { ...base(me, p, passId.slice(0, 60)), result: 'denied', reason: reason.slice(0, 80) });
  await commitOfflineSafe(batch, 'The refusal could not be recorded');
}
