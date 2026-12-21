import {
  arrayUnion,
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  where,
  writeBatch,
  type DocumentData,
  type Query,
  type Timestamp,
} from 'firebase/firestore';
import type { Profile } from '../auth/types';
import { getFirebase } from '../firebase/config';
import { sendPushAll } from '../push/send';
import {
  CATEGORY_LABEL,
  STATUS_LABEL,
  type Assignee,
  type Complaint,
  type ComplaintCategory,
  type ComplaintStatus,
  type Notice,
} from './types';

const when = (v: unknown) => (v ? (v as Timestamp).toDate() : null);
const byNewest = <T extends { createdAt: Date | null }>(a: T, b: T) =>
  (b.createdAt?.getTime() ?? Number.MAX_SAFE_INTEGER) - (a.createdAt?.getTime() ?? Number.MAX_SAFE_INTEGER);

function toComplaint(sid: string, id: string, d: DocumentData, pending = false): Complaint {
  return {
    id,
    societyId: sid,
    title: String(d.title ?? ''),
    details: String(d.details ?? ''),
    category: d.category,
    status: d.status,
    createdBy: String(d.createdBy ?? ''),
    createdByName: String(d.createdByName ?? ''),
    flat: String(d.flat ?? ''),
    assignedTo: d.assignedTo ?? null,
    assignedToName: String(d.assignedToName ?? ''),
    createdAt: when(d.createdAt),
    updatedAt: when(d.updatedAt),
    pending,
  };
}

/** Which complaints a person's screens may ask for. Matches firestore.rules. */
export function complaintQuery(me: Profile): Query | null {
  const col = collection(getFirebase().db, 'societies', me.societyId, 'complaints');
  switch (me.role) {
    case 'resident':
      return query(col, where('createdBy', '==', me.uid));
    case 'societyAdmin':
    case 'facility':
      return col;
    case 'maintenance':
      return query(col, where('assignedTo', '==', me.uid));
    default:
      return null; // guard, accountant, visitor, super admin: no complaint list in this phase
  }
}

export function watchComplaints(me: Profile, cb: (l: Complaint[]) => void, onError: (e: Error) => void) {
  const q = complaintQuery(me);
  if (!q) {
    cb([]);
    return () => {};
  }
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => cb(snap.docs.map((d) => toComplaint(me.societyId, d.id, d.data({ serverTimestamps: 'estimate' }), d.metadata.hasPendingWrites)).sort(byNewest)),
    onError,
  );
}

export function watchComplaint(me: Profile, id: string, cb: (c: Complaint | null) => void, onError: (e: Error) => void) {
  return onSnapshot(
    doc(getFirebase().db, 'societies', me.societyId, 'complaints', id),
    { includeMetadataChanges: true },
    (snap) => cb(snap.exists() ? toComplaint(me.societyId, snap.id, snap.data({ serverTimestamps: 'estimate' }), snap.metadata.hasPendingWrites) : null),
    onError,
  );
}

function notice(
  me: Profile,
  c: { id: string },
  audience: string,
  type: string,
  title: string,
  body: string,
) {
  return { audience, type, title, body, complaintId: c.id, by: me.uid, readBy: [], createdAt: serverTimestamp() };
}

export interface NewComplaint {
  category: ComplaintCategory;
  title: string;
  details: string;
}

type SyncListener = (message: string) => void;
const syncListeners = new Set<SyncListener>();
/** Told when a change made offline is later refused by the server (for example a rule says no). */
export function onSyncProblem(l: SyncListener) {
  syncListeners.add(l);
  return () => { syncListeners.delete(l); };
}

/**
 * A Firestore write only finishes once the server has confirmed it, which never happens while offline.
 * When the device is offline we keep the write queued on the device and carry on straight away; if the
 * server later refuses it, the person is told through onSyncProblem.
 */
export async function commitOfflineSafe(batch: { commit: () => Promise<void> }, failureText: string) {
  const done = batch.commit();
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    done.catch((e) => syncListeners.forEach((l) => l(`${failureText}: ${(e as { code?: string })?.code === 'permission-denied' ? 'you are not allowed to do that.' : 'please try again.'}`)));
    return;
  }
  await done;
}

