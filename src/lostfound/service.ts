import { Timestamp, collection, deleteDoc, doc, onSnapshot, query, serverTimestamp, where, writeBatch, type DocumentData } from 'firebase/firestore';
import type { Profile } from '../auth/types';
import { commitOfflineSafe } from '../data/service';
import { getFirebase } from '../firebase/config';
import { sendPushAll } from '../push/send';
import { DAY_MS, KEEP_DAYS, checkItem, newText, returnedText, type LostItem, type LostKind } from './types';

const col = (sid: string, name: string) => collection(getFirebase().db, 'societies', sid, name);
const ms = (v: unknown) => (v as Timestamp | null | undefined)?.toMillis?.() ?? null;
const toItem = (id: string, d: DocumentData): LostItem => ({
  id, kind: d.kind === 'found' ? 'found' : 'lost', title: String(d.title ?? ''), description: String(d.description ?? ''), place: String(d.place ?? ''), date: String(d.date ?? ''),
  keptAt: String(d.keptAt ?? ''), photo: String(d.photo ?? ''), status: d.status === 'returned' ? 'returned' : 'open', createdBy: String(d.createdBy ?? ''),
  createdByName: String(d.createdByName ?? ''), createdAt: ms(d.createdAt) ?? Date.now(), closedAt: ms(d.closedAt), closedBy: String(d.closedBy ?? ''),
});

/** Everyone sees open items, plus items returned in the last 30 days. (Two small queries so no extra index is needed.) */
export function watchItems(me: Profile, cb: (l: LostItem[]) => void, onError: (e: Error) => void, now = Date.now()) {
  let open: LostItem[] = []; let done: LostItem[] = [];
  const push = () => { const seen = new Set<string>(); cb([...open, ...done].filter((p) => !seen.has(p.id) && !!seen.add(p.id))); };
  const a = onSnapshot(query(col(me.societyId, 'lostFound'), where('status', '==', 'open')), (s) => { open = s.docs.map((d) => toItem(d.id, d.data({ serverTimestamps: 'estimate' }))); push(); }, onError);
  const b = onSnapshot(query(col(me.societyId, 'lostFound'), where('closedAt', '>=', Timestamp.fromMillis(now - KEEP_DAYS * DAY_MS))), (s) => { done = s.docs.map((d) => toItem(d.id, d.data({ serverTimestamps: 'estimate' }))); push(); }, onError);
  return () => { a(); b(); };
}

export interface NewItem { kind: LostKind; title: string; description: string; place: string; date: string; keptAt: string; photo: string }

/** Posts an item and tells every resident, in one all-or-nothing write. */
export async function postItem(me: Profile, input: NewItem): Promise<void> {
  const bad = checkItem(input.kind, input.title, input.description, input.place, input.date, input.keptAt);
  if (bad) throw new Error(bad);
  const batch = writeBatch(getFirebase().db);
  const ref = doc(col(me.societyId, 'lostFound'));
  const data = {
    kind: input.kind, title: input.title.trim(), description: input.description.trim(), place: input.place.trim(), date: input.date, keptAt: input.kind === 'found' ? input.keptAt.trim() : '',
    photo: input.photo, status: 'open', createdBy: me.uid, createdByName: me.name, createdAt: serverTimestamp(), closedAt: null, closedBy: '',
  };
  batch.set(ref, data);
  const n = doc(col(me.societyId, 'notifications'));
  batch.set(n, { audience: 'role:resident', type: 'lostFoundNew', ...newText(data), complaintId: ref.id, by: me.uid, readBy: [], createdAt: serverTimestamp() });
  await commitOfflineSafe(batch, 'The post could not be saved');
  sendPushAll(me.societyId, [n.id]);
}

/** Marks an item returned. If someone else closes it, the poster is told. */
export async function markReturned(me: Profile, item: LostItem): Promise<void> {
  const batch = writeBatch(getFirebase().db);
  batch.update(doc(col(me.societyId, 'lostFound'), item.id), { status: 'returned', closedAt: serverTimestamp(), closedBy: me.name });
  let nid: string | null = null;
  if (item.createdBy !== me.uid) {
    const n = doc(col(me.societyId, 'notifications')); nid = n.id;
    batch.set(n, { audience: `uid:${item.createdBy}`, type: 'lostFoundReturned', ...returnedText(item, me.name), complaintId: item.id, by: me.uid, readBy: [], createdAt: serverTimestamp() });
  }
  await commitOfflineSafe(batch, 'The item could not be marked returned');
  if (nid) sendPushAll(me.societyId, [nid]);
}

export async function removePost(me: Profile, item: LostItem): Promise<void> {
  await deleteDoc(doc(col(me.societyId, 'lostFound'), item.id));
}
