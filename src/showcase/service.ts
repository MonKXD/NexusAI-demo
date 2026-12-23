import { Timestamp, collection, deleteDoc, doc, onSnapshot, serverTimestamp, writeBatch, type DocumentData } from 'firebase/firestore';
import type { Profile } from '../auth/types';
import { commitOfflineSafe } from '../data/service';
import { getFirebase } from '../firebase/config';
import { checkShowcase, cleanLink, type ShowcaseItem } from './types';

const col = (sid: string) => collection(getFirebase().db, 'societies', sid, 'showcase');
const ms = (v: unknown) => (v as Timestamp | null | undefined)?.toMillis?.() ?? null;
const toItem = (id: string, d: DocumentData): ShowcaseItem => ({
  id, title: String(d.title ?? ''), caption: String(d.caption ?? ''), before: String(d.before ?? ''), after: String(d.after ?? ''), video: String(d.video ?? ''),
  createdBy: String(d.createdBy ?? ''), createdByName: String(d.createdByName ?? ''), createdAt: ms(d.createdAt) ?? Date.now(),
});

/** Newest first. */
export function watchShowcase(me: Profile, cb: (l: ShowcaseItem[]) => void, onError: (e: Error) => void) {
  return onSnapshot(col(me.societyId), (s) => cb(s.docs.map((d) => toItem(d.id, d.data({ serverTimestamps: 'estimate' }))).sort((a, b) => b.createdAt - a.createdAt)), onError);
}

export interface NewShowcase { title: string; caption: string; before: string; after: string; video: string }

export async function addShowcase(me: Profile, input: NewShowcase, count: number): Promise<void> {
  const bad = checkShowcase(input.title, input.caption, input.before, input.after, input.video, count);
  if (bad) throw new Error(bad);
  const batch = writeBatch(getFirebase().db);
  batch.set(doc(col(me.societyId)), {
    title: input.title.trim(), caption: input.caption.trim(), before: input.before, after: input.after, video: cleanLink(input.video) ?? '',
    createdBy: me.uid, createdByName: me.name, createdAt: serverTimestamp(),
  });
  await commitOfflineSafe(batch, 'The Showcase entry could not be saved');
}

export async function removeShowcase(me: Profile, id: string): Promise<void> { await deleteDoc(doc(col(me.societyId), id)); }
