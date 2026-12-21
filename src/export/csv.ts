/** CSV for Excel and Google Sheets (Phase 23). Pure, so it is easy to test. */

/**
 * One cell. Quotes when needed. A cell that starts with = + - @ (or a tab/CR) would be run as a formula by Excel, so a
 * leading ' is added. Numbers are written as-is.
 */
export function csvCell(v: string | number | boolean | null | undefined): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : '';
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Header row + data rows. Windows line ends and a leading byte-order mark so Excel reads Hindi/Gujarati names correctly. */
export function toCsv(headers: string[], rows: (string | number | boolean | null | undefined)[][]): string {
  const lines = [headers.map(csvCell).join(','), ...rows.map((r) => headers.map((_, i) => csvCell(r[i])).join(','))];
  return '\ufeff' + lines.join('\r\n') + '\r\n';
}

export const isoDay = (ms: number | Date | null | undefined) => {
  if (ms === null || ms === undefined) return '';
  const d = new Date(ms);
  return Number.isNaN(d.getTime()) ? '' : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export const isoTime = (ms: number | Date | null | undefined) => {
  if (ms === null || ms === undefined) return '';
  const d = new Date(ms);
  return Number.isNaN(d.getTime()) ? '' : `${isoDay(d)} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

/** "nexus-bills-2026-12-21.csv" */
export const exportName = (what: string, now: number) => `nexus-${what}-${isoDay(now)}.csv`;

/** Saves text as a file in the browser. */
export const downloadCsv = (name: string, csv: string) => downloadFile(name, csv, 'text/csv;charset=utf-8');
export function downloadFile(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
