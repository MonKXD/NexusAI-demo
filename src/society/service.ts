import { collection, doc, onSnapshot, query, writeBatch } from 'firebase/firestore';
import type { Profile } from '../auth/types';
import { commitOfflineSafe } from '../data/service';
import { getFirebase } from '../firebase/config';
import { RELATIONS, type Block, type Contact, type DirEntry, type Flat, type Member, type Relation } from './types';

const col = (me: Profile, name: string) => collection(getFirebase().db, 'societies', me.societyId, name);

export function watchBlocks(me: Profile, cb: (l: Block[]) => void, onError: (e: Error) => void) {
  return onSnapshot(query(col(me, 'blocks')), (s) => cb(s.docs.map((d) => ({ id: d.id, name: String(d.data().name ?? ''), floorPlanUrl: (d.data().floorPlanUrl as string | null | undefined) ?? null }))), onError);
}

export function watchFlats(me: Profile, cb: (l: Flat[]) => void, onError: (e: Error) => void) {
  return onSnapshot(query(col(me, 'flats')), (s) => cb(s.docs.map((d) => ({ id: d.id, block: String(d.data().block), floor: Number(d.data().floor), number: String(d.data().number) }))), onError);
}

export function watchDirectory(me: Profile, cb: (l: DirEntry[]) => void, onError: (e: Error) => void) {
  return onSnapshot(query(col(me, 'directory')), (s) => cb(s.docs.map((d) => ({ uid: d.id, name: String(d.data().name), flat: String(d.data().flat), role: String(d.data().role) }))), onError);
}

/** Phone numbers and emails. Only the admin, facility manager and guard may read all of them. */
export function watchContacts(me: Profile, cb: (l: Contact[]) => void, onError: (e: Error) => void) {
  return onSnapshot(query(col(me, 'contacts')), (s) => cb(s.docs.map((d) => ({ uid: d.id, phone: String(d.data().phone ?? ''), email: String(d.data().email ?? '') }))), onError);
}

export const canSeeContacts = (me: Profile) => me.role === 'societyAdmin' || me.role === 'facility' || me.role === 'guard';

export async function addBlock(me: Profile, name: string, floorPlanUrl: string) {
  const { db } = getFirebase();
  const batch = writeBatch(db);
  const url = floorPlanUrl.trim();
  batch.set(doc(col(me, 'blocks')), url ? { name: name.trim(), floorPlanUrl: url } : { name: name.trim() });
  await commitOfflineSafe(batch, `Block "${name.trim()}" could not be saved`);
}

export async function setFloorPlan(me: Profile, block: Block, floorPlanUrl: string) {
  const { db } = getFirebase();
  const batch = writeBatch(db);
  const url = floorPlanUrl.trim();
  batch.set(doc(col(me, 'blocks'), block.id), url ? { name: block.name, floorPlanUrl: url } : { name: block.name });
  await commitOfflineSafe(batch, 'The floor plan link could not be saved');
}

export async function addFlats(me: Profile, block: string, floor: number, numbers: string[]) {
  const { db } = getFirebase();
  const batch = writeBatch(db);
  for (const number of numbers) batch.set(doc(col(me, 'flats')), { block, floor, number });
  await commitOfflineSafe(batch, 'The flats could not be saved');
}

export async function removeFlat(me: Profile, flat: Flat) {
  const { db } = getFirebase();
  const batch = writeBatch(db);
  batch.delete(doc(col(me, 'flats'), flat.id));
  await commitOfflineSafe(batch, 'The flat could not be removed');
}

export function watchMembers(me: Profile, cb: (l: Member[]) => void, onError: (e: Error) => void) {
  return onSnapshot(query(col(me, 'householdMembers')), (s) => cb(s.docs.map((d) => ({ id: d.id, ownerUid: String(d.data().ownerUid), flat: String(d.data().flat), name: String(d.data().name), relation: (RELATIONS.includes(d.data().relation) ? d.data().relation : 'Other') as Relation }))), onError);
}
export async function addMember(me: Profile, name: string, relation: Relation) {
  const { db } = getFirebase();
  const batch = writeBatch(db);
  batch.set(doc(col(me, 'householdMembers')), { ownerUid: me.uid, flat: me.flat, name: name.trim(), relation });
  await commitOfflineSafe(batch, `${name.trim()} could not be saved`);
}
export async function removeMember(me: Profile, m: Member) {
  const { db } = getFirebase();
  const batch = writeBatch(db);
  batch.delete(doc(col(me, 'householdMembers'), m.id));
  await commitOfflineSafe(batch, 'The household member could not be removed');
}
