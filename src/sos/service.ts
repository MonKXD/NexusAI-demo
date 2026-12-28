import { collection, deleteDoc, runTransaction, doc, onSnapshot, setDoc, query, serverTimestamp, where, writeBatch, type Timestamp } from 'firebase/firestore';
import type { Profile } from '../auth/types';
import { addAudit } from '../audit/service';
import { commitOfflineSafe } from '../data/service';
import { getFirebase } from '../firebase/config';
import { sendPushAll } from '../push/send';
import { SOS_SLOT_MS, MAX_NUMBERS, REPLY_SLOTS, SOS_ROLES, checkNumber, locId, parseSosId, replyId, replyNotice, round5, sosDocId, sosSlot, sosText, validLoc, type EmergencyNumber, type SosLocation, type SosReply, type SosRole } from './types';

/** The neighbouring slot to try once if the server refuses ours: the next one late in a slot (a press that crossed the boundary), else the previous one (a phone clock running ahead). */
export const altSlot = (now: number): number => {
  const slot = sosSlot(now);
  return now - slot * SOS_SLOT_MS >= SOS_SLOT_MS / 2 ? slot + 1 : slot - 1;
};

/**
 * Tells the admin, facility manager and guard. Returns how many roles were told (0 = nothing was saved) and the 2-minute slot of the first one.
 * `onTold` is called each time one of them has been told, with everyone told so far, so the screen need not wait for all three.
 * It can also be called after this function has returned: a slow alert that arrives after the time limit has still been sent.
 * It never queues for later: an SOS that arrives an hour late is worse than none, so while offline it fails at once.
 * The server decides the slot from its own clock, so if ours is refused we try the neighbouring slot once.
 */
export async function raiseSosSlot(me: Profile, now = Date.now(), timeoutMs = 10_000, onTold?: (roles: SosRole[], slot: number) => void): Promise<{ count: number; slot: number }> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return { count: 0, slot: sosSlot(now) };
  const { db } = getFirebase();
  const text = sosText(me);
  const told: SosRole[] = [];
  let first = sosSlot(now);
  const tell = (role: SosRole, at: number, id: string) => {
    if (told.includes(role)) return;
    if (!told.length) first = sosSlot(at);
    told.push(role);
    sendPushAll(me.societyId, [id]);
    onTold?.([...told], first);
  };
  const tryOne = async (role: SosRole, at: number): Promise<boolean> => {
    const id = sosDocId(role, me.uid, at);
    const data = { audience: `role:${role}`, type: 'sosAlert', ...text, complaintId: '', by: me.uid, readBy: [], createdAt: serverTimestamp() };
    try {
      // A transaction goes straight to the server (it never waits in the offline write queue, and a refusal does not hold up the next try).
      const saved = runTransaction(db, async (tx) => { tx.set(doc(db, 'societies', me.societyId, 'notifications', id), data); }).then(() => tell(role, at, id));
      await Promise.race([saved, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), timeoutMs))]);
      return true;
    } catch { return told.includes(role); /* refused (pressed again within 2 minutes, or our clock is off) or not confirmed */ }
  };
  const alt = altSlot(now) * SOS_SLOT_MS;
  await Promise.all(SOS_ROLES.map(async (role) => { if (!(await tryOne(role, now))) await tryOne(role, alt); }));
  return { count: told.length, slot: first };
}

export async function raiseSos(me: Profile, now = Date.now(), timeoutMs = 10_000): Promise<number> {
  return (await raiseSosSlot(me, now, timeoutMs)).count;
}

export function watchEmergency(me: Profile, cb: (l: EmergencyNumber[]) => void, onError: (e: Error) => void) {
  return onSnapshot(doc(getFirebase().db, 'societies', me.societyId, 'settings', 'emergency'), (s) => {
    const raw = s.exists() ? (s.data().items as unknown) : [];
    cb(Array.isArray(raw) ? raw.flatMap((x) => (x && typeof x.label === 'string' && typeof x.phone === 'string' && !checkNumber(x.label, x.phone) ? [{ label: x.label, phone: x.phone }] : [])).slice(0, MAX_NUMBERS) : []);
  }, onError);
}

export async function saveEmergency(me: Profile, items: EmergencyNumber[]) {
  const batch = writeBatch(getFirebase().db);
  batch.set(doc(getFirebase().db, 'societies', me.societyId, 'settings', 'emergency'), { items: items.slice(0, MAX_NUMBERS).map((i) => ({ label: i.label.trim(), phone: i.phone.trim() })), updatedBy: me.uid, updatedAt: serverTimestamp() });
  addAudit(batch, me, 'emergency-numbers', `${items.length} society emergency number${items.length === 1 ? '' : 's'} saved`);
  await commitOfflineSafe(batch, 'The emergency numbers could not be saved');
}

// ---- Phase 28: replies ----
const repliesCol = (sid: string) => collection(getFirebase().db, 'societies', sid, 'sosReplies');