/** Files the complaint and tells the admin and facility manager, in one all-or-nothing write. */
export async function createComplaint(me: Profile, input: NewComplaint): Promise<string> {
  const { db } = getFirebase();
  const ref = doc(collection(db, 'societies', me.societyId, 'complaints'));
  const batch = writeBatch(db);
  const title = input.title.trim();
  batch.set(ref, {
    title,
    details: input.details.trim(),
    category: input.category,
    status: 'open',
    createdBy: me.uid,
    createdByName: me.name,
    flat: me.flat,
    assignedTo: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  const body = `${me.name}, flat ${me.flat} · ${CATEGORY_LABEL[input.category]}`;
  const told: string[] = [];
  for (const role of ['societyAdmin', 'facility']) {
    const n = doc(collection(db, 'societies', me.societyId, 'notifications'));
    told.push(n.id);
    batch.set(n, notice(me, ref, `role:${role}`, 'complaintNew', `New complaint: ${title}`, body));
  }
  await commitOfflineSafe(batch, `Your complaint "${title}" could not be sent`);
  sendPushAll(me.societyId, told); // phone alert for the admin and facility manager (only if push is set up)
  return ref.id;
}

/** Status change by anyone allowed. The resident is told unless they made the change themselves. */
export async function changeStatus(me: Profile, c: Complaint, status: ComplaintStatus) {
  const { db } = getFirebase();
  const batch = writeBatch(db);
  batch.update(doc(db, 'societies', c.societyId, 'complaints', c.id), { status, updatedAt: serverTimestamp() });
  const told: string[] = [];
  if (c.createdBy !== me.uid) {
    const n = doc(collection(db, 'societies', c.societyId, 'notifications'));
    told.push(n.id);
    batch.set(n, notice(me, c, `uid:${c.createdBy}`, 'complaintUpdate', `Your complaint is now ${STATUS_LABEL[status].toLowerCase()}`, c.title));
  }
  await batch.commit();
  sendPushAll(c.societyId, told);
}

/** Admin or facility manager gives the job to a person. An open complaint becomes "in progress". */
export async function assignComplaint(me: Profile, c: Complaint, to: Assignee) {
  const { db } = getFirebase();
  const batch = writeBatch(db);
  const status: ComplaintStatus = c.status === 'open' ? 'inProgress' : c.status;
  batch.update(doc(db, 'societies', c.societyId, 'complaints', c.id), {
    assignedTo: to.uid,
    assignedToName: to.name,
    status,
    updatedAt: serverTimestamp(),
  });
  const job = doc(collection(db, 'societies', c.societyId, 'notifications'));
  const told = [job.id];
  batch.set(job, notice(me, c, `uid:${to.uid}`, 'complaintAssigned', `New job: ${c.title}`, `Flat ${c.flat} · ${CATEGORY_LABEL[c.category]}`));
  if (status !== c.status) {
    const n = doc(collection(db, 'societies', c.societyId, 'notifications'));
    told.push(n.id);
    batch.set(n, notice(me, c, `uid:${c.createdBy}`, 'complaintUpdate', `Your complaint is now ${STATUS_LABEL[status].toLowerCase()}`, `${c.title} · assigned to ${to.name}`));
  }
  await batch.commit();
  sendPushAll(c.societyId, told);
}

/** People a complaint can be given to. A facility manager may only pick maintenance staff (see rules). */
export function watchAssignees(me: Profile, cb: (l: Assignee[]) => void, onError: (e: Error) => void) {
  const users = collection(getFirebase().db, 'users');
  const roleFilter =
    me.role === 'societyAdmin' ? where('role', 'in', ['maintenance', 'facility']) : where('role', '==', 'maintenance');
  const q = query(users, where('societyId', '==', me.societyId), roleFilter, where('status', '==', 'active'));
  return onSnapshot(
    q,
    (snap) => cb(snap.docs.map((d) => ({ uid: d.id, name: String(d.data().name ?? '') })).sort((a, b) => a.name.localeCompare(b.name))),
    onError,
  );
}

export function watchNotices(me: Profile, cb: (l: Notice[], fromCache: boolean) => void, onError: (e: Error) => void) {
  const col = collection(getFirebase().db, 'societies', me.societyId, 'notifications');
  const q = query(col, where('audience', 'in', [`uid:${me.uid}`, `role:${me.role}`]));
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) =>
      cb(
        snap.docs
          .map((d) => ({
            id: d.id,
            type: d.data().type,
            title: String(d.data().title ?? ''),
            body: String(d.data().body ?? ''),
            complaintId: String(d.data().complaintId ?? ''),
            readBy: (d.data().readBy as string[]) ?? [],
            by: typeof d.data().by === 'string' ? (d.data().by as string) : undefined,
            createdAt: when(d.data({ serverTimestamps: 'estimate' }).createdAt),
          }))
          .sort(byNewest),
        snap.metadata.fromCache,
      ),
    onError,
  );
}

export async function markRead(me: Profile, n: Notice) {
  const { db } = getFirebase();
  const batch = writeBatch(db);
  batch.update(doc(db, 'societies', me.societyId, 'notifications', n.id), { readBy: arrayUnion(me.uid) });
  await batch.commit();
}
