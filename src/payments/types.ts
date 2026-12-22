// Maintenance payments are RECORDS ONLY. The app never moves money: a resident pays in their own UPI app,
// types the transaction reference, and the accountant or admin confirms it.

export type InvoiceKind = 'maintenance' | 'other' | 'fund';
export type InvoiceState = 'paid' | 'overdue' | 'due';

export interface Invoice {
  id: string;
  flat: string;
  /** Billing month, "2026-12". */
  period: string;
  kind: InvoiceKind;
  title: string;
  /** Whole rupees. */
  amount: number;
  /** "2026-12-10". */
  dueDate: string;
  status: 'due' | 'paid';
  /** What the resident typed after paying (never checked by the app). */
  reference: string;
  paidAtMs: number | null;
  /** Uid of the accountant or admin who confirmed it (for the receipt). */
  paidBy?: string;
}

export interface PaymentSettings { upiId: string; payeeName: string }

export const MAX_AMOUNT = 10_000_000;
const UPI_RE = /^[A-Za-z0-9._-]{2,50}@[A-Za-z]{2,30}$/;
const REF_RE = /^[A-Za-z0-9 _/-]{4,40}$/;
const PERIOD_RE = /^20[0-9]{2}-(0[1-9]|1[0-2])$/;
const DATE_RE = /^20[0-9]{2}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/;
/** Same rule as firestore.rules: a flat name goes into a document id, so no slashes. */
const FLAT_RE = /^[A-Za-z0-9 _.-]{1,20}$/;

export const isUpiId = (v: string) => UPI_RE.test(v.trim());
export const isFlatName = (v: string) => FLAT_RE.test(v);
export const isPeriod = (v: string) => PERIOD_RE.test(v);

