import { dateLabel, invoiceState, rupees, type Invoice, type InvoiceState } from './types';

/** Bills due within this many days are listed as "due soon". */
export const SOON_DAYS = 3;

export interface ReminderItem { invoice: Invoice; state: InvoiceState; daysLate: number; soon: boolean }
export interface ReminderRow { flat: string; items: ReminderItem[]; total: number; overdueTotal: number; oldest: string }

const DAY = 86_400_000;
/** Whole days from a "2026-12-10" style date to another. */
export function daysBetween(from: string, to: string): number {
  const a = Date.parse(`${from}T00:00:00Z`);
  const b = Date.parse(`${to}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.round((b - a) / DAY);
}

/**
 * Flats that owe money and should be reminded: any overdue bill, plus bills due in the next few days.
 * Paid bills never appear. A bill already paid but not yet confirmed is still "due" (the accountant has not marked it).
 * `awaiting` bills (the resident typed a reference) are left out: the accountant only needs to confirm those.
 */
export function reminderRows(list: Invoice[], today: string, soonDays = SOON_DAYS): ReminderRow[] {
  const by = new Map<string, ReminderItem[]>();
  for (const invoice of list) {
    if (invoice.status === 'paid' || invoice.reference) continue;
    const state = invoiceState(invoice, today);
    const daysLate = state === 'overdue' ? daysBetween(invoice.dueDate, today) : 0;
    const soon = state === 'due' && daysBetween(today, invoice.dueDate) <= soonDays;
    if (state !== 'overdue' && !soon) continue;
    by.set(invoice.flat, [...(by.get(invoice.flat) ?? []), { invoice, state, daysLate, soon }]);
  }
  const rows: ReminderRow[] = [];
  for (const [flat, items] of by) {
    items.sort((a, b) => a.invoice.dueDate.localeCompare(b.invoice.dueDate));
    rows.push({
      flat,
      items,
      total: items.reduce((a, i) => a + i.invoice.amount, 0),
      overdueTotal: items.filter((i) => i.state === 'overdue').reduce((a, i) => a + i.invoice.amount, 0),
      oldest: items[0].invoice.dueDate,
    });
  }
  return rows.sort((a, b) => b.overdueTotal - a.overdueTotal || b.total - a.total || a.flat.localeCompare(b.flat, undefined, { numeric: true }));
}

/** A friendly message the accountant can paste into WhatsApp or SMS. It never asks for money to be sent to a person. */
export function reminderText(row: ReminderRow, payeeName: string): string {
  const lines = row.items.map((i) => `• ${i.invoice.title} (${i.invoice.period}): ${rupees(i.invoice.amount)}, ${i.state === 'overdue' ? `was due ${dateLabel(i.invoice.dueDate)}` : `due ${dateLabel(i.invoice.dueDate)}`}`);
  const who = payeeName.trim() || 'the society office';
  return [`Hello! A gentle reminder for flat ${row.flat}.`, ...lines, `Total ${rupees(row.total)}. Please pay from the Nexus AI app or your UPI app and send the reference there. Thank you, ${who}.`].join('\n');
}

/** The in-app notice. The body is at most 300 characters, which the security rules enforce. */
export function reminderNotice(row: ReminderRow): { title: string; body: string } {
  const overdue = row.items.filter((i) => i.state === 'overdue').length;
  const title = overdue > 0 ? `Payment overdue: ${rupees(row.total)}` : `Payment due soon: ${rupees(row.total)}`;
  const parts = row.items.slice(0, 3).map((i) => `${i.invoice.title} ${rupees(i.invoice.amount)} (${i.state === 'overdue' ? 'overdue' : `due ${dateLabel(i.invoice.dueDate)}`})`);
  const more = row.items.length > 3 ? ` and ${row.items.length - 3} more` : '';
  const body = `Flat ${row.flat}: ${parts.join('; ')}${more}. Open Maintenance to pay.`;
  return { title: title.slice(0, 120), body: body.slice(0, 300) };
}

/** Who gets the notice: the residents whose directory flat matches. Flats compare without case or extra spaces. */
export function residentsOfFlat(dir: { uid: string; flat: string; role: string }[], flat: string): string[] {
  const key = flat.trim().toLowerCase();
  return dir.filter((d) => d.role === 'resident' && d.flat.trim().toLowerCase() === key).map((d) => d.uid);
}

/** "Reminded today", "Reminded 3 days ago" or "Not reminded yet". Days are local calendar days. */
export function remindedLabel(lastMs: number | undefined, nowMs: number): string {
  if (!lastMs) return 'Not reminded yet';
  const day = (ms: number) => { const d = new Date(ms); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()); };
  const days = Math.round((day(nowMs) - day(lastMs)) / DAY);
  if (days <= 0) return 'Reminded today';
  return days === 1 ? 'Reminded yesterday' : `Reminded ${days} days ago`;
}
