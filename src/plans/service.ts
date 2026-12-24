import { Timestamp, collection, doc, getDocs, limit, onSnapshot, orderBy, query, serverTimestamp, writeBatch, type DocumentData } from 'firebase/firestore';
import type { Profile } from '../auth/types';
import { commitOfflineSafe } from '../data/service';
import { getFirebase } from '../firebase/config';
import { MAX_LAYOUT_CHARS, MAX_VERSIONS_SHOWN, checkLayout, checkScope, cleanLayout, encodeLayout, type FloorLayout, type FloorPlanDoc } from './types';

const col = (sid: string) => collection(getFirebase().db, 'societies', sid, 'floorPlans');
const ms = (v: unknown) => (v as Timestamp | null | undefined)?.toMillis?.() ?? null;

export interface PlanRecord extends FloorPlanDoc { image: string; updatedByName: string; updatedAt: number | null }
const toRecord = (id: string, d: DocumentData): PlanRecord => ({
  id, block: String(d.block ?? ''), floorFrom: Number(d.floorFrom ?? 0), floorTo: Number(d.floorTo ?? 0), version: Number(d.version ?? 1),
  layout: cleanLayout(d.layout), image: String(d.image ?? ''), updatedByName: String(d.updatedByName ?? ''), updatedAt: ms(d.updatedAt),
});

/** Every plan of the society. A saved layout is cleaned again here, so a damaged record can never break the 3D view. */
export function watchPlans(me: Profile, cb: (l: PlanRecord[]) => void, onError: (e: Error) => void) {
  return onSnapshot(col(me.societyId), (s) => cb(s.docs.map((d) => toRecord(d.id, d.data({ serverTimestamps: 'estimate' }))).sort((a, b) => a.block.localeCompare(b.block, undefined, { numeric: true }) || a.floorFrom - b.floorFrom)), onError);
}

export interface PlanVersion { id: string; version: number; layout: FloorLayout; savedAt: number | null; savedByName: string }
export function watchVersions(me: Profile, planId: string, cb: (l: PlanVersion[]) => void, onError: (e: Error) => void) {
  const q = query(collection(getFirebase().db, 'societies', me.societyId, 'floorPlans', planId, 'versions'), orderBy('version', 'desc'), limit(MAX_VERSIONS_SHOWN));
  return onSnapshot(q, (s) => cb(s.docs.map((d) => ({ id: d.id, version: Number(d.data().version ?? 0), layout: cleanLayout(d.data().layout), savedAt: ms(d.data({ serverTimestamps: 'estimate' }).savedAt), savedByName: String(d.data().savedByName ?? '') }))), onError);
}

export interface SavePlan { id: string | null; block: string; floorFrom: number; floorTo: number; image: string; layout: FloorLayout; version: number; others: FloorPlanDoc[] }

/** Saves the plan and keeps this save as a new, unchangeable version. Throws a plain message the screen can show. */
export async function savePlan(me: Profile, p: SavePlan): Promise<string> {
  const bad = checkScope(p.block, p.floorFrom, p.floorTo, p.others, p.id);
  if (bad) throw new Error(bad);
  const layout = cleanLayout(p.layout);
  if (checkLayout(layout).some((i) => i.level === 'error')) throw new Error('Add at least one flat with a room.');
  const text = encodeLayout(layout);
  if (text.length > MAX_LAYOUT_CHARS) throw new Error('This plan is too big to save. Remove some rooms.');
  const db = getFirebase().db;
  const ref = p.id ? doc(col(me.societyId), p.id) : doc(col(me.societyId));
  const next = p.id ? p.version + 1 : 1;
  const batch = writeBatch(db);
  batch.set(ref, { block: p.block.trim(), floorFrom: p.floorFrom, floorTo: p.floorTo, image: p.image, layout: text, version: next, updatedAt: serverTimestamp(), updatedBy: me.uid, updatedByName: me.name });
  batch.set(doc(db, 'societies', me.societyId, 'floorPlans', ref.id, 'versions', `v${next}`), { version: next, layout: text, savedAt: serverTimestamp(), savedBy: me.uid, savedByName: me.name });
  await commitOfflineSafe(batch, 'The floor plan could not be saved');
  return ref.id;
}

export async function deletePlan(me: Profile, id: string): Promise<void> {
  const db = getFirebase().db;
  const vs = await getDocs(collection(db, 'societies', me.societyId, 'floorPlans', id, 'versions'));
  const batch = writeBatch(db);
  vs.docs.slice(0, 400).forEach((d) => batch.delete(d.ref));
  batch.delete(doc(col(me.societyId), id));
  await batch.commit();
}
