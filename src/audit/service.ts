import { collection, doc, onSnapshot, query, serverTimestamp, where, type Timestamp, type WriteBatch } from 'firebase/firestore';
import type { Profile } from '../auth/types';
import { getFirebase } from '../firebase/config';

/** What each recorded action is called on the Audit screen. */
export const ACTION_LABEL: Record<string, string> = {
  approve: 'Approved a person',
  reject: 'Rejected a person',
  'limits-power': 'Changed the power limit',
  'limits-water': 'Changed water alert settings',
  'mark-paid': 'Marked a bill paid',
  'mark-unpaid': 'Marked a bill unpaid',
  'remove-bill': 'Removed a bill',
  'create-bills': 'Created bills',
  'emergency-numbers': 'Changed the emergency numbers',
  contacts: 'Changed the contacts directory',
  export: 'Saved data to a file',
  checklist: 'Move-in / move-out checklist',
  'sos-reply': 'Answered an SOS',
  'sos-location': 'Opened a shared SOS location',
};

export interface AuditRow { id: string; actor: string; action: string; detail: string; at: number }

/** Adds one "who did what" row to a write group, so the change and its record are saved together. */
export function addAudit(batch: WriteBatch, me: Profile, action: keyof typeof ACTION_LABEL, detail: string) {
  batch.set(doc(collection(getFirebase().db, 'auditLog')), { actor: me.uid, societyId: me.societyId, action, detail: detail.slice(0, 200), at: serverTimestamp() });
}

/** The society's audit rows, newest first. (Sorted here so no database index is needed.) */
export function watchAudit(me: Profile, cb: (l: AuditRow[]) => void, onError: (e: Error) => void) {
  return onSnapshot(query(collection(getFirebase().db, 'auditLog'), where('societyId', '==', me.societyId)), (s) => cb(s.docs.map((d) => {
    const x = d.data({ serverTimestamps: 'estimate' });
    return { id: d.id, actor: String(x.actor ?? ''), action: String(x.action ?? ''), detail: String(x.detail ?? ''), at: (x.at as Timestamp | undefined)?.toMillis() ?? 0 };
  }).sort((a, b) => b.at - a.at)), onError);
}
