/** Phase 31: a month of helper attendance, from the gate log. Pure, so it is easy to test. Times use this device's clock. */
import { toCsv } from '../export/csv';
import { KIND_LABEL, type Helper, type HelperRow } from './types';

export interface DayCell { first: number | null; last: number | null } // first IN and last OUT that day, in ms
export interface HelperMonth { id: string; name: string; kind: string; phone: string; days: Record<number, DayCell>; total: number; workedMs: number }
export interface Month { key: string; label: string; daysInMonth: number; helpers: HelperMonth[] }

const pad = (n: number) => String(n).padStart(2, '0');
export const monthKeyOf = (ms: number) => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
export function parseMonth(key: string): { y: number; m: number } | null {
  const k = /^(\d{4})-(\d{2})$/.exec(key);
  if (!k) return null;
  const m = Number(k[2]);
  return m >= 1 && m <= 12 ? { y: Number(k[1]), m } : null;
}
export const monthLabel = (key: string, locale = 'en-GB') => {
  const p = parseMonth(key);
  if (!p) return key;
  try { return new Date(p.y, p.m - 1, 1).toLocaleString(locale, { month: 'long', year: 'numeric' }); } catch { return new Date(p.y, p.m - 1, 1).toLocaleString('en-GB', { month: 'long', year: 'numeric' }); }
};
/** This month and the 11 before it, newest first. */
export function monthOptions(now: number, n = 12, locale = 'en-GB'): { key: string; label: string }[] {
  const d = new Date(now);
  return Array.from({ length: n }, (_, i) => { const x = new Date(d.getFullYear(), d.getMonth() - i, 1); const key = `${x.getFullYear()}-${pad(x.getMonth() + 1)}`; return { key, label: monthLabel(key, locale) }; });
}
export const hhmm = (ms: number) => { const d = new Date(ms); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };

/** Time between the first IN and the last OUT of a day. 0 when there is no OUT after the IN, because the leaving time is then unknown. */
export const workedMs = (c: DayCell) => (c.first !== null && c.last !== null && c.last > c.first ? c.last - c.first : 0);
/** "5:15" for 5 hours 15 minutes. */
export function hoursText(ms: number): string { const m = Math.round(ms / 60000); return `${Math.floor(m / 60)}:${pad(m % 60)}`; }
const WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const weekdayOf = (key: string, day: number) => { const p = parseMonth(key); return p ? WEEK[new Date(p.y, p.m - 1, day).getDay()] : ''; };

/** A day counts when the guard logged the helper IN at least once. A day with only an OUT or a refusal does not. */
export function buildMonth(helpers: Pick<Helper, 'id' | 'name' | 'kind' | 'phone'>[], rows: HelperRow[], key: string): Month {
  const p = parseMonth(key);
  if (!p) return { key, label: key, daysInMonth: 0, helpers: [] };
  const daysInMonth = new Date(p.y, p.m, 0).getDate();
  const list = [...helpers].sort((a, b) => a.name.localeCompare(b.name)).map((h): HelperMonth => ({ id: h.id, name: h.name, kind: h.kind, phone: h.phone, days: {}, total: 0, workedMs: 0 }));
  const by = new Map(list.map((h) => [h.id, h]));
  const inMonth = rows.filter((r) => { const d = new Date(r.at); return d.getFullYear() === p.y && d.getMonth() === p.m - 1; }).sort((a, b) => a.at - b.at);
  for (const r of inMonth) { // oldest first, so the first IN is kept and the last OUT overwrites
    const h = by.get(r.helperId);
    if (!h || r.result !== 'in') continue;
    const day = new Date(r.at).getDate();
    (h.days[day] ??= { first: null, last: null }).first ??= r.at;
  }
  for (const r of inMonth) {
    const h = by.get(r.helperId);
    if (!h || r.result !== 'out') continue;
    const cell = h.days[new Date(r.at).getDate()];
    if (cell) cell.last = r.at;
  }
  for (const h of list) { h.total = Object.keys(h.days).length; h.workedMs = Object.values(h.days).reduce((n, c) => n + workedMs(c), 0); }
  return { key, label: monthLabel(key), daysInMonth, helpers: list };
}

export const attendanceName = (key: string, ext: 'csv' | 'pdf') => `nexus-helper-attendance-${key}.${ext}`;

/** Grid of ticks with total days and hours, then a second table with the first IN, last OUT and hours of each day present. */
export function attendanceCsv(m: Month): string {
  const days = Array.from({ length: m.daysInMonth }, (_, i) => i + 1);
  const typeOf = (k: string) => KIND_LABEL[k as keyof typeof KIND_LABEL] ?? k;
  const grid = toCsv(['Helper', 'Type', 'Phone', 'Days present', 'Hours', ...days.map((d) => `${d} ${weekdayOf(m.key, d)}`)],
    m.helpers.map((h) => [h.name, typeOf(h.kind), h.phone, h.total, hoursText(h.workedMs), ...days.map((d) => (h.days[d] ? '✓' : ''))]));
  const times = m.helpers.flatMap((h) => days.filter((d) => h.days[d]).map((d) => [h.name, `${m.key}-${pad(d)}`, weekdayOf(m.key, d), hhmm(h.days[d].first ?? 0), h.days[d].last ? hhmm(h.days[d].last!) : '', workedMs(h.days[d]) ? hoursText(workedMs(h.days[d])) : '']));
  const t = toCsv(['Helper', 'Date', 'Day', 'First IN', 'Last OUT', 'Hours'], times).replace(/^\ufeff/, '');
  return `${grid}\r\n${t}`;
}