/** The replies of the last hour. The person who pressed SOS sees only their own; staff who get SOS alerts see all. */
export function watchSosReplies(me: Profile, cb: (l: SosReply[]) => void, onError: (e: Error) => void, now = Date.now()) {
  const min = sosSlot(now) - REPLY_SLOTS;
  const staff = (SOS_ROLES as readonly string[]).includes(me.role);
  const q = staff ? query(repliesCol(me.societyId), where('slot', '>=', min)) : query(repliesCol(me.societyId), where('senderUid', '==', me.uid));
  return onSnapshot(q, (s) => cb(s.docs.map((d) => {
    const x = d.data({ serverTimestamps: 'estimate' });
    return { id: d.id, senderUid: String(x.senderUid ?? ''), slot: Number(x.slot ?? 0), responderUid: String(x.responderUid ?? ''), responderName: String(x.responderName ?? ''), responderRole: String(x.responderRole ?? ''), status: x.status === 'resolved' ? 'resolved' as const : 'onit' as const, updatedAtMs: (x.updatedAt as Timestamp | undefined)?.toMillis() ?? 0 };
  }).filter((r) => r.slot >= min)), onError);
}

/** "I'm on it": saves the reply, tells the person who pressed SOS, and records it, all in one write. */
export async function replyOnIt(me: Profile, noticeId: string): Promise<void> {
  const p = parseSosId(noticeId);
  if (!p || p.role !== me.role) throw new Error('not an SOS for you');
  const { db } = getFirebase();
  const id = replyId(p.senderUid, p.slot, me.uid);
  const batch = writeBatch(db);
  batch.set(doc(db, 'societies', me.societyId, 'sosReplies', id), { senderUid: p.senderUid, slot: p.slot, responderUid: me.uid, responderName: me.name, responderRole: me.role, status: 'onit', createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  const nid = `sosreply_${id}`;
  const n = replyNotice({ responderName: me.name, responderRole: me.role });
  batch.set(doc(db, 'societies', me.societyId, 'notifications', nid), { audience: `uid:${p.senderUid}`, type: 'sosReply', ...n, complaintId: id, by: me.uid, readBy: [], createdAt: serverTimestamp() });
  addAudit(batch, me, 'sos-reply', `${me.name} (${me.role}) is on an SOS`);
  await commitOfflineSafe(batch, 'Your reply could not be saved');
  sendPushAll(me.societyId, [nid]);
}

export async function undoReply(me: Profile, r: Pick<SosReply, 'id'>): Promise<void> {
  const batch = writeBatch(getFirebase().db);
  batch.delete(doc(getFirebase().db, 'societies', me.societyId, 'sosReplies', r.id));
  addAudit(batch, me, 'sos-reply', `${me.name} took back an SOS reply`);
  await commitOfflineSafe(batch, 'Your reply could not be changed');
}

export async function resolveReply(me: Profile, r: Pick<SosReply, 'id'>): Promise<void> {
  const batch = writeBatch(getFirebase().db);
  batch.update(doc(getFirebase().db, 'societies', me.societyId, 'sosReplies', r.id), { status: 'resolved', updatedAt: serverTimestamp() });
  addAudit(batch, me, 'sos-reply', `${me.name} marked an SOS resolved`);
  await commitOfflineSafe(batch, 'Your reply could not be changed');
}
// ---- Phase 29: share location ----
const locsCol = (sid: string) => collection(getFirebase().db, 'societies', sid, 'sosLocations');

/** Saves the position the person chose to share, for the SOS pressed in `slot`. Responders read it; it is hidden after an hour. */
export async function shareLocation(me: Profile, slot: number, lat: number, lng: number, accM: number): Promise<void> {
  if (!validLoc(lat, lng, accM)) throw new Error('bad position');
  await setDoc(doc(getFirebase().db, 'societies', me.societyId, 'sosLocations', locId(me.uid, slot)), { senderUid: me.uid, slot, lat: round5(lat), lng: round5(lng), accM: Math.round(accM), createdAt: serverTimestamp() });
}
export async function stopSharing(me: Profile, slot: number): Promise<void> {
  await deleteDoc(doc(getFirebase().db, 'societies', me.societyId, 'sosLocations', locId(me.uid, slot)));
}
/** Shared locations of the last hour. Staff who get SOS alerts see all; everyone else only their own. */
export function watchSosLocations(me: Profile, cb: (l: SosLocation[]) => void, onError: (e: Error) => void, now = Date.now()) {
  const min = sosSlot(now) - REPLY_SLOTS;
  const staff = (SOS_ROLES as readonly string[]).includes(me.role);
  const q = staff ? query(locsCol(me.societyId), where('slot', '>=', min)) : query(locsCol(me.societyId), where('senderUid', '==', me.uid));
  return onSnapshot(q, (s) => cb(s.docs.flatMap((d) => {
    const x = d.data({ serverTimestamps: 'estimate' });
    if (!validLoc(x.lat, x.lng, x.accM) || typeof x.slot !== 'number' || x.slot < min) return [];
    return [{ id: d.id, senderUid: String(x.senderUid ?? ''), slot: x.slot, lat: x.lat as number, lng: x.lng as number, accM: x.accM as number, atMs: (x.createdAt as Timestamp | undefined)?.toMillis() ?? Date.now() }];
  })), onError);
}
/** Records that a responder opened someone's shared location. Best effort: it never stops them from reaching the map. */
export async function logLocationView(me: Profile): Promise<void> {
  const batch = writeBatch(getFirebase().db);
  addAudit(batch, me, 'sos-location', `${me.name} (${me.role}) opened a shared SOS location`);
  await commitOfflineSafe(batch, 'The view could not be recorded');
}
