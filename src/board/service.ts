import { collection, doc, onSnapshot, query, serverTimestamp, where, writeBatch, type DocumentData, type Timestamp } from 'firebase/firestore';
import type { Profile } from '../auth/types';
import { commitOfflineSafe } from '../data/service';
import { getFirebase } from '../firebase/config';
import { sendPushAll } from '../push/send';
import { AUDIENCES, alertText, type Audience, type BoardNotice } from './types';

const col = (sid: string) => collection(getFirebase().db, 'societies', sid, 'notices');
const toNotice = (id: string, d: DocumentData): BoardNotice => ({
  id, title: String(d.title ?? ''), body: String(d.body ?? ''), audience: (AUDIENCES as readonly string[]).includes(d.audience) ? d.audience : 'all',
  startDay: String(d.startDay ?? ''), endDay: String(d.endDay ?? ''), pinned: d.pinned === true, urgent: d.urgent === true, createdByName: String(d.createdByName ?? ''),
  createdAtMs: (d.createdAt as Timestamp | null | undefined)?.toMillis?.() ?? Date.now(),
});

export const canPost = (me: Pick<Profile, 'role'>) => me.role === 'societyAdmin' || me.role === 'facility';

/** Managers see every notice (to edit them). Everyone else asks only for "all" and their own role, which is all the rules allow. */
export function watchBoard(me: Profile, cb: (l: BoardNotice[]) => void, onError: (e: Error) => void) {
  const q = canPost(me) ? query(col(me.societyId)) : query(col(me.societyId), where('audience', 'in', ['all', me.role]));
  return onSnapshot(q, { includeMetadataChanges: true }, (s) => cb(s.docs.map((d) => toNotice(d.id, d.data({ serverTimestamps: 'estimate' })))), onError);
}

export interface NoticeForm { title: string; body: string; audience: Audience; startDay: string; endDay: string; pinned: boolean; urgent: boolean }

/** Roles that get a phone alert for an audience. */
export const alertRoles = (a: Audience): Audience[] => (a === 'all' ? AUDIENCES.filter((x) => x !== 'all') : [a]);

export async function postNotice(me: Profile, f: NoticeForm, alert: boolean) {
  const batch = writeBatch(getFirebase().db);
  const ref = doc(col(me.societyId));
  batch.set(ref, { title: f.title.trim(), body: f.body.trim(), audience: f.audience, startDay: f.startDay, endDay: f.endDay, pinned: f.pinned, urgent: f.urgent, createdBy: me.uid, createdByName: me.name, createdAt: serverTimestamp() });
  const ids: string[] = [];
  if (alert) {
    for (const r of alertRoles(f.audience)) {
      const n = doc(collection(getFirebase().db, 'societies', me.societyId, 'notifications'));
      ids.push(n.id);
      batch.set(n, { audience: `role:${r}`, type: 'societyNotice', ...alertText(f), complaintId: ref.id, by: me.uid, readBy: [], createdAt: serverTimestamp() });
    }
  }
  await commitOfflineSafe(batch, 'The notice could not be posted');
  sendPushAll(me.societyId, ids);
}

export async function updateNotice(me: Profile, id: string, f: NoticeForm) {
  const batch = writeBatch(getFirebase().db);
  batch.update(doc(col(me.societyId), id), { title: f.title.trim(), body: f.body.trim(), audience: f.audience, startDay: f.startDay, endDay: f.endDay, pinned: f.pinned, urgent: f.urgent });
  await commitOfflineSafe(batch, 'The notice could not be changed');
}

export async function deleteNotice(me: Profile, id: string) {
  const batch = writeBatch(getFirebase().db);
  batch.delete(doc(col(me.societyId), id));
  await commitOfflineSafe(batch, 'The notice could not be removed');
}
