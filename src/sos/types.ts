import type { Profile } from '../auth/types';

/** SOS (Phase 20). Pure helpers, matched to the 2-minute slot in firestore.rules. */
export const SOS_ROLES = ['societyAdmin', 'facility', 'guard'] as const; // who is told
export type SosRole = (typeof SOS_ROLES)[number];
export const SOS_SLOT_MS = 120_000; // one alert per person per responder role per 2 minutes
export const sosDocId = (role: string, uid: string, now: number) => `sos_${role}_${uid}_${Math.floor(now / SOS_SLOT_MS)}`;

export const HOLD_MS = 2000;
export const CANCEL_SECONDS = 10;
/** Only the browser tests shorten the safety catch, and only in the test build. */
export const timings = () => {
  const fast = import.meta.env.MODE === 'e2e' && typeof localStorage !== 'undefined' && localStorage.getItem('nexus.sos.test') === '1';
  return fast ? { hold: 300, cancel: 2 } : { hold: HOLD_MS, cancel: CANCEL_SECONDS };
};

export interface EmergencyNumber { label: string; phone: string }
/** The national numbers, always shown. They are not stored and cannot be removed. */
export const NATIONAL: EmergencyNumber[] = [
  { label: 'Police', phone: '100' },
  { label: 'Fire brigade', phone: '101' },
  { label: 'Ambulance', phone: '102' },
];
export const MAX_NUMBERS = 8;

export const digitsOf = (s: string) => s.replace(/\D/g, '');
/** A label and a plausible phone number. Returns an error text, or '' when fine. */
export function checkNumber(label: string, phone: string): string {
  if (!label.trim()) return 'Enter a name, for example Guard room.';
  if (label.trim().length > 40) return 'The name must be 40 letters or fewer.';
  if (!/^[+\d][\d\s-]*$/.test(phone.trim()) || digitsOf(phone).length < 3 || digitsOf(phone).length > 15) return 'Enter a phone number with 3 to 15 digits.';
  return '';
}
export const telHref = (phone: string) => `tel:${phone.trim().startsWith('+') ? '+' : ''}${digitsOf(phone)}`;

/** What responders read. Name and flat only: no location is collected. */
export function sosText(me: Pick<Profile, 'name' | 'flat' | 'phone'>) {
  const phone = me.phone.trim();
  return { title: `SOS: ${me.name} needs help`, body: `Flat ${me.flat}${phone ? ` · call ${phone}` : ''}. Pressed SOS in the app. Check on them and call the emergency services if needed.`.slice(0, 300) };
}

/** Phase 28: responders say "I'm on it". One reply per responder per SOS, kept for one hour. */
export const REPLY_SLOTS = 30; // 30 slots of 2 minutes
export const sosSlot = (ms: number) => Math.floor(ms / SOS_SLOT_MS);
export const replyId = (senderUid: string, slot: number, responderUid: string) => `${senderUid}_${slot}_${responderUid}`;
export type ReplyStatus = 'onit' | 'resolved';
export interface SosReply { id: string; senderUid: string; slot: number; responderUid: string; responderName: string; responderRole: string; status: ReplyStatus; updatedAtMs: number }

/** Reads the person and the slot out of an SOS notice id (`sos_<role>_<uid>_<slot>`). Anything else is not an SOS. */
export function parseSosId(id: string): { role: string; senderUid: string; slot: number } | null {
  const m = /^sos_(societyAdmin|facility|guard)_([A-Za-z0-9]{1,40})_(\d{1,10})$/.exec(id);
  return m ? { role: m[1], senderUid: m[2], slot: Number(m[3]) } : null;
}
export const ROLE_WORD: Record<string, string> = { societyAdmin: 'Society admin', facility: 'Facility manager', guard: 'Security guard' };

/** The notice the person who pressed SOS receives. */
export function replyNotice(r: Pick<SosReply, 'responderName' | 'responderRole'>) {
  const who = `${r.responderName} (${ROLE_WORD[r.responderRole] ?? 'Staff'})`;
  return { title: `${who} is on it`, body: `${who} saw your SOS and is on the way. Keep calling the emergency numbers if you are in danger.` };
}

/** Newest first; only replies for this SOS that are still "on it" count as coming. */
export function whoIsComing(list: SosReply[], senderUid: string, slot: number) {
  const mine = list.filter((r) => r.senderUid === senderUid && r.slot === slot);
  return { coming: mine.filter((r) => r.status === 'onit'), resolvedBy: mine.filter((r) => r.status === 'resolved') };
}
/** The latest SOS (slot) a person pressed that still has replies, so the sender screen knows what to show. */
export function latestSlot(list: SosReply[]): number | null {
  return list.length ? Math.max(...list.map((r) => r.slot)) : null;
}

/** Phase 29: a location the person who pressed SOS chose to share. Kept for one hour (same window as replies), then hidden. */
export interface SosLocation { id: string; senderUid: string; slot: number; lat: number; lng: number; accM: number; atMs: number }
export const locId = (senderUid: string, slot: number) => `${senderUid}_${slot}`;
export const round5 = (n: number) => Math.round(n * 1e5) / 1e5;
/** True for a real position: latitude -90..90, longitude -180..180, accuracy 0..100000 m. */
export function validLoc(lat: unknown, lng: unknown, accM: unknown): boolean {
  return typeof lat === 'number' && typeof lng === 'number' && typeof accM === 'number'
    && Number.isFinite(lat) && Number.isFinite(lng) && Number.isFinite(accM)
    && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180 && accM >= 0 && accM <= 100000;
}
/** Opens in the phone's map app or the browser. */
export const mapLink = (lat: number, lng: number) => `https://www.google.com/maps?q=${round5(lat)},${round5(lng)}`;
/** The phrase (with {n}) and number for "about 25 m" or "about 1.2 km", so a screen can translate it. Never claims more precision than the phone reported. */
export function accParts(accM: number): { text: string; n: string } {
  const m = Math.max(1, Math.round(accM));
  return m >= 1000 ? { text: 'about {n} km', n: (m / 1000).toFixed(1) } : { text: 'about {n} m', n: String(m) };
}
export const accText = (accM: number): string => { const p = accParts(accM); return p.text.replace('{n}', p.n); };
/** "just now" or "{n} min ago", as a phrase and a number. */
export function agoParts(atMs: number, now = Date.now()): { text: string; n: string } {
  const min = Math.floor(Math.max(0, now - atMs) / 60000);
  return min < 1 ? { text: 'just now', n: '' } : { text: '{n} min ago', n: String(min) };
}
export const agoText = (atMs: number, now = Date.now()): string => { const p = agoParts(atMs, now); return p.text.replace('{n}', p.n); };
/** The shared location for one SOS, if there is one and it is still inside the hour. */
export function locationFor(list: SosLocation[] | null, senderUid: string, slot: number, now = Date.now()): SosLocation | null {
  if (sosSlot(now) - slot > REPLY_SLOTS - 1) return null;
  return list?.find((l) => l.senderUid === senderUid && l.slot === slot) ?? null;
}
