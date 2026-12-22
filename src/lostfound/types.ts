/** Lost and found board (Phase 36). Pure helpers, matched to firestore.rules. */
export type LostKind = 'lost' | 'found';
export type LostStatus = 'open' | 'returned';
export const KEEP_DAYS = 30; // returned items leave the board after this many days
export const DAY_MS = 86_400_000;

export interface LostItem {
  id: string; kind: LostKind; title: string; description: string; place: string; date: string; keptAt: string; photo: string; status: LostStatus;
  createdBy: string; createdByName: string; createdAt: number; closedAt: number | null; closedBy: string;
}

export function checkItem(kind: LostKind, title: string, description: string, place: string, date: string, keptAt: string): string {
  if (!title.trim()) return 'Enter what the item is.';
  if (title.trim().length > 60) return 'The title must be 60 letters or fewer.';
  if (description.trim().length > 300) return 'The description must be 300 letters or fewer.';
  if (place.trim().length > 60) return 'The place must be 60 letters or fewer.';
  if (date && !/^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(date)) return 'Choose a valid date.';
  if (kind === 'found' && keptAt.trim().length > 40) return 'The kept-at note must be 40 letters or fewer.';
  return '';
}

/** Returned items older than KEEP_DAYS are hidden. Open items always show. */
export function visibleItems(list: LostItem[], now: number): LostItem[] {
  return list.filter((i) => i.status === 'open' || i.closedAt === null || now - i.closedAt <= KEEP_DAYS * DAY_MS);
}

/** Open items first, newest first; returned items after, newest first. */
export function sortItems(list: LostItem[]): LostItem[] {
  const at = (i: LostItem) => i.closedAt ?? i.createdAt;
  return [...list].sort((a, b) => Number(a.status === 'returned') - Number(b.status === 'returned') || at(b) - at(a));
}

export function newText(i: Pick<LostItem, 'kind' | 'title' | 'place' | 'keptAt'>) {
  const where = i.kind === 'found' && i.keptAt.trim() ? ` Kept at ${i.keptAt.trim()}.` : i.place.trim() ? ` Place: ${i.place.trim()}.` : '';
  return { title: `${i.kind === 'lost' ? 'Lost' : 'Found'}: ${i.title.trim()}`.slice(0, 120), body: `Posted on the lost and found board.${where}` };
}

export function returnedText(i: Pick<LostItem, 'title'>, by: string) {
  return { title: `Returned: ${i.title.trim()}`.slice(0, 120), body: `${by} marked your lost and found post as returned.` };
}
