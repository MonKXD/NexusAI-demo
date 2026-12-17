export type PassStatus = 'valid' | 'upcoming' | 'expired' | 'used' | 'cancelled';

export interface Pass {
  id: string;
  visitorName: string;
  visitorPhone: string;
  purpose: string;
  flat: string;
  createdBy: string;
  createdByName: string;
  validFrom: number; // ms
  validUntil: number; // ms
  maxEntries: number;
  entries: number;
  status: 'active' | 'cancelled';
  lastEntryAt: number | null;
}

export interface LogRow {
  id: string;
  passId: string;
  visitorName: string;
  flat: string;
  guardName: string;
  result: 'entry' | 'exit' | 'denied';
  reason: string;
  at: number;
}

/** Where a pass stands right now. Only "valid" lets someone in. */
export function passStatus(p: Pass, now: number): PassStatus {
  if (p.status === 'cancelled') return 'cancelled';
  if (p.entries >= p.maxEntries) return 'used';
  if (now < p.validFrom) return 'upcoming';
  if (now > p.validUntil) return 'expired';
  return 'valid';
}

export const STATUS_TEXT: Record<PassStatus, string> = {
  valid: 'Valid', upcoming: 'Not valid yet', expired: 'Expired', used: 'All entries used', cancelled: 'Cancelled',
};

/** The QR holds only this text: the society and the random pass id. No names, no flat. */
export const encodePassCode = (societyId: string, passId: string) => `nexus-pass:${societyId}:${passId}`;

/** Accepts a scanned QR text, or a pass id typed by hand (then the guard's own society is used). */
export function parsePassCode(text: string, ownSociety: string): { societyId: string; passId: string } | null {
  const t = text.trim();
  const m = /^nexus-pass:([A-Za-z0-9_-]{1,60}):([A-Za-z0-9]{10,40})$/.exec(t);
  if (m) return { societyId: m[1], passId: m[2] };
  if (/^[A-Za-z0-9]{10,40}$/.test(t)) return { societyId: ownSociety, passId: t };
  return null;
}

export interface NewPassInput { visitorName: string; phone?: string; purpose: string; from: number; until: number; entries: number }

/** Returns a plain-language problem, or '' when the input is fine. Mirrors firestore.rules. */
export function checkNewPass(i: NewPassInput, now: number): string {
  if (!i.visitorName.trim()) return 'Enter the visitor\'s name.';
  if (i.visitorName.trim().length > 60) return 'The visitor\'s name is too long.';
  if (!/^[0-9+ ()-]{0,20}$/.test(i.phone ?? '')) return 'The phone number can only have digits, spaces, + ( ) and -.';
  if (i.purpose.length > 80) return 'The purpose is too long (80 characters at most).';
  if (!Number.isFinite(i.from) || !Number.isFinite(i.until)) return 'Choose when the pass starts and ends.';
  if (i.until <= i.from) return 'The end time must be after the start time.';
  if (i.until <= now) return 'That time has already passed.';
  if (i.until - i.from > 31 * 24 * 3600 * 1000) return 'A pass can last 31 days at most.';
  if (!Number.isInteger(i.entries) || i.entries < 1 || i.entries > 100) return 'Entries must be a whole number from 1 to 100.';
  return '';
}

/** Decides what the guard may do with a scanned pass. Never trusts a pass that is not valid right now. */
export function entryDecision(p: Pass | null, now: number): { ok: boolean; reason: string } {
  if (!p) return { ok: false, reason: 'Pass not found' };
  const s = passStatus(p, now);
  return s === 'valid' ? { ok: true, reason: '' } : { ok: false, reason: STATUS_TEXT[s] };
}

/** Time left on a pass, as HH:MM:SS, and how much of the window has gone (0 to 1). Null before the pass starts. */
export function validityLeft(p: Pass, now: number): { text: string; used: number } | null {
  if (now < p.validFrom) return null;
  const left = Math.max(0, p.validUntil - now);
  const total = Math.max(1, p.validUntil - p.validFrom);
  const t = Math.floor(left / 1000);
  const hh = Math.floor(t / 3600), mm = Math.floor((t % 3600) / 60), ss = t % 60;
  const text = hh >= 48 ? `${Math.floor(hh / 24)} days left` : `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')} left`;
  return { text, used: Math.min(1, Math.max(0, 1 - left / total)) };
}

/** Text for the phone's share sheet. Holds the code only (no phone number, no address). */
export function sharePassText(societyId: string, p: Pass): string {
  return `Visitor pass for ${p.visitorName} (Flat ${p.flat}). Show this code at the gate: ${encodePassCode(societyId, p.id)}`;
}
