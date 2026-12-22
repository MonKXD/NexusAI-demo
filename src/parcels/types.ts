/** Parcels at the gate (Phase 34). Pure helpers, matched to firestore.rules. */
export type ParcelStatus = 'expected' | 'waiting' | 'collected';
export const STATUSES: readonly ParcelStatus[] = ['expected', 'waiting', 'collected'];
export const KEEP_DAYS = 30; // collected parcels leave the lists after this many days (they stay in the export)
export const DAY_MS = 86_400_000;

export interface Parcel {
  id: string; flat: string; ownerUid: string; ownerName: string; courier: string; note: string; shelf: string; photo: string; status: ParcelStatus;
  createdBy: string; createdByName: string; createdAt: number; receivedAt: number | null; collectedAt: number | null; collectedBy: string;
}

export function checkParcel(courier: string, note: string, shelf: string): string {
  if (!courier.trim()) return 'Enter the courier or sender name.';
  if (courier.trim().length > 60) return 'The courier name must be 60 letters or fewer.';
  if (note.trim().length > 200) return 'The note must be 200 letters or fewer.';
  if (shelf.trim().length > 20) return 'The shelf or slot must be 20 letters or fewer.';
  return '';
}

/** Collected parcels older than KEEP_DAYS are hidden. Parcels still expected or waiting always show. */
export function visibleParcels(list: Parcel[], now: number): Parcel[] {
  return list.filter((p) => p.status !== 'collected' || p.collectedAt === null || now - p.collectedAt <= KEEP_DAYS * DAY_MS);
}

/** Newest activity first: waiting before expected before collected, then newest. */
export function sortParcels(list: Parcel[]): Parcel[] {
  const rank: Record<ParcelStatus, number> = { waiting: 0, expected: 1, collected: 2 };
  const at = (p: Parcel) => p.collectedAt ?? p.receivedAt ?? p.createdAt;
  return [...list].sort((a, b) => rank[a.status] - rank[b.status] || at(b) - at(a));
}

/** The resident's flat match for the guard: residents of that flat from the directory (case and spaces ignored). */
export const flatKey = (s: string) => s.replace(/[\s-]/g, '').toLowerCase();
export function residentsOfFlat<T extends { flat: string; role: string }>(dir: T[], flat: string): T[] {
  const k = flatKey(flat);
  return k ? dir.filter((d) => d.role === 'resident' && flatKey(d.flat) === k) : [];
}

export function arrivedText(p: Pick<Parcel, 'courier' | 'shelf' | 'flat'>) {
  return { title: `Parcel for flat ${p.flat}`, body: `From ${p.courier}.${p.shelf.trim() ? ` Kept at ${p.shelf.trim()}.` : ''} Collect it from the gate.` };
}
