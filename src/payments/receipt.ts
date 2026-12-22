import { toCsv } from '../export/csv';
import { dateLabel, periodLabel, rupees, todayStr, type Invoice, type ReceiptDetails } from './types';

/** A receipt is only for a bill that is paid. It is a society payment record, not a tax invoice (the app does no GST). */
export interface ReceiptInfo { invoice: Invoice; society: string; confirmedBy: string; details: ReceiptDetails; /** Every bill of this flat, to show older unpaid ones. */ all?: Invoice[] }

export const canReceipt = (i: Pick<Invoice, 'status'>) => i.status === 'paid';
/** A stable number a resident or accountant can quote: the month and the flat. */
export const receiptNumber = (i: Pick<Invoice, 'period' | 'flat'>) => `R-${i.period}-${i.flat.replace(/\s+/g, '')}`;
export const receiptName = (i: Pick<Invoice, 'period' | 'flat'>, ext: 'csv' | 'pdf') => `nexus-receipt-${receiptNumber(i).slice(2).replace(/[^A-Za-z0-9-]/g, '_')}.${ext}`;
export const NOT_TAX = 'This is a record of a society payment made through the Nexus AI app. It is not a tax invoice.';

/** The PDF font cannot draw other scripts; those letters become "?". The CSV keeps them. */
export const latinOnly = (s: string) => s.replace(/[^\x20-\x7E\u00A0-\u00FF]/g, '?');

/** Other bills of the same flat that were still unpaid on the day this one was paid and already due then. */
export function pastDues(i: Invoice, all: Invoice[] | undefined): Invoice[] {
  const paidDay = i.paidAtMs ? todayStr(i.paidAtMs) : '';
  if (!paidDay) return [];
  return (all ?? [])
    .filter((o) => o.id !== i.id && o.flat === i.flat && o.dueDate <= paidDay && (o.status === 'due' || (o.paidAtMs !== null && todayStr(o.paidAtMs) > paidDay)))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}
export const sumOf = (l: Invoice[]) => l.reduce((n, o) => n + o.amount, 0);

