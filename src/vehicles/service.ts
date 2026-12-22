import { Timestamp, collection, doc, getDoc, onSnapshot, query, runTransaction, serverTimestamp, where, writeBatch, type DocumentData } from 'firebase/firestore';
import type { Profile } from '../auth/types';
import { commitOfflineSafe } from '../data/service';
import { getFirebase } from '../firebase/config';
import { MAX_PER_FLAT, checkVehicle, flatKeyOf, plateKey, slotId, type Vehicle, type VehicleInput, type VehicleKind } from './types';

const col = (sid: string, name: string) => collection(getFirebase().db, 'societies', sid, name);
const toVehicle = (id: string, d: DocumentData): Vehicle => ({
  id, plate: String(d.plate ?? id), kind: d.kind === 'bike' ? 'bike' : d.kind === 'other' ? 'other' : 'car' as VehicleKind, make: String(d.make ?? ''), colour: String(d.colour ?? ''), parking: String(d.parking ?? ''),
  sticker: String(d.sticker ?? ''), flat: String(d.flat ?? ''), flatKey: String(d.flatKey ?? ''), ownerUid: String(d.ownerUid ?? ''), ownerName: String(d.ownerName ?? ''), slot: Number(d.slot ?? 0),
  createdAt: (d.createdAt as Timestamp | null | undefined)?.toMillis?.() ?? Date.now(),
});

/** A resident sees their own vehicles; the admin sees all. (The guard cannot list: they look up one plate at a time.) */
export function watchVehicles(me: Profile, cb: (l: Vehicle[]) => void, onError: (e: Error) => void) {
  const q = me.role === 'societyAdmin' ? query(col(me.societyId, 'vehicles')) : query(col(me.societyId, 'vehicles'), where('ownerUid', '==', me.uid));
  return onSnapshot(q, (s) => cb(s.docs.map((d) => toVehicle(d.id, d.data({ serverTimestamps: 'estimate' })))), onError);
}

/** The guard looks up one plate. Returns null if nothing is registered under it. */
export async function lookupPlate(me: Profile, plate: string): Promise<Vehicle | null> {
  const k = plateKey(plate);
  if (k.length < 4 || k.length > 12) throw new Error('The number plate must have 4 to 12 letters and digits.');
  const s = await getDoc(doc(col(me.societyId, 'vehicles'), k));
  return s.exists() ? toVehicle(s.id, s.data()) : null;
}

/**
 * Registers a vehicle and takes one of the flat's three slots, in one all-or-nothing write. A plate can be registered only once.
 * If the slot we picked was taken a moment ago (another phone of the same flat), the next free slot is tried. Each try is a direct
 * server write, because a refused queued write would hold up the ones after it.
 */
export async function addVehicle(me: Profile, input: VehicleInput, mine: Vehicle[]): Promise<void> {
  const bad = checkVehicle(input);
  if (bad) throw new Error(bad);
  const fk = flatKeyOf(me.flat);
  const taken = new Set(mine.filter((v) => v.flatKey === fk).map((v) => v.slot));
  const candidates = Array.from({ length: MAX_PER_FLAT }, (_, i) => i + 1).filter((n) => !taken.has(n));
  if (candidates.length === 0) throw new Error(`A flat can register at most ${MAX_PER_FLAT} vehicles. Remove one first.`);
  const id = plateKey(input.plate);
  const { db } = getFirebase();
  let last: unknown = null;
  for (const slot of candidates) {
    try {
      await runTransaction(db, async (tx) => {
        tx.set(doc(col(me.societyId, 'vehicles'), id), {
          plate: input.plate.trim(), kind: input.kind, make: input.make.trim(), colour: input.colour.trim(), parking: input.parking.trim(), sticker: input.sticker.trim(),
          flat: me.flat, flatKey: fk, ownerUid: me.uid, ownerName: me.name, slot, createdAt: serverTimestamp(),
        });
        tx.set(doc(col(me.societyId, 'vehicleSlots'), slotId(fk, slot)), { plate: id });
      });
      return;
    } catch (e) { last = e; if ((e as { code?: string })?.code !== 'permission-denied') break; }
  }
  throw last instanceof Error ? last : new Error('The vehicle could not be saved');
}

export async function updateVehicle(me: Profile, v: Vehicle, input: VehicleInput): Promise<void> {
  const bad = checkVehicle(input, false);
  if (bad) throw new Error(bad);
  const batch = writeBatch(getFirebase().db);
  batch.update(doc(col(me.societyId, 'vehicles'), v.id), { kind: input.kind, make: input.make.trim(), colour: input.colour.trim(), parking: input.parking.trim(), sticker: input.sticker.trim() });
  await commitOfflineSafe(batch, 'The vehicle could not be saved');
}

/** Removes the vehicle and frees its slot together. */
export async function removeVehicle(me: Profile, v: Vehicle): Promise<void> {
  const batch = writeBatch(getFirebase().db);
  batch.delete(doc(col(me.societyId, 'vehicles'), v.id));
  batch.delete(doc(col(me.societyId, 'vehicleSlots'), slotId(v.flatKey, v.slot)));
  await commitOfflineSafe(batch, 'The vehicle could not be removed');
}