const pad = (n: number) => String(n).padStart(2, '0');
/** Local calendar date, "2026-12-17". */
export function todayStr(now = Date.now()): string {
  const d = new Date(now);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export const periodOf = (now = Date.now()) => todayStr(now).slice(0, 7);

export function shiftPeriod(period: string, by: number): string {
  const y = Number(period.slice(0, 4));
  const m = Number(period.slice(5, 7)) - 1 + by;
  const yy = y + Math.floor(m / 12);
  return `${yy}-${pad(((m % 12) + 12) % 12 + 1)}`;
}
export const nextPeriod = (p: string) => shiftPeriod(p, 1);

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function periodLabel(p: string): string {
  return isPeriod(p) ? `${MONTHS[Number(p.slice(5, 7)) - 1]} ${p.slice(0, 4)}` : p;
}
export function dateLabel(d: string): string {
  return DATE_RE.test(d) ? `${Number(d.slice(8, 10))} ${MONTHS[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}` : d;
}
export const rupees = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

/** Document id of the monthly maintenance bill of a flat, so a flat can never be billed twice for a month. */
export const monthlyId = (period: string, flat: string) => `m_${period}_${flat}`;

export function invoiceState(i: Pick<Invoice, 'status' | 'dueDate'>, today: string): InvoiceState {
  if (i.status === 'paid') return 'paid';
  return i.dueDate < today ? 'overdue' : 'due';
}
export const STATE_LABEL: Record<InvoiceState, string> = { paid: 'Paid', due: 'Due', overdue: 'Overdue' };

export interface Totals { paid: number; due: number; overdue: number; billed: number; paidCount: number; dueCount: number; overdueCount: number; awaiting: number }
export function totals(list: Invoice[], today: string): Totals {
  const t: Totals = { paid: 0, due: 0, overdue: 0, billed: 0, paidCount: 0, dueCount: 0, overdueCount: 0, awaiting: 0 };
  for (const i of list) {
    const s = invoiceState(i, today);
    t.billed += i.amount;
    if (s === 'paid') { t.paid += i.amount; t.paidCount++; }
    else {
      if (s === 'overdue') { t.overdue += i.amount; t.overdueCount++; } else { t.due += i.amount; t.dueCount++; }
      if (i.reference) t.awaiting++;
    }
  }
  return t;
}

export interface FlatRow { flat: string; billed: number; paid: number; outstanding: number; overdueCount: number }
export function byFlat(list: Invoice[], today: string): FlatRow[] {
  const m = new Map<string, FlatRow>();
  for (const i of list) {
    const r = m.get(i.flat) ?? { flat: i.flat, billed: 0, paid: 0, outstanding: 0, overdueCount: 0 };
    r.billed += i.amount;
    if (i.status === 'paid') r.paid += i.amount; else r.outstanding += i.amount;
    if (invoiceState(i, today) === 'overdue') r.overdueCount++;
    m.set(i.flat, r);
  }
  return [...m.values()].sort((a, b) => b.outstanding - a.outstanding || a.flat.localeCompare(b.flat, undefined, { numeric: true }));
}

export interface TrendPoint { period: string; billed: number; collected: number }
/** The last `n` billing months ending at `endPeriod`, billed versus collected (paid). Months with no bills have zeros. */
export function trend(list: Invoice[], endPeriod: string, n = 6): TrendPoint[] {
  const pts: TrendPoint[] = [];
  for (let k = n - 1; k >= 0; k--) {
    const period = shiftPeriod(endPeriod, -k);
    const inMonth = list.filter((i) => i.period === period);
    pts.push({ period, billed: inMonth.reduce((a, i) => a + i.amount, 0), collected: inMonth.filter((i) => i.status === 'paid').reduce((a, i) => a + i.amount, 0) });
  }
  return pts;
}

export interface Forecast { period: string; amount: number; basedOn: number }
/**
 * A simple ESTIMATE for next month: the average amount billed over the recent billed months times the share of it
 * that was collected. It needs at least two billed months, otherwise there is no forecast (never a made-up number).
 * `points` should end with the latest billed month; the current, still-open month is included.
 */
export function forecast(points: TrendPoint[], nextPeriodStr: string): Forecast | null {
  const billed = points.filter((p) => p.billed > 0).slice(-3);
  if (billed.length < 2) return null;
  const avgBilled = billed.reduce((a, p) => a + p.billed, 0) / billed.length;
  const rate = billed.reduce((a, p) => a + p.collected, 0) / billed.reduce((a, p) => a + p.billed, 0);
  return { period: nextPeriodStr, amount: Math.round(avgBilled * rate), basedOn: billed.length };
}

/** UPI deep link and QR content. The amount is fixed so the resident cannot mistype it. */
export function upiLink(s: PaymentSettings, amount: number, note: string): string {
  const q = new URLSearchParams({ pa: s.upiId.trim(), pn: s.payeeName.trim(), am: String(amount), cu: 'INR', tn: note.slice(0, 50) });
  return `upi://pay?${q.toString()}`;
}

export function checkSettings(upiId: string, payeeName: string): string {
  if (!isUpiId(upiId)) return 'Enter a UPI id like society@bank.';
  if (!payeeName.trim()) return 'Enter the name the money is paid to.';
  if (payeeName.trim().length > 60) return 'The name is too long (60 characters at most).';
  return '';
}

export function checkReference(ref: string): string {
  const r = ref.trim();
  if (r.length < 4) return 'Enter the transaction reference from your UPI app (at least 4 characters).';
  if (!REF_RE.test(r)) return 'Use only letters, numbers, spaces, - _ / (40 characters at most).';
  return '';
}

export function checkBill(amount: string, dueDate: string): string {
  const n = Number(amount);
  if (!amount.trim() || !Number.isInteger(n) || n < 1) return 'Enter the amount in whole rupees.';
  if (n > MAX_AMOUNT) return 'The amount is too large.';
  if (!DATE_RE.test(dueDate)) return 'Choose a due date.';
  return '';
}

export interface NewBill { id?: string; flat: string; period: string; kind: InvoiceKind; title: string; amount: number; dueDate: string }

/** One monthly bill for each flat that has not been billed for that month yet. Flats with names rules would refuse are returned apart. */
export function planMonthly(flats: string[], existing: Invoice[], period: string, amount: number, dueDate: string): { bills: NewBill[]; skipped: number; badNames: string[] } {
  const have = new Set(existing.filter((i) => i.kind === 'maintenance' && i.period === period).map((i) => i.flat.toLowerCase()));
  const bills: NewBill[] = [];
  const badNames: string[] = [];
  let skipped = 0;
  const seen = new Set<string>();
  for (const f of flats) {
    const key = f.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    if (!isFlatName(f)) { badNames.push(f); continue; }
    if (have.has(key)) { skipped++; continue; }
    bills.push({ id: monthlyId(period, f), flat: f, period, kind: 'maintenance', title: 'Maintenance', amount, dueDate });
  }
  return { bills, skipped, badNames };
}

/** A fund that every flat pays once (drainage, festival, repair…). A flat that already has the same fund for that month is skipped. */
export function planFund(flats: string[], existing: Invoice[], title: string, period: string, amount: number, dueDate: string): { bills: NewBill[]; skipped: number; badNames: string[] } {
  const name = title.trim();
  const have = new Set(existing.filter((i) => i.kind === 'fund' && i.period === period && i.title.toLowerCase() === name.toLowerCase()).map((i) => i.flat.toLowerCase()));
  const bills: NewBill[] = [];
  const badNames: string[] = [];
  let skipped = 0;
  const seen = new Set<string>();
  for (const f of flats) {
    const key = f.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    if (!isFlatName(f)) { badNames.push(f); continue; }
    if (have.has(key)) { skipped++; continue; }
    bills.push({ flat: f, period, kind: 'fund', title: name, amount, dueDate });
  }
  return { bills, skipped, badNames };
}

export interface ReceiptDetails { address: string; regNo: string; signerName: string; signerRole: string }

export type InvoiceFilter = 'all' | InvoiceState | 'awaiting';
export function filterInvoices(list: Invoice[], f: InvoiceFilter, q: string, today: string): Invoice[] {
  const s = q.trim().toLowerCase();
  return list
    .filter((i) => (f === 'all' ? true : f === 'awaiting' ? i.status === 'due' && !!i.reference : invoiceState(i, today) === f))
    .filter((i) => !s || i.flat.toLowerCase().includes(s) || i.title.toLowerCase().includes(s))
    .sort((a, b) => b.period.localeCompare(a.period) || a.flat.localeCompare(b.flat, undefined, { numeric: true }));
}