const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
const below100 = (n: number) => (n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ''}`);
const below1000 = (n: number) => (n >= 100 ? `${ONES[Math.floor(n / 100)]} Hundred${n % 100 ? ` ${below100(n % 100)}` : ''}` : below100(n));
/** "Two Thousand Five Hundred Rupees Only" (Indian grouping: thousand, lakh, crore). */
export function rupeesInWords(n: number): string {
  let v = Math.floor(Math.abs(n));
  if (v === 0) return 'Zero Rupees Only';
  const parts: string[] = [];
  for (const [size, name] of [[10000000, 'Crore'], [100000, 'Lakh'], [1000, 'Thousand']] as const) {
    const q = Math.floor(v / size);
    if (q) { parts.push(`${below1000(q)} ${name}`); v -= q * size; }
  }
  if (v) parts.push(below1000(v));
  return `${parts.join(' ')} Rupees Only`;
}

const kindLabel = (i: Invoice) => (i.kind === 'fund' ? 'Society fund' : i.kind === 'maintenance' ? 'Maintenance' : 'Charge');

export function receiptRows(r: ReceiptInfo): [string, string][] {
  const i = r.invoice;
  const dues = pastDues(i, r.all);
  return [
    ['Receipt number', receiptNumber(i)], ['Society', r.society], ['Address', r.details.address || '--'], ['Registration number', r.details.regNo || '--'], ['Flat', i.flat],
    ['For', `${i.title}, ${periodLabel(i.period)}`], ['Type', kindLabel(i)], ['Amount', rupees(i.amount)],
    ['Due date', dateLabel(i.dueDate)], ['Paid on', i.paidAtMs ? dateLabel(todayStr(i.paidAtMs)) : '--'], ['Payment reference', i.reference || '--'],
    ['Received by', r.confirmedBy], ['Previous dues', dues.length ? `${rupees(sumOf(dues))} (${dues.map((o) => `${o.title} ${periodLabel(o.period)}`).join('; ')})` : 'None'],
  ];
}

export function receiptCsv(r: ReceiptInfo): string {
  const i = r.invoice;
  const dues = pastDues(i, r.all);
  return toCsv(['Receipt number', 'Society', 'Address', 'Registration number', 'Flat', 'Title', 'Type', 'Month', 'Amount (Rs)', 'Due date', 'Paid on', 'Payment reference', 'Received by', 'Previous dues (Rs)', 'Note'],
    [[receiptNumber(i), r.society, r.details.address, r.details.regNo, i.flat, i.title, kindLabel(i), i.period, i.amount, i.dueDate, i.paidAtMs ? todayStr(i.paidAtMs) : '', i.reference, r.confirmedBy, sumOf(dues), NOT_TAX]]);
}

/** One A4 page in a classic invoice layout, made on this device (nothing is uploaded): cream paper, double border, a pale PAID stamp, society name and address, an item table, previous dues, amount in words and a signature and seal area. No GST is calculated. */
export async function downloadReceiptPdf(r: ReceiptInfo): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
  const i = r.invoice, L = 52, R = W - 52;
  const dues = pastDues(i, r.all);
  const ink = (a: number, b: number, c: number) => doc.setTextColor(a, b, c);
  doc.setFillColor(252, 247, 236); doc.rect(0, 0, W, H, 'F');
  doc.setDrawColor(20, 90, 100); doc.setLineWidth(2.4); doc.rect(24, 24, W - 48, H - 48);
  doc.setLineWidth(0.7); doc.rect(32, 32, W - 64, H - 64);
  doc.saveGraphicsState();
  doc.setGState(new (doc as unknown as { GState: new (o: object) => object }).GState({ opacity: 0.07 }));
  ink(20, 90, 100); doc.setFont('helvetica', 'bold'); doc.setFontSize(170);
  { // the stamp turns 30 degrees about the middle of the page: start the text so its own middle lands there
    const a = (30 * Math.PI) / 180, tw = doc.getTextWidth('PAID'), cap = 170 * 0.36;
    doc.text('PAID', W / 2 - (tw / 2) * Math.cos(a) - cap * Math.sin(a) + 52, H / 2 + (tw / 2) * Math.sin(a) - cap * Math.cos(a) + 2 * cap - 10, { angle: 30 });
  }
  doc.restoreGraphicsState();
  // header: society name, address, registration
  ink(20, 60, 70); doc.setFont('times', 'bold'); doc.setFontSize(21);
  doc.text(latinOnly(r.society).toUpperCase(), W / 2, 78, { align: 'center', maxWidth: W - 120 });
  let y = 96;
  doc.setFont('times', 'normal'); doc.setFontSize(10.5); ink(80, 70, 60);
  if (r.details.address) for (const ln of (doc.splitTextToSize(latinOnly(r.details.address), W - 160) as string[]).slice(0, 3)) { doc.text(ln, W / 2, y, { align: 'center' }); y += 13; }
  if (r.details.regNo) { doc.text(latinOnly(`Registration no. ${r.details.regNo}`), W / 2, y, { align: 'center' }); y += 13; }
  y += 6; doc.setDrawColor(20, 90, 100); doc.setLineWidth(1); doc.line(L, y, R, y); y += 6; doc.setLineWidth(0.4); doc.line(L, y, R, y);
  y += 30; doc.setFont('times', 'bold'); doc.setFontSize(20); ink(20, 20, 20); doc.text('RECEIPT / INVOICE', W / 2, y, { align: 'center' });
  // meta block
  y += 26; doc.setFontSize(11); doc.setFont('times', 'bold'); doc.text('Receipt no.', L, y); doc.text('Date paid', W / 2 + 10, y);
  doc.setFont('times', 'normal'); doc.text(receiptNumber(i), L + 70, y); doc.text(i.paidAtMs ? dateLabel(todayStr(i.paidAtMs)) : '--', W / 2 + 80, y);
  y += 18; doc.setFont('times', 'bold'); doc.text('Billed to', L, y); doc.text('Due date', W / 2 + 10, y);
  doc.setFont('times', 'normal'); doc.text(`Flat ${i.flat}`, L + 70, y); doc.text(dateLabel(i.dueDate), W / 2 + 80, y);
  y += 18; doc.setFont('times', 'bold'); doc.text('Payment ref.', L, y); doc.text('Received by', W / 2 + 10, y);
  doc.setFont('times', 'normal'); doc.text(latinOnly(i.reference || '--').slice(0, 24), L + 70, y); doc.text(latinOnly(r.confirmedBy).slice(0, 26), W / 2 + 80, y);
  // item table
  y += 26;
  const cSr = L + 8, cDesc = L + 40, cType = R - 190, cAmt = R - 8;
  doc.setFillColor(20, 90, 100); doc.rect(L, y, R - L, 24, 'F'); ink(255, 255, 255); doc.setFont('times', 'bold'); doc.setFontSize(11);
  doc.text('Sr.', cSr, y + 16); doc.text('Description', cDesc, y + 16); doc.text('Type', cType, y + 16); doc.text('Amount (Rs)', cAmt, y + 16, { align: 'right' });
  y += 24; ink(20, 20, 20); doc.setFont('times', 'normal'); doc.setDrawColor(190, 175, 150); doc.setLineWidth(0.5);
  const money = (n: number) => latinOnly(rupees(n).replace('₹', '')).trim();
  const item = (sr: string, desc: string, type: string, amt: string) => {
    doc.text(sr, cSr, y + 17); doc.text(latinOnly(desc).slice(0, 44), cDesc, y + 17); doc.text(type, cType, y + 17); doc.text(amt, cAmt, y + 17, { align: 'right' });
    y += 26; doc.line(L, y, R, y);
  };
  item('1', `${i.title}, ${periodLabel(i.period)}`, kindLabel(i), money(i.amount));
  doc.setFont('times', 'bold'); doc.setFontSize(12);
  doc.text('Total received', cType, y + 19); doc.text(money(i.amount), cAmt, y + 19, { align: 'right' });
  y += 30; doc.setFont('times', 'italic'); doc.setFontSize(10.5); ink(60, 50, 40);
  (doc.splitTextToSize(`Amount in words: ${rupeesInWords(i.amount)}`, R - L) as string[]).forEach((ln, n) => doc.text(ln, L, y + n * 13));
  // previous dues
  y += 34; doc.setFont('times', 'bold'); doc.setFontSize(11.5); ink(20, 60, 70); doc.text('Previous dues of this flat on the day of payment', L, y);
  y += 8; doc.setFont('times', 'normal'); doc.setFontSize(10.5); ink(20, 20, 20);
  if (dues.length === 0) { y += 16; doc.text('None. No older bill was unpaid.', L, y); } else {
    for (const o of dues.slice(0, 6)) { y += 16; doc.text(latinOnly(`${o.title}, ${periodLabel(o.period)} (due ${dateLabel(o.dueDate)})`).slice(0, 60), L + 8, y); doc.text(money(o.amount), cAmt, y, { align: 'right' }); }
    if (dues.length > 6) { y += 16; doc.text(`and ${dues.length - 6} more`, L + 8, y); }
    y += 18; doc.setFont('times', 'bold'); doc.text('Total previous dues', cType - 40, y); doc.text(money(sumOf(dues)), cAmt, y, { align: 'right' });
  }
  // signature and seal
  const sy = Math.max(y + 60, H - 250);
  doc.setDrawColor(120, 110, 100); doc.setLineWidth(0.8); doc.setLineDashPattern([3, 3], 0); doc.circle(L + 48, sy + 40, 44); doc.setLineDashPattern([], 0);
  doc.setFont('times', 'italic'); doc.setFontSize(9); ink(130, 120, 110); doc.text('Society seal', L + 48, sy + 43, { align: 'center' });
  ink(20, 20, 20); doc.setDrawColor(60, 50, 40); doc.setLineWidth(0.7); doc.line(R - 190, sy + 62, R, sy + 62);
  doc.setFont('times', 'bold'); doc.setFontSize(11);
  doc.text(latinOnly(r.details.signerName || r.confirmedBy), R - 95, sy + 77, { align: 'center', maxWidth: 190 });
  doc.setFont('times', 'normal'); doc.setFontSize(10);
  doc.text(latinOnly(`${r.details.signerRole ? `${r.details.signerRole}, ` : ''}for ${r.society}`), R - 95, sy + 90, { align: 'center', maxWidth: 190 });
  doc.setFont('times', 'italic'); doc.setFontSize(10.5); ink(60, 50, 40); doc.text('Received with thanks.', L, sy + 100);
  doc.setFont('helvetica', 'italic'); doc.setFontSize(8); ink(110, 100, 90);
  (doc.splitTextToSize(`${NOT_TAX} This is a computer-made receipt.`, R - L) as string[]).forEach((ln, n) => doc.text(ln, W / 2, H - 56 + n * 10, { align: 'center' }));
  doc.save(receiptName(i, 'pdf'));
}
