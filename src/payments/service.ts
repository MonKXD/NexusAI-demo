import { collection, deleteField, doc, getDoc, onSnapshot, query, serverTimestamp, where, writeBatch, type DocumentData, type Timestamp } from 'firebase/firestore';
import type { Profile } from '../auth/types';
import { commitOfflineSafe } from '../data/service';
import { addAudit } from '../audit/service';
import { sendPushAll } from '../push/send';
import { getFirebase } from '../firebase/config';
import type { Invoice, NewBill, PaymentSettings, ReceiptDetails } from './types';

const col = (sid: string) => collection(getFirebase().db, 'societies', sid, 'invoices');
const invoiceDoc = (sid: string, id: string) => doc(getFirebase().db, 'societies', sid, 'invoices', id);
const settingsDoc = (sid: string) => doc(getFirebase().db, 'societies', sid, 'settings', 'payments');

/** The admin and accountant keep the books. Everyone else with a role that can see bills is a resident. */
export const keepsBooks = (me: Profile) => me.role === 'societyAdmin' || me.role === 'accountant';

function toInvoice(id: string, d: DocumentData): Invoice {
  return {
    id,
    flat: String(d.flat ?? ''),
    period: String(d.period ?? ''),
    kind: d.kind === 'other' ? 'other' : d.kind === 'fund' ? 'fund' : 'maintenance',
    title: String(d.title ?? ''),
    amount: Number(d.amount ?? 0),
    dueDate: String(d.dueDate ?? ''),
    status: d.status === 'paid' ? 'paid' : 'due',
    reference: String(d.reference ?? ''),
    paidAtMs: (d.paidAt as Timestamp | null | undefined)?.toMillis?.() ?? null,
    paidBy: typeof d.paidBy === 'string' ? d.paidBy : undefined,
  };
}

/** The books see every bill. A resident asks only for their own flat's bills (the rules allow nothing wider). */
export function watchInvoices(me: Profile, cb: (l: Invoice[]) => void, onError: (e: Error) => void) {
  const q = keepsBooks(me) ? query(col(me.societyId)) : query(col(me.societyId), where('flat', '==', me.flat));
  return onSnapshot(q, (s) => cb(s.docs.map((d) => toInvoice(d.id, d.data({ serverTimestamps: 'estimate' })))), onError);
}

export function watchPaymentSettings(me: Profile, cb: (s: PaymentSettings | null) => void, onError: (e: Error) => void) {
  return onSnapshot(settingsDoc(me.societyId), (s) => cb(s.exists() ? { upiId: String(s.data().upiId ?? ''), payeeName: String(s.data().payeeName ?? '') } : null), onError);
}

export async function savePaymentSettings(me: Profile, upiId: string, payeeName: string) {
  const batch = writeBatch(getFirebase().db);
  batch.set(settingsDoc(me.societyId), { upiId: upiId.trim(), payeeName: payeeName.trim() });
  await commitOfflineSafe(batch, 'The UPI details could not be saved');
}

function billData(me: Profile, b: NewBill) {
  return { flat: b.flat, period: b.period, kind: b.kind, title: b.title, amount: b.amount, dueDate: b.dueDate, status: 'due', createdBy: me.uid, createdAt: serverTimestamp() };
}

/** Creates the bills in groups (a write group holds at most 500 changes). */
export async function createBills(me: Profile, bills: NewBill[]) {
  const { db } = getFirebase();
  for (let i = 0; i < bills.length; i += 400) {
    const batch = writeBatch(db);
    for (const b of bills.slice(i, i + 400)) batch.set(b.id ? invoiceDoc(me.societyId, b.id) : doc(col(me.societyId)), billData(me, b));
    addAudit(batch, me, 'create-bills', `${Math.min(400, bills.length - i)} bill${bills.length - i === 1 ? '' : 's'}: ${bills[i].title || bills[i].kind} ${bills[i].period}, ₹${bills[i].amount} each${bills.length === 1 ? ` (flat ${bills[0].flat})` : ''}`);
    await commitOfflineSafe(batch, 'The bills could not be saved');
  }
}

/** A resident types the reference from their UPI app. This is only a note for the accountant; it does not mark anything paid. */
export async function submitReference(me: Profile, inv: Invoice, reference: string) {
  const batch = writeBatch(getFirebase().db);
  batch.update(invoiceDoc(me.societyId, inv.id), { reference: reference.trim(), referenceBy: me.uid, referenceAt: serverTimestamp() });
  await commitOfflineSafe(batch, 'The reference could not be saved');
}

/** Accountant or admin confirms the money arrived. */
export async function markPaid(me: Profile, inv: Invoice) {
  const batch = writeBatch(getFirebase().db);
  batch.update(invoiceDoc(me.societyId, inv.id), { status: 'paid', paidAt: serverTimestamp(), paidBy: me.uid });
  addAudit(batch, me, 'mark-paid', `Flat ${inv.flat}, ${inv.title}, ₹${inv.amount}`);
  await commitOfflineSafe(batch, 'The payment could not be recorded');
}

