import { collection, deleteField, doc, onSnapshot, orderBy, query, serverTimestamp, Timestamp, where, writeBatch, limit, type DocumentData } from 'firebase/firestore';
import type { Profile } from '../auth/types';
import { addAudit } from '../audit/service';
import { commitOfflineSafe } from '../data/service';
import { getFirebase } from '../firebase/config';
import { FIRE_ROLES, FIRE_TEXT, fireDocId } from '../push/fire';
import { sendPushAll } from '../push/send';
import { CLOUD_STALE_MS } from '../sensors/types';
import { alertDocId, limitsToDoc, parseLimits, type HistoryPoint, type Limits, type SensorAlert } from './types';

const col = (me: Profile, name: string) => collection(getFirebase().db, 'societies', me.societyId, name);
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** Records the board stored in the last `hours` hours (one about every 15 minutes), oldest first. */
export function watchHistory(me: Profile, hours: number, cb: (l: HistoryPoint[]) => void, onError: (e: Error) => void) {
  const since = Timestamp.fromMillis(Date.now() - hours * 3_600_000);
  const q = query(col(me, 'sensorHistory'), where('receivedAt', '>=', since), orderBy('receivedAt'), limit(1000));
  return onSnapshot(q, (s) => cb(s.docs.map((d) => {
    const x = d.data({ serverTimestamps: 'estimate' });
    return { t: (x.receivedAt as Timestamp).toMillis(), power: num(x.power), energy: num(x.energy), totalWater: num(x.totalWater), tankLevel: num(x.tankLevel), flowRate: num(x.flowRate), demo: x.demo === true };
  })), onError);
}

export function watchLimits(me: Profile, cb: (l: Limits) => void, onError: (e: Error) => void) {
  return onSnapshot(doc(getFirebase().db, 'societies', me.societyId, 'settings', 'limits'), (s) => cb(parseLimits(s.exists() ? s.data() : undefined)), onError);
}
/** The setting groups that are saved together. Saving one group never touches the others. */
export const POWER_KEYS = ['powerLimitW'] as const;
export const WATER_KEYS = ['tankLowPct', 'tankFullPct', 'dropPoints', 'nightFlowLpm', 'quietStart', 'quietEnd'] as const;
type DocKey = (typeof POWER_KEYS)[number] | (typeof WATER_KEYS)[number];

/** Saves only the named settings (a value left at its default is removed from the document). Another admin's change to other settings, made at the same moment, is kept. */
export async function saveLimits(me: Profile, limits: Limits, keys: readonly DocKey[]) {
  const stored = limitsToDoc(limits);
  const patch: Record<string, number | ReturnType<typeof deleteField>> = {};
  for (const k of keys) patch[k] = stored[k] ?? deleteField();
  const batch = writeBatch(getFirebase().db);
  batch.set(doc(getFirebase().db, 'societies', me.societyId, 'settings', 'limits'), patch, { merge: true });
  const power = keys.includes('powerLimitW');
  addAudit(batch, me, power ? 'limits-power' : 'limits-water', power ? (limits.powerLimitW === null ? 'Power limit removed' : `Power limit set to ${limits.powerLimitW} W`) : 'Tank, drop, night-flow or quiet-hours levels saved');
  await commitOfflineSafe(batch, 'The settings could not be saved');
}

/** Tells the admin and the facility manager. A refusal means another open app already did it this hour, so it is ignored. */
export async function raiseAlert(me: Profile, a: SensorAlert, now = Date.now()) {
  const { db } = getFirebase();
  const batch = writeBatch(db);
  for (const [audience, who] of [['role:societyAdmin', 'admin'], ['role:facility', 'facility']] as const) {
    batch.set(doc(db, 'societies', me.societyId, 'notifications', alertDocId(a.type, who, now)), { audience, type: a.type, title: a.title, body: a.body, complaintId: '', by: me.uid, readBy: [], createdAt: serverTimestamp() });
  }
  try { await batch.commit(); } catch { return; /* already raised this hour, or not allowed: nothing to do */ }
  sendPushAll(me.societyId, [alertDocId(a.type, 'admin', now), alertDocId(a.type, 'facility', now)]); // phone alert, only if push is set up
}

/**
 * Fire alert for every role in the society. The caller must only use a CURRENT, NON-DEMO reading that says fire.
 * Each role's notice has an id with a 10-minute slot, so open apps do not repeat it inside the same slot.
 */
export async function raiseFire(me: Profile, now = Date.now()) {
  const { db } = getFirebase();
  const ids: string[] = [];
  for (const role of FIRE_ROLES) {
    const id = fireDocId(role, now);
    const batch = writeBatch(db);
    batch.set(doc(db, 'societies', me.societyId, 'notifications', id), { audience: `role:${role}`, type: 'fireAlert', ...FIRE_TEXT, complaintId: '', by: me.uid, readBy: [], createdAt: serverTimestamp() });
    try { await batch.commit(); ids.push(id); } catch { /* another open app already raised it in this slot */ }
  }
  sendPushAll(me.societyId, ids);
}

export interface Board { id: string; label: string; location: string; retired: boolean; lastSeen: number | null; live: boolean; demo: boolean; sends: string[]; named: boolean }
const SENSOR_LABEL: Record<string, string> = { power: 'power', voltage: 'voltage', current: 'current', energy: 'energy', flowRate: 'flow', totalWater: 'water total', pressure: 'pressure', tankLevel: 'tank level', turbidityVoltage: 'clarity', fireDetected: 'fire' };

/** Every board that has reported, joined with its name. A board shows "live" only while its last upload is recent. */
export function watchBoards(me: Profile, cb: (l: Board[]) => void, onError: (e: Error) => void) {
  let latest: { id: string; d: DocumentData; at: number | null }[] = [];
  let names = new Map<string, DocumentData>();
  const emit = () => {
    const now = Date.now();
    const ids = new Set([...latest.map((x) => x.id), ...names.keys()]);
    cb([...ids].map((id) => {
      const l = latest.find((x) => x.id === id);
      const n = names.get(id);
      return {
        id, label: n ? String(n.label) : '', location: n ? String(n.location ?? '') : '', retired: n?.retired === true, named: !!n,
        lastSeen: l?.at ?? null, live: !!l && l.at !== null && now - l.at <= CLOUD_STALE_MS, demo: l?.d.demo === true,
        sends: l ? Object.keys(SENSOR_LABEL).filter((k) => l.d[k] !== null && l.d[k] !== undefined).map((k) => SENSOR_LABEL[k]) : [],
      };
    }).sort((a, b) => a.id.localeCompare(b.id)));
  };
  const a = onSnapshot(query(col(me, 'sensorLatest')), (s) => { latest = s.docs.map((d) => ({ id: d.id, d: d.data({ serverTimestamps: 'estimate' }), at: (d.data({ serverTimestamps: 'estimate' }).receivedAt as Timestamp | null)?.toMillis?.() ?? null })); emit(); }, onError);
  const b = onSnapshot(query(col(me, 'devices')), (s) => { names = new Map(s.docs.map((d) => [d.id, d.data()])); emit(); }, onError);
  const t = setInterval(emit, 5000); // so "live" turns to "offline" on time
  return () => { a(); b(); clearInterval(t); };
}

export async function saveBoard(me: Profile, id: string, label: string, location: string, retired: boolean) {
  const batch = writeBatch(getFirebase().db);
  batch.set(doc(getFirebase().db, 'societies', me.societyId, 'devices', id), { label: label.trim(), location: location.trim(), retired, updatedBy: me.uid, updatedAt: serverTimestamp() });
  await commitOfflineSafe(batch, 'The board details could not be saved');
}

