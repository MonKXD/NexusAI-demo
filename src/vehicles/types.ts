/** Vehicle registry and gate check (Phase 37). Pure helpers, matched to firestore.rules. */
export type VehicleKind = 'car' | 'bike' | 'other';
export const KINDS: readonly VehicleKind[] = ['car', 'bike', 'other'];
export const MAX_PER_FLAT = 3;

export interface Vehicle {
  id: string; plate: string; kind: VehicleKind; make: string; colour: string; parking: string; sticker: string;
  flat: string; flatKey: string; ownerUid: string; ownerName: string; slot: number; createdAt: number;
}

/** The plate as the document id: capital letters and digits only ("mh 12-ab 1234" becomes "MH12AB1234"). */
export const plateKey = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');
/** The flat as used for the slot ids: lower case, no spaces or dashes. */
export const flatKeyOf = (s: string) => s.toLowerCase().replace(/[\s-]/g, '');
export const slotId = (flatKey: string, slot: number) => `${flatKey}_${slot}`;

export interface VehicleInput { plate: string; kind: VehicleKind; make: string; colour: string; parking: string; sticker: string }

export function checkVehicle(v: VehicleInput, changingPlate = true): string {
  if (changingPlate) {
    const k = plateKey(v.plate);
    if (!k) return 'Enter the number plate.';
    if (k.length < 4 || k.length > 12) return 'The number plate must have 4 to 12 letters and digits.';
    if (v.plate.trim().length > 20) return 'The number plate must be 20 characters or fewer.';
  }
  if (!KINDS.includes(v.kind)) return 'Choose the vehicle type.';
  if (v.make.trim().length > 40) return 'The make must be 40 letters or fewer.';
  if (v.colour.trim().length > 30) return 'The colour must be 30 letters or fewer.';
  if (v.parking.trim().length > 20) return 'The parking slot must be 20 letters or fewer.';
  if (v.sticker.trim().length > 20) return 'The sticker number must be 20 letters or fewer.';
  return '';
}

/** The lowest free slot (1 to 3) of this flat, or 0 if the flat already has the most it may. */
export function freeSlot(mine: Pick<Vehicle, 'slot' | 'flatKey'>[], flatKey: string): number {
  const used = new Set(mine.filter((v) => v.flatKey === flatKey).map((v) => v.slot));
  for (let n = 1; n <= MAX_PER_FLAT; n++) if (!used.has(n)) return n;
  return 0;
}

export function filterVehicles(list: Vehicle[], q: string): Vehicle[] {
  const s = q.trim().toLowerCase(); const k = plateKey(q);
  return list.filter((v) => !s || (k && v.id.includes(k)) || v.flat.toLowerCase().includes(s) || v.ownerName.toLowerCase().includes(s))
    .sort((a, b) => a.flat.localeCompare(b.flat, undefined, { numeric: true }) || a.slot - b.slot);
}