/** Undo a mistaken "paid". */
export async function markUnpaid(me: Profile, inv: Invoice) {
  const batch = writeBatch(getFirebase().db);
  batch.update(invoiceDoc(me.societyId, inv.id), { status: 'due', paidAt: deleteField(), paidBy: deleteField() });
  addAudit(batch, me, 'mark-unpaid', `Flat ${inv.flat}, ${inv.title}, ₹${inv.amount}`);
  await commitOfflineSafe(batch, 'The change could not be saved');
}

/** Only an unpaid bill can be removed. */
export async function removeInvoice(me: Profile, inv: Invoice) {
  const batch = writeBatch(getFirebase().db);
  batch.delete(invoiceDoc(me.societyId, inv.id));
  addAudit(batch, me, 'remove-bill', `Flat ${inv.flat}, ${inv.title}, ₹${inv.amount}`);
  await commitOfflineSafe(batch, 'The bill could not be removed');
}

/** The day number the rules use, so one resident gets at most one reminder a day (UTC days, like the rules). */
export const reminderDay = (now = Date.now()) => Math.floor(now / 86_400_000);
export const reminderId = (uid: string, now = Date.now()) => `rem_${uid}_${reminderDay(now)}`;

/** Sends one in-app reminder to a resident. Returns false if that resident was already reminded today. */
export async function sendReminder(me: Profile, uid: string, flat: string, notice: { title: string; body: string }): Promise<boolean> {
  const { db } = getFirebase();
  const batch = writeBatch(db);
  batch.set(doc(db, 'societies', me.societyId, 'notifications', reminderId(uid)), {
    audience: `uid:${uid}`, type: 'paymentReminder', title: notice.title, body: notice.body, complaintId: '', by: me.uid, readBy: [], createdAt: serverTimestamp(),
  });
  batch.set(doc(db, 'societies', me.societyId, 'reminderLog', `f_${flat}`), { flat, lastAt: serverTimestamp(), by: me.uid });
  try {
    await commitOfflineSafe(batch, 'The reminder could not be sent');
    sendPushAll(me.societyId, [reminderId(uid)]); // phone alert for the resident, only if push is set up
    return true;
  } catch (e) {
    if ((e as { code?: string }).code === 'permission-denied') return false;
    throw e;
  }
}

/** When each flat was last reminded (flat -> time in ms). */
export function watchReminderLog(me: Profile, cb: (m: Map<string, number>) => void, onError: (e: Error) => void) {
  return onSnapshot(collection(getFirebase().db, 'societies', me.societyId, 'reminderLog'), (s) => {
    const m = new Map<string, number>();
    for (const d of s.docs) {
      const t = (d.data({ serverTimestamps: 'estimate' }).lastAt as Timestamp | null | undefined)?.toMillis?.();
      if (t) m.set(String(d.data().flat ?? ''), t);
    }
    cb(m);
  }, onError);
}

const receiptDoc = (sid: string) => doc(getFirebase().db, 'societies', sid, 'settings', 'receipt');
const toDetails = (d: DocumentData | undefined): ReceiptDetails => ({ address: String(d?.address ?? ''), regNo: String(d?.regNo ?? ''), signerName: String(d?.signerName ?? ''), signerRole: String(d?.signerRole ?? '') });

export function watchReceiptDetails(me: Profile, cb: (d: ReceiptDetails | null) => void, onError: (e: Error) => void) {
  return onSnapshot(receiptDoc(me.societyId), (s) => cb(s.exists() ? toDetails(s.data()) : null), onError);
}

export async function saveReceiptDetails(me: Profile, d: ReceiptDetails) {
  const batch = writeBatch(getFirebase().db);
  batch.set(receiptDoc(me.societyId), { address: d.address.trim(), regNo: d.regNo.trim(), signerName: d.signerName.trim(), signerRole: d.signerRole.trim() });
  await commitOfflineSafe(batch, 'The receipt details could not be saved');
}

/** The society name, address and signer, and the name of whoever confirmed the payment, for a receipt. Falls back to plain words if they cannot be read. */
export async function loadReceiptContext(me: Profile, inv: Invoice): Promise<{ society: string; confirmedBy: string; details: ReceiptDetails }> {
  const { db } = getFirebase();
  const [soc, who, det] = await Promise.all([
    getDoc(doc(db, 'societies', me.societyId)).catch(() => null),
    inv.paidBy ? getDoc(doc(db, 'societies', me.societyId, 'directory', inv.paidBy)).catch(() => null) : Promise.resolve(null),
    getDoc(receiptDoc(me.societyId)).catch(() => null),
  ]);
  return { society: String(soc?.data()?.name ?? '') || 'Society', confirmedBy: String(who?.data()?.name ?? '') || 'Society office', details: toDetails(det?.data()) };
}
