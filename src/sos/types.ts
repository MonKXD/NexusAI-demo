import type { Profile } from '../auth/types';

/** SOS (Phase 20). Pure helpers, matched to the 2-minute slot in firestore.rules. */
export const SOS_ROLES = ['societyAdmin', 'facility', 'guard'] as const; // who is told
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
