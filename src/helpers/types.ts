/** Domestic helpers (Phase 21). Pure helpers, matched to firestore.rules. */
export const KINDS = ['maid', 'driver', 'cook', 'cleaner', 'nanny', 'other'] as const;
export type Kind = (typeof KINDS)[number];
export const KIND_LABEL: Record<Kind, string> = { maid: 'Maid', driver: 'Driver', cook: 'Cook', cleaner: 'Cleaner', nanny: 'Nanny', other: 'Other' };

export interface Helper { id: string; name: string; kind: Kind; phone: string; code: string; flat: string; createdBy: string; createdByName: string; active: boolean }
export interface HelperRow { id: string; helperId: string; helperName: string; kind: string; flat: string; owner: string | null; guardName: string; result: 'in' | 'out' | 'denied'; reason: string; at: number }

/** A random 6-digit code (leading zeros allowed). `rand` is only replaced in tests. */
export function makeCode(rand: () => number = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32): string {
  return String(Math.floor(rand() * 1_000_000)).padStart(6, '0');
}
export const isCode = (s: string) => /^[0-9]{6}$/.test(s.trim());
export const spaced = (code: string) => `${code.slice(0, 3)} ${code.slice(3)}`;
/** Digits only, so "123 456" and "123-456" both work when the guard types them. */
export const cleanCode = (s: string) => s.replace(/\D/g, '');

export function checkHelper(name: string, phone: string): string {
  if (!name.trim()) return 'Enter the helper\'s name.';
  if (name.trim().length > 60) return 'The name must be 60 letters or fewer.';
  if (!/^[0-9+ ()-]{0,20}$/.test(phone.trim())) return 'The phone number can only have digits, spaces, + ( ) and -.';
  return '';
}

/** What the guard may do with a code. Never lets in a helper that is stopped or not found. */
export function entryDecision(h: Helper | null): { ok: boolean; reason: string } {
  if (!h) return { ok: false, reason: 'Code not found' };
  if (!h.active) return { ok: false, reason: 'Stopped by the resident' };
  return { ok: true, reason: '' };
}

/** The last in/out of one helper, newest row wins. Null when never seen. */
export function lastMove(rows: HelperRow[], helperId: string): HelperRow | null {
  let best: HelperRow | null = null;
  for (const r of rows) if (r.helperId === helperId && (r.result === 'in' || r.result === 'out') && (!best || r.at > best.at)) best = r;
  return best;
}

const dayKey = (ms: number) => { const d = new Date(ms); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };
/** Days this calendar month on which the helper was logged IN at least once. A day with only an "out" or a refusal does not count. */
export function daysThisMonth(rows: HelperRow[], helperId: string, now: number): number {
  const n = new Date(now);
  const days = new Set<string>();
  for (const r of rows) {
    if (r.helperId !== helperId || r.result !== 'in') continue;
    const d = new Date(r.at);
    if (d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth()) days.add(dayKey(r.at));
  }
  return days.size;
}

export function arrivalText(h: Pick<Helper, 'name' | 'kind'>) {
  return { title: `${h.name} (${KIND_LABEL[h.kind]}) has arrived`, body: 'Logged in at the gate by the guard.' };
}
