import { describe, expect, it } from 'vitest';
import type { Complaint } from '../data/types';
import type { Invoice } from '../payments/types';
import { buildAnalytics, complaintStats, percent } from './analytics';
import { reportLines, reportName } from './pdf';

const inv = (o: Partial<Invoice> = {}): Invoice => ({ id: 'i', flat: 'A-1', period: '2026-12', kind: 'maintenance', title: 'Maintenance', amount: 1000, dueDate: '2026-12-10', status: 'due', reference: '', paidAtMs: null, ...o });
const cmp = (o: Partial<Complaint> = {}): Complaint => ({ id: 'c', societyId: 's', title: 't', details: '', category: 'water', status: 'open', createdBy: 'u', createdByName: 'U', flat: 'A-1', assignedTo: null, assignedToName: '', createdAt: new Date('2026-12-08T00:00:00Z'), updatedAt: null, pending: false, ...o });
const NOW = Date.parse('2026-12-18T00:00:00Z');

describe('analytics', () => {
  it('never invents a percentage', () => { expect(percent(0, 0)).toBeNull(); expect(percent(1, 4)).toBe(25); });
  it('adds up payments and finds who owes most', () => {
    const a = buildAnalytics([inv({ id: '1', status: 'paid', paidAtMs: 1 }), inv({ id: '2', flat: 'B-2', amount: 3000 })], [], '2026-12-18', '2026-12', NOW);
    expect(a.payments.collectionPct).toBe(25);
    expect(a.payments.topOwing[0].flat).toBe('B-2');
    expect(a.payments.trend).toHaveLength(6);
  });
  it('has no percentage with no bills', () => expect(buildAnalytics([], [], '2026-12-18', '2026-12', NOW).payments.collectionPct).toBeNull());
  it('counts complaints by status and type and the oldest open age', () => {
    const s = complaintStats([cmp(), cmp({ id: 'd', status: 'resolved', category: 'lift' }), cmp({ id: 'e', category: 'lift', createdAt: new Date('2026-12-16T00:00:00Z') })], NOW);
    expect(s.open).toBe(2);
    expect(s.oldestOpenDays).toBe(10);
    expect(s.byCategory.map((c) => c.id)).toEqual(['lift', 'water']);
    expect(s.byStatus.find((x) => x.status === 'resolved')?.count).toBe(1);
  });
  it('has no oldest age when nothing is open', () => expect(complaintStats([cmp({ status: 'closed' })], NOW).oldestOpenDays).toBeNull());
});

describe('month range', () => {
  const old = inv({ id: 'old', period: '2026-08', dueDate: '2026-08-10', amount: 4000 });
  const now = inv({ id: 'now', amount: 1000 });
  it('leaves out bills older than the range and counts them when the range is wider', () => {
    expect(buildAnalytics([old, now], [], '2026-12-18', '2026-12', NOW, 3).payments.totals.billed).toBe(1000);
    expect(buildAnalytics([old, now], [], '2026-12-18', '2026-12', NOW, 6).payments.totals.billed).toBe(5000);
    expect(buildAnalytics([old, now], [], '2026-12-18', '2026-12', NOW, 12).payments.trend).toHaveLength(12);
  });
  it('says the range in the report', () => {
    const t = reportLines(buildAnalytics([now], [], '2026-12-18', '2026-12', NOW, 3), 'S').map((l) => l.text).join('\n');
    expect(t).toContain('Last 3 months');
  });
});

describe('report text', () => {
  it('names the file by date', () => expect(reportName('2026-12-18')).toBe('nexus-report-20261218.pdf'));
  it('says so when there is nothing yet', () => {
    const t = reportLines(buildAnalytics([], [], '2026-12-18', '2026-12', NOW), 'Sunrise').map((l) => l.text).join('\n');
    expect(t).toContain('No bills in the last 6 months.');
    expect(t).toContain('No complaints have been filed.');
  });
  it('includes the real totals', () => {
    const t = reportLines(buildAnalytics([inv({ amount: 2500 })], [cmp()], '2026-12-18', '2026-12', NOW), 'Sunrise').map((l) => l.text).join('\n');
    expect(t).toContain('₹2,500');
    expect(t).toContain('0% collected');
    expect(t).toContain('1 filed, 1 still open');
  });
});
