export interface Block { id: string; name: string; floorPlanUrl: string | null }
export interface Flat { id: string; block: string; floor: number; number: string }
export interface DirEntry { uid: string; name: string; flat: string; role: string }
export type Relation = 'Spouse' | 'Child' | 'Parent' | 'Other';
export const RELATIONS: Relation[] = ['Spouse', 'Child', 'Parent', 'Other'];
export interface Member { id: string; ownerUid: string; flat: string; name: string; relation: Relation }
export interface Contact { uid: string; phone: string; email: string }

/** "A-101, A-102\nA-103" -> ["A-101","A-102","A-103"]. Trims, drops blanks and repeats, refuses very long names. */
export function parseFlatNumbers(text: string): { numbers: string[]; tooLong: string[] } {
  const seen = new Set<string>();
  const numbers: string[] = [];
  const tooLong: string[] = [];
  for (const raw of text.split(/[\n,;]+/)) {
    const n = raw.trim();
    if (!n) continue;
    if (n.length > 20) { tooLong.push(n); continue; }
    const key = n.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    numbers.push(n);
  }
  return { numbers, tooLong };
}

/** Only https links are accepted as floor plan links (same rule as firestore.rules). */
export function isHttpsLink(v: string): boolean {
  return /^https:\/\/[^ ]{4,490}$/.test(v.trim());
}

export interface FloorGroup { floor: number; flats: Flat[] }
export interface BlockGroup { name: string; floors: FloorGroup[] }

/** Block > floor (top floor first) > flats sorted naturally ("A-2" before "A-10"). */
export function groupFlats(blocks: Block[], flats: Flat[]): BlockGroup[] {
  const names = [...new Set([...blocks.map((b) => b.name), ...flats.map((f) => f.block)])].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  return names.map((name) => {
    const byFloor = new Map<number, Flat[]>();
    for (const f of flats.filter((x) => x.block === name)) byFloor.set(f.floor, [...(byFloor.get(f.floor) ?? []), f]);
    const floors = [...byFloor.entries()]
      .sort((a, b) => b[0] - a[0])
      .map(([floor, list]) => ({ floor, flats: list.sort((a, b) => a.number.localeCompare(b.number, undefined, { numeric: true })) }));
    return { name, floors };
  });
}

/** Case-insensitive match on name, flat or role label. Empty search shows everyone. */
export function filterDirectory(list: DirEntry[], q: string, roleLabel: (r: string) => string): DirEntry[] {
  const s = q.trim().toLowerCase();
  const out = s ? list.filter((e) => [e.name, e.flat, roleLabel(e.role)].some((t) => t.toLowerCase().includes(s))) : list;
  return [...out].sort((a, b) => a.flat.localeCompare(b.flat, undefined, { numeric: true }) || a.name.localeCompare(b.name));
}

/** Household members grouped under the resident who listed them. */
export function membersByOwner(list: Member[]): Map<string, Member[]> {
  const m = new Map<string, Member[]>();
  for (const x of list) m.set(x.ownerUid, [...(m.get(x.ownerUid) ?? []), x]);
  return m;
}
export function checkMember(name: string): string {
  if (!name.trim()) return 'Enter a name.';
  if (name.trim().length > 60) return 'The name is too long (60 characters at most).';
  return '';
}
