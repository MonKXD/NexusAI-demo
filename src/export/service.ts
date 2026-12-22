import { collection, getDocs, limit, orderBy, query, type Timestamp } from 'firebase/firestore';
import type { Profile } from '../auth/types';
import { addAudit } from '../audit/service';
import { watchComplaints, commitOfflineSafe } from '../data/service';
import { getFirebase } from '../firebase/config';
import { KIND_LABEL } from '../helpers/types';
import { watchHelpers } from '../helpers/service';
import { watchInvoices } from '../payments/service';
import { watchDirectory } from '../society/service';
import { writeBatch } from 'firebase/firestore';
import type { Complaint } from '../data/types';
import type { Helper } from '../helpers/types';
import type { Invoice } from '../payments/types';
import type { DirEntry } from '../society/types';
import { isoDay, isoTime, toCsv } from './csv';

export type ExportKind = 'people' | 'bills' | 'complaints' | 'helpers' | 'gatelog' | 'parcels';
export const EXPORTS: { kind: ExportKind; title: string; about: string; roles: string[] }[] = [
  { kind: 'people', title: 'People', about: 'Name, flat and role of everyone in the society directory. No phone numbers or emails.', roles: ['societyAdmin'] },
  { kind: 'bills', title: 'Bills and payments', about: 'Every bill: flat, month, amount, due date, paid or due, payment reference.', roles: ['societyAdmin', 'accountant'] },
  { kind: 'complaints', title: 'Complaints', about: 'Every complaint with type, status, flat, who filed it and who it is assigned to.', roles: ['societyAdmin'] },
  { kind: 'helpers', title: 'Helpers', about: 'Registered domestic helpers and their flat. Pass codes are not included.', roles: ['societyAdmin'] },
  { kind: 'parcels', title: 'Parcels', about: 'Every parcel logged at the gate (the latest 2000): flat, courier, shelf, status and times. Photos are not included.', roles: ['societyAdmin'] },
  { kind: 'gatelog', title: 'Helper gate log', about: 'The latest 2000 gate entries and refusals.', roles: ['societyAdmin'] },
];
export const canExport = (me: Pick<Profile, 'role'>, kind: ExportKind) => !!EXPORTS.find((e) => e.kind === kind)?.roles.includes(me.role);
export const canExportAny = (me: Pick<Profile, 'role'>) => EXPORTS.some((e) => e.roles.includes(me.role));

/** First value from a live watcher, then stop listening. Rejects after 15 s so a lost connection does not hang the button. */
function once<T>(watch: (cb: (l: T) => void, onError: (e: Error) => void) => () => void): Promise<T> {
  return new Promise((resolve, reject) => {
    let stop = () => {};
    let done = false;
    const timer = setTimeout(() => { if (!done) { done = true; stop(); reject(new Error('timeout')); } }, 15_000);
    stop = watch((l) => { if (done) return; done = true; clearTimeout(timer); queueMicrotask(() => stop()); resolve(l); }, (e) => { if (done) return; done = true; clearTimeout(timer); reject(e); });
  });
}

/** Builds the file text. Returns the rows too so the screen can say how many were saved. */
export async function buildExport(me: Profile, kind: ExportKind): Promise<{ csv: string; count: number }> {
  if (!canExport(me, kind)) throw new Error('not allowed');
  if (kind === 'people') {
    const l = (await once<DirEntry[]>((a, b) => watchDirectory(me, a, b))).sort((x, y) => x.flat.localeCompare(y.flat, undefined, { numeric: true }) || x.name.localeCompare(y.name));
    return { csv: toCsv(['Name', 'Flat', 'Role'], l.map((p) => [p.name, p.flat, p.role])), count: l.length };
  }
  if (kind === 'bills') {
    const l = (await once<Invoice[]>((a, b) => watchInvoices(me, a, b))).sort((x, y) => y.period.localeCompare(x.period) || x.flat.localeCompare(y.flat, undefined, { numeric: true }));
    return { csv: toCsv(['Flat', 'Month', 'Kind', 'Title', 'Amount (Rs)', 'Due date', 'Status', 'Payment reference', 'Marked paid on'], l.map((i) => [i.flat, i.period, i.kind, i.title, i.amount, i.dueDate, i.status, i.reference, isoDay(i.paidAtMs)])), count: l.length };
  }
  if (kind === 'complaints') {
    const l = await once<Complaint[]>((a, b) => watchComplaints(me, a, b));
    return { csv: toCsv(['Title', 'Type', 'Status', 'Flat', 'Filed by', 'Assigned to', 'Filed on', 'Last updated', 'Details'], l.map((c) => [c.title, c.category, c.status, c.flat, c.createdByName, c.assignedToName, isoTime(c.createdAt), isoTime(c.updatedAt), c.details])), count: l.length };
  }
  if (kind === 'helpers') {
    const l = await once<Helper[]>((a, b) => watchHelpers(me, a, b));
    return { csv: toCsv(['Name', 'Type', 'Flat', 'Added by', 'Active'], l.map((h) => [h.name, KIND_LABEL[h.kind], h.flat, h.createdByName, h.active ? 'yes' : 'stopped'])), count: l.length };
  }
  if (kind === 'parcels') {
    const snap = await getDocs(query(collection(getFirebase().db, 'societies', me.societyId, 'parcels'), orderBy('createdAt', 'desc'), limit(2000)));
    const ts = (v: unknown) => isoTime((v as Timestamp | null | undefined)?.toMillis?.() ?? null);
    const rows = snap.docs.map((d) => d.data({ serverTimestamps: 'estimate' })).map((x) => [x.flat, x.ownerName, x.courier, x.note, x.shelf, x.status, x.createdByName, ts(x.createdAt), ts(x.receivedAt), ts(x.collectedAt), x.collectedBy]);
    return { csv: toCsv(['Flat', 'Resident', 'Courier', 'Note', 'Shelf', 'Status', 'Logged by', 'Logged', 'Received', 'Collected', 'Collected by'], rows), count: rows.length };
  }
  const snap = await getDocs(query(collection(getFirebase().db, 'societies', me.societyId, 'helperLog'), orderBy('at', 'desc'), limit(2000)));
  const rows = snap.docs.map((d) => d.data({ serverTimestamps: 'estimate' })).map((x) => [isoTime((x.at as Timestamp | undefined)?.toMillis?.() ?? null), x.helperName, x.kind, x.flat, x.result, x.reason, x.guardName]);
  return { csv: toCsv(['When', 'Helper', 'Type', 'Flat', 'Result', 'Reason', 'Guard'], rows), count: rows.length };
}

/** Writes "who exported what" to the audit screen. Best effort: the file is still saved if this fails. */
export async function auditExport(me: Profile, kind: ExportKind, count: number) {
  const batch = writeBatch(getFirebase().db);
  addAudit(batch, me, 'export', `Saved ${count} ${kind} rows to a file`);
  await commitOfflineSafe(batch, 'The export record could not be saved');
}
