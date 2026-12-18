import { Timestamp, collection, deleteDoc, doc, limit, onSnapshot, orderBy, query, runTransaction, serverTimestamp, setDoc, updateDoc, type DocumentData } from 'firebase/firestore';
import type { Profile } from '../auth/types';
import { getFirebase } from '../firebase/config';
import { entryDecision, type Pass } from '../visitors/types';
import { toPass } from '../visitors/service';
import type { Gate, GateLogRow, GateState } from './types';

const col = (me: Profile, name: string) => collection(getFirebase().db, 'societies', me.societyId, name);
const gateRef = (me: Profile, id: string) => doc(getFirebase().db, 'societies', me.societyId, 'gates', id);
const ms = (v: unknown) => (v as Timestamp | null | undefined)?.toMillis?.() ?? null;

const toGate = (id: string, d: DocumentData): Gate => ({
  id, name: String(d.name ?? ''), location: String(d.location ?? ''), demo: d.demo !== false, boardId: String(d.boardId ?? ''),
  state: (['open', 'closed'].includes(d.state) ? d.state : 'unknown') as GateState, stateAt: ms(d.stateAt),
  command: d.command === 'open' || d.command === 'close' ? d.command : '', commandAt: ms(d.commandAt),
});

export function watchGates(me: Profile, cb: (l: Gate[]) => void, onError: (e: Error) => void) {
  return onSnapshot(col(me, 'gates'), (s) => cb(s.docs.map((d) => toGate(d.id, d.data({ serverTimestamps: 'estimate' }))).sort((a, b) => a.name.localeCompare(b.name))), onError);
}
export function watchGateLog(me: Profile, cb: (l: GateLogRow[]) => void, onError: (e: Error) => void) {
  return onSnapshot(query(col(me, 'gateLog'), orderBy('at', 'desc'), limit(30)), (s) => cb(s.docs.map((d) => {
    const x = d.data({ serverTimestamps: 'estimate' });
    return { id: d.id, gateId: String(x.gateId), gateName: String(x.gateName), action: x.action === 'close' ? 'close' : 'open', byName: String(x.byName), at: ms(x.at) ?? Date.now(), demo: x.demo !== false, visitorName: String(x.visitorName ?? '') } as GateLogRow;
  })), onError);
}

export async function createGate(me: Profile, name: string, location: string) {
  await setDoc(doc(col(me, 'gates')), { name: name.trim(), location: location.trim(), demo: true, boardId: '', state: 'unknown', stateAt: null, command: '', commandBy: '', commandAt: null, commandLog: '', createdBy: me.uid, createdAt: serverTimestamp() });
}
export const renameGate = (me: Profile, g: Gate, name: string, location: string) => updateDoc(gateRef(me, g.id), { name: name.trim(), location: location.trim() });
/** An empty board id puts the gate back to demo. Its state starts again as unknown. */
export const linkBoard = (me: Profile, g: Gate, boardId: string) => updateDoc(gateRef(me, g.id), { boardId: boardId.trim(), demo: boardId.trim() === '', state: 'unknown', stateAt: null, command: '', commandBy: '', commandAt: null, commandLog: '' });
export const deleteGate = (me: Profile, g: Gate) => deleteDoc(gateRef(me, g.id));

/**
 * Sends open or close and writes the log row in one all-or-nothing step. It needs a connection on purpose: a gate command
 * must never wait in a queue and run later. A transaction fails when the phone is offline, so nothing is queued.
 */
export async function sendCommand(me: Profile, g: Gate, action: 'open' | 'close', extra: { passId?: string; visitorName?: string } = {}) {
  const { db } = getFirebase();
  await runTransaction(db, async (tx) => {
    const fresh = await tx.get(gateRef(me, g.id));
    if (!fresh.exists()) throw new Error('This gate no longer exists.');
    const logRef = doc(col(me, 'gateLog'));
    const demo = fresh.data().demo !== false;
    tx.set(logRef, { gateId: g.id, gateName: g.name, action, by: me.uid, byName: me.name, at: serverTimestamp(), demo, ...(extra.passId ? { passId: extra.passId.slice(0, 60) } : {}), ...(extra.visitorName ? { visitorName: extra.visitorName.slice(0, 60) } : {}) });
    tx.update(gateRef(me, g.id), { command: action, commandBy: me.uid, commandAt: serverTimestamp(), commandLog: logRef.id, ...(demo ? { state: action === 'open' ? 'open' : 'closed', stateAt: serverTimestamp() } : {}) });
  });
}

/** A visitor with a valid pass: count the entry, log the visit and open the gate, all or nothing. Needs a connection. */
export async function allowVisitorAndOpen(me: Profile, pass: Pass, g: Gate) {
  const { db } = getFirebase();
  await runTransaction(db, async (tx) => {
    const passRef = doc(col(me, 'passes'), pass.id);
    const [p, gs] = await Promise.all([tx.get(passRef), tx.get(gateRef(me, g.id))]);
    if (!p.exists()) throw new Error('The pass no longer exists.');
    const current = toPass(p.id, p.data());
    const d = entryDecision(current, Date.now());
    if (!d.ok) throw new Error(`The pass is no longer valid: ${d.reason}.`);
    if (!gs.exists()) throw new Error('This gate no longer exists.');
    const demo = gs.data().demo !== false;
    const logRef = doc(col(me, 'gateLog'));
    tx.update(passRef, { entries: current.entries + 1, lastEntryAt: serverTimestamp() });
    tx.set(doc(col(me, 'visitLog')), { passId: pass.id, passOwner: pass.createdBy, visitorName: pass.visitorName, flat: pass.flat, guardUid: me.uid, guardName: me.name, at: serverTimestamp(), result: 'entry' });
    tx.set(logRef, { gateId: g.id, gateName: g.name, action: 'open', by: me.uid, byName: me.name, at: serverTimestamp(), demo, passId: pass.id.slice(0, 60), visitorName: pass.visitorName.slice(0, 60) });
    tx.update(gateRef(me, g.id), { command: 'open', commandBy: me.uid, commandAt: serverTimestamp(), commandLog: logRef.id, ...(demo ? { state: 'open', stateAt: serverTimestamp() } : {}) });
  });
}
