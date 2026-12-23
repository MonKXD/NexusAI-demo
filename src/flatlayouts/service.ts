import { collection, deleteDoc, doc, onSnapshot, serverTimestamp, writeBatch } from 'firebase/firestore';
import type { Profile } from '../auth/types';
import { commitOfflineSafe } from '../data/service';
import { getFirebase } from '../firebase/config';
import { parseType, type LayoutType } from '../twin/interior';

const col = (sid: string) => collection(getFirebase().db, 'societies', sid, 'flatLayouts');

/** Which typical layout (1, 2 or 3 BHK) the admin chose for each flat. A flat with none uses the default (2 BHK). */
export function watchFlatTypes(me: Profile, cb: (m: Map<string, LayoutType>) => void, onError: (e: Error) => void) {
  return onSnapshot(col(me.societyId), (s) => cb(new Map(s.docs.map((d) => [d.id, parseType(d.data().type)]))), onError);
}

export async function setFlatType(me: Profile, flatId: string, type: LayoutType) {
  const batch = writeBatch(getFirebase().db);
  batch.set(doc(col(me.societyId), flatId), { type, updatedAt: serverTimestamp() });
  await commitOfflineSafe(batch, 'The flat layout could not be saved');
}

export async function resetFlatType(me: Profile, flatId: string) { await deleteDoc(doc(col(me.societyId), flatId)); }
