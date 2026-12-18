import { CATEGORIES, STATUS_LABEL, type Complaint, type ComplaintCategory, type ComplaintStatus } from '../data/types';
import { byFlat, shiftPeriod, totals, trend, type FlatRow, type Invoice, type Totals, type TrendPoint } from '../payments/types';

export type Months = 3 | 6 | 12;
export const RANGES: Months[] = [3, 6, 12];
export interface PaymentStats { months: Months; totals: Totals; collectionPct: number | null; trend: TrendPoint[]; topOwing: FlatRow[]; bills: number }
export interface ComplaintStats { total: number; byStatus: { status: ComplaintStatus; label: string; count: number }[]; byCategory: { id: ComplaintCategory; label: string; count: number }[]; open: number; oldestOpenDays: number | null }
export interface Analytics { generated: string; payments: PaymentStats; complaints: ComplaintStats }

/** Collected share of what was billed, as a whole percent. null when nothing was billed (never a made-up number). */
export const percent = (part: number, whole: number): number | null => (whole > 0 ? Math.round((part / whole) * 100) : null);

/** Statistics for the bills of the last `months` billing months, ending at `endPeriod`. Bills of older months are left out. */
export function paymentStats(all: Invoice[], today: string, endPeriod: string, months: Months = 6): PaymentStats {
  const start = shiftPeriod(endPeriod, -(months - 1));
  const list = all.filter((i) => i.period >= start && i.period <= endPeriod);
  const t = totals(list, today);
  return { months, totals: t, collectionPct: percent(t.paid, t.billed), trend: trend(list, endPeriod, months), topOwing: byFlat(list, today).filter((r) => r.outstanding > 0).slice(0, 5), bills: list.length };
}

export function complaintStats(list: Complaint[], now: number): ComplaintStats {
  const statuses: ComplaintStatus[] = ['open', 'inProgress', 'resolved', 'closed'];
  const open = list.filter((c) => c.status === 'open' || c.status === 'inProgress');
  const ages = open.map((c) => (c.createdAt ? Math.floor((now - c.createdAt.getTime()) / 86_400_000) : null)).filter((a): a is number => a !== null);
  return {
    total: list.length,
    byStatus: statuses.map((s) => ({ status: s, label: STATUS_LABEL[s], count: list.filter((c) => c.status === s).length })),
    byCategory: CATEGORIES.map((c) => ({ id: c.id, label: c.label, count: list.filter((x) => x.category === c.id).length })).filter((c) => c.count > 0).sort((a, b) => b.count - a.count),
    open: open.length,
    oldestOpenDays: ages.length ? Math.max(...ages) : null,
  };
}

export function buildAnalytics(invoices: Invoice[], complaints: Complaint[], today: string, endPeriod: string, now: number, months: Months = 6): Analytics {
  return { generated: today, payments: paymentStats(invoices, today, endPeriod, months), complaints: complaintStats(complaints, now) };
}
