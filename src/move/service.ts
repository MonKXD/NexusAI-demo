import { arrayRemove, arrayUnion, collection, deleteDoc, doc, onSnapshot, query, serverTimestamp, where, writeBatch, type DocumentData, type Timestamp } from 'firebase/firestore';
import type { Profile } from '../auth/types';
import { addAudit } from '../audit/service';
import { commitOfflineSafe } from '../data/service';
import { getFirebase } from '../firebase/config';
import { ALL_KEYS, type Checklist, type MoveKind, type StepKey } from './types';

const col = (sid: string) => collection(getFirebase().db, 'societies', sid, 'moveChecklists');
const ms = (v: unknown) => (v as Timestamp | null | undefined)?.toMillis?.() ?? null;
const keys = (v: unknown): StepKey[] => (Array.isArray(v) ? v.filter((k): k is StepKey => (ALL_KEYS as string[]).includes(k)) : []);
const toList = (id: string, d: DocumentData): Checklist => ({
  id, kind: d.kind === 'out' ? 'out' : 'in', flat: String(d.flat ?? ''), personUid: String(d.personUid ?? ''), personName: String(d.personName ?? ''),
  done: keys(d.done), skipped: keys(d.skipped), status: d.status === 'complete' ? 'complete' : 'open', createdAtMs: ms(d.createdAt) ?? Date.now(), completedAtMs: ms(d.completedAt),
});

export const canRunChecklists = (me: Pick<Profile, 'role'>) => me.role === 'societyAdmin';

/** The admin sees all; a resident asks only for the lists made for them. */
export function watchChecklists(me: Profile, cb: (l: Checklist[]) => void, onError: (e: Error) => void) {
  const q = canRunChecklists(me) ? query(col(me.societyId)) : query(col(me.societyId), where('personUid', '==', me.uid));
  return onSnapshot(q, { includeMetadataChanges: true }, (s) => cb(s.docs.map((d) => toList(d.id, d.data({ serverTimestamps: 'estimate' }))).sort((a, b) => b.createdAtMs - a.createdAtMs)), onError);
}

export async function startChecklist(me: Profile, f: { kind: MoveKind; flat: string; personUid: string; personName: string }) {
  const batch = writeBatch(getFirebase().db);
  batch.set(doc(col(me.societyId)), { kind: f.kind, flat: f.flat.trim(), personUid: f.personUid, personName: f.personName.trim(), done: [], skipped: [], status: 'open', createdBy: me.uid, createdAt: serverTimestamp() });
  addAudit(batch, me, 'checklist', `Started a move-${f.kind} checklist for flat ${f.flat.trim()}`);
  await commitOfflineSafe(batch, 'The checklist could not be started');
}

/** mode: tick, skip, or undo (back to to-do). */
export async function setStep(me: Profile, c: Checklist, key: StepKey, mode: 'tick' | 'skip' | 'undo') {
  const batch = writeBatch(getFirebase().db);
  batch.update(doc(col(me.societyId), c.id), {
    done: mode === 'tick' ? arrayUnion(key) : arrayRemove(key),
    skipped: mode === 'skip' ? arrayUnion(key) : arrayRemove(key),
  });
  await commitOfflineSafe(batch, 'The step could not be saved');
}

export async function endChecklist(me: Profile, c: Checklist) {
  const batch = writeBatch(getFirebase().db);
  batch.update(doc(col(me.societyId), c.id), { status: 'complete', completedAt: serverTimestamp() });
  addAudit(batch, me, 'checklist', `Completed the move-${c.kind} checklist for flat ${c.flat}`);
  await commitOfflineSafe(batch, 'The checklist could not be ended');
}

export async function reopenChecklist(me: Profile, c: Checklist) {
  const batch = writeBatch(getFirebase().db);
  batch.update(doc(col(me.societyId), c.id), { status: 'open', completedAt: null });
  await commitOfflineSafe(batch, 'The checklist could not be reopened');
}

export async function deleteChecklist(me: Profile, c: Checklist) {
  await deleteDoc(doc(col(me.societyId), c.id));
}
