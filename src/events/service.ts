import { collection, deleteDoc, doc, increment, onSnapshot, query, serverTimestamp, where, writeBatch, type DocumentData } from 'firebase/firestore';
import type { Profile } from '../auth/types';
import { commitOfflineSafe } from '../data/service';
import { getFirebase } from '../firebase/config';
import { sendPushAll } from '../push/send';
import { EVENT_TYPES, alertText, type EventType, type SocietyEvent } from './types';

const col = (sid: string, name: string) => collection(getFirebase().db, 'societies', sid, name);
const toEvent = (id: string, d: DocumentData): SocietyEvent => ({
  id, title: String(d.title ?? ''), description: String(d.description ?? ''), place: String(d.place ?? ''), type: (EVENT_TYPES as readonly string[]).includes(d.type) ? d.type : 'other',
  day: String(d.day ?? ''), start: String(d.start ?? ''), end: String(d.end ?? ''), limit: Number(d.limit ?? 0), goingCount: Number(d.goingCount ?? 0), createdByName: String(d.createdByName ?? ''),
});

export const canManageEvents = (me: Pick<Profile, 'role'>) => me.role === 'societyAdmin' || me.role === 'facility';
/** Visitors can read events but not reply. */
export const canRsvp = (me: Pick<Profile, 'role'>) => me.role !== 'visitor' && me.role !== 'superAdmin';
export const rsvpId = (eventId: string, uid: string) => `${eventId}_${uid}`;

export function watchEvents(me: Profile, cb: (l: SocietyEvent[]) => void, onError: (e: Error) => void) {
  return onSnapshot(query(col(me.societyId, 'events')), (s) => cb(s.docs.map((d) => toEvent(d.id, d.data()))), onError);
}
/** Event ids this person said they are going to. */
export function watchMyRsvps(me: Profile, cb: (ids: Set<string>) => void, onError: (e: Error) => void) {
  return onSnapshot(query(col(me.societyId, 'eventRsvps'), where('uid', '==', me.uid)), (s) => cb(new Set(s.docs.map((d) => String(d.data().eventId)))), onError);
}
/** Names of who is coming. Managers only (the rules refuse everyone else). */
export function watchGoing(me: Profile, eventId: string, cb: (l: { name: string; flat: string }[]) => void, onError: (e: Error) => void) {
  return onSnapshot(query(col(me.societyId, 'eventRsvps'), where('eventId', '==', eventId)), (s) => cb(s.docs.map((d) => ({ name: String(d.data().name ?? ''), flat: String(d.data().flat ?? '') })).sort((a, b) => a.name.localeCompare(b.name))), onError);
}

export interface EventForm { title: string; description: string; place: string; type: EventType; day: string; start: string; end: string; limit: number }

export async function postEvent(me: Profile, f: EventForm, alert: boolean) {
  const batch = writeBatch(getFirebase().db);
  const ref = doc(col(me.societyId, 'events'));
  batch.set(ref, { title: f.title.trim(), description: f.description.trim(), place: f.place.trim(), type: f.type, day: f.day, start: f.start, end: f.end, limit: f.limit, goingCount: 0, createdBy: me.uid, createdByName: me.name, createdAt: serverTimestamp() });
  const ids: string[] = [];
  if (alert) {
    for (const r of ['resident', 'guard', 'facility', 'accountant', 'maintenance', 'societyAdmin']) {
      const n = doc(col(me.societyId, 'notifications'));
      ids.push(n.id);
      batch.set(n, { audience: `role:${r}`, type: 'eventNew', ...alertText(f), complaintId: ref.id, by: me.uid, readBy: [], createdAt: serverTimestamp() });
    }
  }
  await commitOfflineSafe(batch, 'The event could not be saved');
  sendPushAll(me.societyId, ids);
}

export async function updateEvent(me: Profile, id: string, f: EventForm) {
  const batch = writeBatch(getFirebase().db);
  batch.update(doc(col(me.societyId, 'events'), id), { title: f.title.trim(), description: f.description.trim(), place: f.place.trim(), type: f.type, day: f.day, start: f.start, end: f.end, limit: f.limit });
  await commitOfflineSafe(batch, 'The event could not be changed');
}

export async function deleteEvent(me: Profile, id: string) {
  await deleteDoc(doc(col(me.societyId, 'events'), id));
}

/** Going / not going. The count on the event changes in the same all-or-nothing write, and the rules check both. */
export async function setGoing(me: Profile, e: SocietyEvent, going: boolean) {
  const batch = writeBatch(getFirebase().db);
  const r = doc(col(me.societyId, 'eventRsvps'), rsvpId(e.id, me.uid));
  if (going) batch.set(r, { eventId: e.id, uid: me.uid, name: me.name, flat: me.flat, at: serverTimestamp() });
  else batch.delete(r);
  batch.update(doc(col(me.societyId, 'events'), e.id), { goingCount: increment(going ? 1 : -1) });
  await commitOfflineSafe(batch, 'Your reply could not be saved');
}
