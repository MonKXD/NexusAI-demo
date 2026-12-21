import { doc, onSnapshot, serverTimestamp, writeBatch } from 'firebase/firestore';
import type { Profile } from '../auth/types';
import { addAudit } from '../audit/service';
import { commitOfflineSafe } from '../data/service';
import { getFirebase } from '../firebase/config';
import { sendPushAll } from '../push/send';
import { MAX_NUMBERS, SOS_ROLES, checkNumber, sosDocId, sosText, type EmergencyNumber } from './types';

/**
 * Tells the admin, facility manager and guard. Returns how many roles were told (0 = nothing was saved).
 * It never queues for later: an SOS that arrives an hour late is worse than none, so while offline it fails at once.
 */
export async function raiseSos(me: Profile, now = Date.now(), timeoutMs = 10_000): Promise<number> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 0;
  const { db } = getFirebase();
  const text = sosText(me);
  const ids: string[] = [];
  const tasks = SOS_ROLES.map(async (role) => {
    const id = sosDocId(role, me.uid, now);
    const batch = writeBatch(db);
    batch.set(doc(db, 'societies', me.societyId, 'notifications', id), { audience: `role:${role}`, type: 'sosAlert', ...text, complaintId: '', by: me.uid, readBy: [], createdAt: serverTimestamp() });
    try {
      await Promise.race([batch.commit(), new Promise((_, no) => setTimeout(() => no(new Error('timeout')), timeoutMs))]);
      ids.push(id);
    } catch { /* refused (pressed again within 2 minutes) or not confirmed */ }
  });
  await Promise.all(tasks);
  sendPushAll(me.societyId, ids);
  return ids.length;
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
