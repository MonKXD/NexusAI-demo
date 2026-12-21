import { collection, doc, onSnapshot, serverTimestamp, writeBatch, type DocumentData } from 'firebase/firestore';
import type { Profile } from '../auth/types';
import { addAudit } from '../audit/service';
import { commitOfflineSafe } from '../data/service';
import { getFirebase } from '../firebase/config';
import { CATEGORIES, type Category, type Contact } from './types';

const col = (sid: string) => collection(getFirebase().db, 'societies', sid, 'usefulContacts');
const toContact = (id: string, d: DocumentData): Contact => ({
  id, name: String(d.name ?? ''), category: (CATEGORIES as readonly string[]).includes(d.category) ? d.category : 'other', phone: String(d.phone ?? ''), note: String(d.note ?? ''),
});

export function watchContacts(me: Profile, cb: (l: Contact[]) => void, onError: (e: Error) => void) {
  return onSnapshot(col(me.societyId), (s) => cb(s.docs.map((d) => toContact(d.id, d.data()))), onError);
}

export const canEditContacts = (me: Pick<Profile, 'role'>) => me.role === 'societyAdmin' || me.role === 'facility';

export async function saveContact(me: Profile, id: string | null, c: { name: string; category: Category; phone: string; note: string }) {
  const batch = writeBatch(getFirebase().db);
  const ref = id ? doc(col(me.societyId), id) : doc(col(me.societyId));
  batch.set(ref, { name: c.name.trim(), category: c.category, phone: c.phone.trim(), note: c.note.trim(), updatedBy: me.uid, updatedAt: serverTimestamp() });
  addAudit(batch, me, 'contacts', `${id ? 'Changed' : 'Added'} contact ${c.name.trim()}`);
  await commitOfflineSafe(batch, 'The contact could not be saved');
}

export async function removeContact(me: Profile, c: Contact) {
  const batch = writeBatch(getFirebase().db);
  batch.delete(doc(col(me.societyId), c.id));
  addAudit(batch, me, 'contacts', `Removed contact ${c.name}`);
  await commitOfflineSafe(batch, 'The contact could not be removed');
}
