import { periodLabel, rupees } from '../payments/types';
import type { Analytics } from './analytics';

/** Lines of the report, so the text can be tested without making a PDF. */
export function reportLines(a: Analytics, society: string): { text: string; style: 'title' | 'h' | 'p' | 'gap' }[] {
  const p = a.payments;
  const L: { text: string; style: 'title' | 'h' | 'p' | 'gap' }[] = [];
  L.push({ text: `${society || 'Society'}: summary report`, style: 'title' });
  L.push({ text: `Date ${a.generated}. Made from the records in the app. Payments are records only (no money moves here).`, style: 'p' });
  L.push({ text: '', style: 'gap' });
  L.push({ text: 'Maintenance payments', style: 'h' });
  if (p.bills === 0) L.push({ text: `No bills in the last ${p.months} months.`, style: 'p' });
  else {
    L.push({ text: `Last ${p.months} months. Billed ${rupees(p.totals.billed)}, paid ${rupees(p.totals.paid)}${p.collectionPct === null ? '' : ` (${p.collectionPct}% collected)`}.`, style: 'p' });
    L.push({ text: `Due ${rupees(p.totals.due)} (${p.totals.dueCount} bills). Overdue ${rupees(p.totals.overdue)} (${p.totals.overdueCount} bills).`, style: 'p' });
    L.push({ text: `Each month, billed and collected:`, style: 'p' });
    for (const t of p.trend) L.push({ text: `  ${periodLabel(t.period)}: billed ${rupees(t.billed)}, collected ${rupees(t.collected)}`, style: 'p' });
    if (p.topOwing.length) {
      L.push({ text: 'Flats that owe the most:', style: 'p' });
      for (const r of p.topOwing) L.push({ text: `  Flat ${r.flat}: ${rupees(r.outstanding)}${r.overdueCount ? ` (${r.overdueCount} overdue)` : ''}`, style: 'p' });
    }
  }
  L.push({ text: '', style: 'gap' });
  L.push({ text: 'Complaints', style: 'h' });
  const c = a.complaints;
  if (c.total === 0) L.push({ text: 'No complaints have been filed.', style: 'p' });
  else {
    L.push({ text: `${c.total} filed, ${c.open} still open${c.oldestOpenDays === null ? '' : `, the oldest open one is ${c.oldestOpenDays} day${c.oldestOpenDays === 1 ? '' : 's'} old`}.`, style: 'p' });
    L.push({ text: c.byStatus.map((s) => `${s.label} ${s.count}`).join(', ') + '.', style: 'p' });
    L.push({ text: 'By type: ' + c.byCategory.map((x) => `${x.label} ${x.count}`).join(', ') + '.', style: 'p' });
  }
  return L;
}

export const reportName = (today: string) => `nexus-report-${today.replace(/-/g, '')}.pdf`;

/** Builds the PDF on this device (nothing is uploaded) and starts the download. The PDF library loads only when needed. */
export async function downloadReport(a: Analytics, society: string): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const W = doc.internal.pageSize.getWidth() - 80;
  let y = 56;
  for (const line of reportLines(a, society)) {
    if (line.style === 'gap') { y += 10; continue; }
    doc.setFont('helvetica', line.style === 'p' ? 'normal' : 'bold');
    doc.setFontSize(line.style === 'title' ? 18 : line.style === 'h' ? 13 : 10.5);
    // The standard PDF font has no rupee sign, so the PDF writes "Rs" instead.
    for (const part of doc.splitTextToSize(line.text.replace(/₹/g, 'Rs '), W) as string[]) {
      if (y > doc.internal.pageSize.getHeight() - 56) { doc.addPage(); y = 56; }
      doc.text(part, 40, y);
      y += line.style === 'title' ? 26 : line.style === 'h' ? 20 : 15;
    }
  }
  doc.save(reportName(a.generated));
}
