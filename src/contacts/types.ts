/** Emergency contacts directory (Phase 22). Matches firestore.rules. */
import { checkNumber } from '../sos/types';

export const CATEGORIES = ['doctor', 'hospital', 'pharmacy', 'plumber', 'electrician', 'repair', 'other'] as const;
export type Category = (typeof CATEGORIES)[number];
export const CATEGORY_LABEL: Record<Category, string> = { doctor: 'Doctor', hospital: 'Hospital', pharmacy: 'Pharmacy', plumber: 'Plumber', electrician: 'Electrician', repair: 'Repairs', other: 'Other' };
export const MAX_CONTACTS = 100;

export interface Contact { id: string; name: string; category: Category; phone: string; note: string }

export function checkContact(name: string, phone: string, note: string): string {
  if (phone.trim().length > 20) return 'The phone number must be 20 characters or fewer.';
  if (note.trim().length > 120) return 'The note must be 120 letters or fewer.';
  return checkNumber(name, phone).replace('Enter a name, for example Guard room.', 'Enter a name, for example Dr. Mehta.');
}

/** Filters by category and by text in the name, note or phone. Sorted by category then name. */
export function filterContacts(list: Contact[], text: string, category: Category | 'all'): Contact[] {
  const q = text.trim().toLowerCase();
  return list
    .filter((c) => (category === 'all' || c.category === category) && (!q || `${c.name} ${c.note} ${c.phone}`.toLowerCase().includes(q)))
    .sort((a, b) => CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category) || a.name.localeCompare(b.name));
}
