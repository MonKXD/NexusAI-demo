import { Timestamp, collection, deleteDoc, doc, getDoc, getDocs, setDoc, limit, onSnapshot, orderBy, query, serverTimestamp, where, writeBatch, type DocumentData } from 'firebase/firestore';
import type { Profile } from '../auth/types';
import { commitOfflineSafe } from '../data/service';
import { getFirebase } from '../firebase/config';
import { sendPushAll } from '../push/send';
import { isHelperPhoto } from './photo';
import { KINDS, arrivalText, makeCode, type Helper, type HelperRow, type Kind } from './types';

const col = (sid: string, name: string) => collection(getFirebase().db, 'societies', sid, name);
const ms = (v: unknown) => (v as Timestamp | null | undefined)?.toMillis?.() ?? null;

const toHelper = (id: string, d: DocumentData): Helper => ({
  id, name: String(d.name ?? ''), kind: (KINDS as readonly string[]).includes(d.kind) ? d.kind : 'other', phone: String(d.phone ?? ''), code: String(d.code ?? id), flat: String(d.flat ?? ''),
  createdBy: String(d.createdBy ?? ''), createdByName: String(d.createdByName ?? ''), active: d.active === true,
});
const toRow = (id: string, d: DocumentData): HelperRow => ({
  id, helperId: String(d.helperId ?? ''), helperName: String(d.helperName ?? ''), kind: String(d.kind ?? ''), flat: String(d.flat ?? ''), owner: d.owner ?? null, guardName: String(d.guardName ?? ''),
  result: d.result === 'in' || d.result === 'out' ? d.result : 'denied', reason: String(d.reason ?? ''), at: ms(d.at) ?? Date.now(),
});

/** A resident sees their own helpers; the guard and admin see all. Matches firestore.rules. */
export function watchHelpers(me: Profile, cb: (l: Helper[]) => void, onError: (e: Error) => void) {
  const q = me.role === 'resident' ? query(col(me.societyId, 'helpers'), where('createdBy', '==', me.uid)) : query(col(me.societyId, 'helpers'));
  return onSnapshot(q, (s) => cb(s.docs.map((d) => toHelper(d.id, d.data())).sort((a, b) => a.name.localeCompare(b.name))), onError);
}

export function watchHelperLog(me: Profile, cb: (l: HelperRow[]) => void, onError: (e: Error) => void) {
  const q = me.role === 'resident'
    ? query(col(me.societyId, 'helperLog'), where('owner', '==', me.uid))
    : query(col(me.societyId, 'helperLog'), orderBy('at', 'desc'), limit(150));
  return onSnapshot(q, (s) => cb(s.docs.map((d) => toRow(d.id, d.data({ serverTimestamps: 'estimate' }))).sort((a, b) => b.at - a.at).slice(0, 300)), onError);
}

/** Registers a helper with a fresh code. A code that is already taken is refused by the rules, so we try another one. Needs internet. */
export async function createHelper(me: Profile, input: { name: string; kind: Kind; phone: string }): Promise<string> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new Error('You need an internet connection to make a pass code.');
  const { db } = getFirebase();
  let last: unknown;
  for (let i = 0; i < 8; i++) {
    const code = makeCode();
    const batch = writeBatch(db);
    batch.set(doc(col(me.societyId, 'helpers'), code), {
      name: input.name.trim(), kind: input.kind, phone: input.phone.trim(), code, flat: me.flat, createdBy: me.uid, createdByName: me.name, active: true, createdAt: serverTimestamp(),
    });
    try { await batch.commit(); return code; } catch (e) { last = e; if ((e as { code?: string }).code !== 'permission-denied') break; }
  }
  throw last instanceof Error ? last : new Error('Could not make a pass code. Try again.');
}

export async function setHelperActive(me: Profile, h: Helper, active: boolean) {
  const batch = writeBatch(getFirebase().db);
  batch.update(doc(col(me.societyId, 'helpers'), h.id), { active });
  await commitOfflineSafe(batch, `${h.name} could not be ${active ? 'resumed' : 'stopped'}`);
}

export async function findHelper(societyId: string, code: string): Promise<Helper | null> {
  try {
    const snap = await getDoc(doc(col(societyId, 'helpers'), code));
    return snap.exists() ? toHelper(snap.id, snap.data()) : null;
  } catch { return null; }
}

/** Logs one move. For "in" the resident is told in the same all-or-nothing write. */
export async function logMove(me: Profile, h: Helper | null, code: string, result: 'in' | 'out' | 'denied', reason = '') {
  const { db } = getFirebase();
  const batch = writeBatch(db);
  const log = doc(col(me.societyId, 'helperLog'));
  batch.set(log, {
    helperId: (h?.id ?? code).slice(0, 12), helperName: h?.name ?? 'Unknown', kind: h?.kind ?? '', flat: h?.flat ?? '', owner: h?.createdBy ?? null,
    guardUid: me.uid, guardName: me.name, result, reason: reason.slice(0, 80), at: serverTimestamp(),
  });
  let told: string[] = [];
  if (result === 'in' && h) {
    const n = doc(col(me.societyId, 'notifications'));
    told = [n.id];
    batch.set(n, { audience: `uid:${h.createdBy}`, type: 'helperArrival', ...arrivalText(h), complaintId: log.id, by: me.uid, readBy: [], createdAt: serverTimestamp() });
  }
  await commitOfflineSafe(batch, 'The gate entry could not be saved');
  sendPushAll(me.societyId, told);
}

// ---- Phase 30: helper photo (own record, so the guard can only fetch one by its code, never list them) ----

/** The resident's own helper photos, by pass code. */
export function watchHelperPhotos(me: Profile, cb: (m: Record<string, string>) => void, onError: (e: Error) => void) {
  return onSnapshot(query(col(me.societyId, 'helperPhotos'), where('ownerUid', '==', me.uid)), (s) => {
    const m: Record<string, string> = {};
    for (const d of s.docs) { const p = d.data().photo; if (isHelperPhoto(p)) m[d.id] = p; }
    cb(m);
  }, onError);
}
export async function saveHelperPhoto(me: Profile, h: Pick<Helper, 'id'>, photo: string): Promise<void> {
  if (!isHelperPhoto(photo)) throw new Error('That photo is not usable.');
  await setDoc(doc(col(me.societyId, 'helperPhotos'), h.id), { photo, ownerUid: me.uid, updatedAt: serverTimestamp() });
}
export async function removeHelperPhoto(me: Profile, h: Pick<Helper, 'id'>): Promise<void> {
  await deleteDoc(doc(col(me.societyId, 'helperPhotos'), h.id));
}
/** For the guard, after a valid code: the photo, or null when there is none (or it cannot be read). */
export async function findHelperPhoto(societyId: string, code: string): Promise<string | null> {
  try { const s = await getDoc(doc(col(societyId, 'helperPhotos'), code)); const p = s.exists() ? s.data().photo : null; return isHelperPhoto(p) ? p : null; } catch { return null; }
}

/** Every gate entry for this resident's helpers (the app filters one month from it). A single-field query, so no index is needed. */
export async function loadMyHelperLog(me: Profile): Promise<HelperRow[]> {
  const s = await getDocs(query(col(me.societyId, 'helperLog'), where('owner', '==', me.uid)));
  return s.docs.map((d) => toRow(d.id, d.data()));
}