/** The standard PDF font cannot draw other scripts (Hindi, Gujarati…); those letters become "?". The CSV keeps them. */
export const latinOnly = (s: string) => s.replace(/[^\x20-\x7E\u00A0-\u00FF]/g, '?');

/** Up to this many helpers share one page of the grid; more helpers continue on the next page. */
export const PER_PAGE = 4;
export const chunk = <T,>(a: T[], n: number): T[][] => (a.length === 0 ? [[]] : Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n)));

/** Builds a portrait A4 sheet on this device (nothing is uploaded) and saves it. Days run down the page; each helper has a column with a tick and the IN-OUT times. */
export async function downloadAttendancePdf(m: Month, who: string): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const PW = doc.internal.pageSize.getWidth(), PH = doc.internal.pageSize.getHeight();
  const L = 40, W = PW - 80, dayW = 64, rowH = 18.5;
  const pages = chunk(m.helpers, PER_PAGE);
  let y = 0;
  pages.forEach((group, pi) => {
    if (pi > 0) doc.addPage();
    y = 50;
    doc.setFont('helvetica', 'bold'); doc.setFontSize(18); doc.text(latinOnly(`Helper attendance, ${m.label}`), L, y);
    y += 20; doc.setFont('helvetica', 'normal'); doc.setFontSize(11); doc.text(latinOnly(`${who}.  Made ${new Date().toLocaleDateString('en-GB')} by the Nexus AI app.`), L, y);
    y += 16;
    const colW = group.length ? (W - dayW) / group.length : 0;
    // header: helper names
    doc.setFillColor(232, 224, 212); doc.rect(L, y, W, 38, 'F');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.text('Day', L + 6, y + 23);
    group.forEach((h, i) => {
      const x = L + dayW + i * colW;
      doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.text(latinOnly(h.name).slice(0, 16), x + 6, y + 15);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.text(latinOnly(`${KIND_LABEL[h.kind as keyof typeof KIND_LABEL] ?? h.kind}${h.phone ? `, ${h.phone}` : ''}`).slice(0, 24), x + 6, y + 29);
    });
    y += 38;
    for (let d = 1; d <= m.daysInMonth; d++) {
      const wd = weekdayOf(m.key, d);
      if (wd === 'Sun') { doc.setFillColor(244, 238, 228); doc.rect(L, y, W, rowH, 'F'); } else if (d % 2 === 0) { doc.setFillColor(250, 247, 241); doc.rect(L, y, W, rowH, 'F'); }
      doc.setDrawColor(215, 205, 190); doc.setLineWidth(0.4); doc.line(L, y + rowH, L + W, y + rowH);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(10.5); doc.text(`${wd} ${d}`, L + 6, y + 13);
      group.forEach((h, i) => {
        const c = h.days[d]; if (!c) return;
        const x = L + dayW + i * colW;
        doc.setDrawColor(20, 90, 100); doc.setLineWidth(1.8); // a tick drawn with two lines, since the font has no tick sign
        doc.line(x + 6, y + 9, x + 9, y + 13); doc.line(x + 9, y + 13, x + 15, y + 5);
        doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
        doc.text(`${c.first !== null ? hhmm(c.first) : '?'}-${c.last !== null ? hhmm(c.last) : '?'}`, x + 20, y + 13);
      });
      y += rowH;
    }
    doc.setDrawColor(60, 50, 40); doc.setLineWidth(0.8); doc.line(L, y, L + W, y);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(11);
    y += 15; doc.text('Days', L + 6, y);
    group.forEach((h, i) => doc.text(String(h.total), L + dayW + i * colW + 6, y));
    y += 16; doc.text('Hours', L + 6, y);
    group.forEach((h, i) => doc.text(hoursText(h.workedMs), L + dayW + i * colW + 6, y));
  });
  if (m.helpers.length === 0) { doc.setFontSize(11); doc.text('No helpers are registered.', L, y + 20); }
  // sign-off and notes
  if (y > PH - 190) { doc.addPage(); y = 50; } else y += 24;
  doc.setDrawColor(60, 50, 40); doc.setLineWidth(0.6); doc.setFont('helvetica', 'normal'); doc.setFontSize(11);
  doc.text('Salary paid (Rs):', L, y + 12); doc.line(L + 95, y + 14, L + 230, y + 14); doc.text('Date paid:', L + 260, y + 12); doc.line(L + 320, y + 14, L + W, y + 14);
  doc.text('Resident signature:', L, y + 44); doc.line(L + 105, y + 46, L + 250, y + 46); doc.text('Helper signature:', L + 270, y + 44); doc.line(L + 365, y + 46, L + W, y + 46);
  doc.text('Notes:', L, y + 76); for (let i = 0; i < 3; i++) doc.line(L + 40, y + 78 + i * 22, L + W, y + 78 + i * 22);
  doc.setFont('helvetica', 'italic'); doc.setFontSize(8.5);
  const note = 'A tick means the guard logged this helper IN at least once that day. Times are the first IN and the last OUT. A "?" means no OUT was logged. Hours count only days with both IN and OUT. Times come from the guard\'s app at the gate.';
  (doc.splitTextToSize(note, W) as string[]).forEach((l, i) => doc.text(l, L, y + 152 + i * 11));
  doc.save(attendanceName(m.key, 'pdf'));
}
