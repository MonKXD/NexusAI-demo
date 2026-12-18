import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where, writeBatch, serverTimestamp } from 'firebase/firestore';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

let env: RulesTestEnvironment;
const P = (o: Record<string, unknown>) => ({ name: 'X', email: 'x@example.com', phone: '9', societyId: 's1', flat: 'A-1', status: 'active', role: 'resident', ...o });
const USERS: Record<string, Record<string, unknown>> = {
  res: P({}), admin: P({ role: 'societyAdmin', name: 'Asha' }), adminS2: P({ role: 'societyAdmin', societyId: 's2' }), fac: P({ role: 'facility' }),
  guard: P({ role: 'guard', name: 'Gita' }), guardS2: P({ role: 'guard', societyId: 's2' }), acct: P({ role: 'accountant' }), visitor: P({ role: 'visitor' }),
  board: P({ role: 'device' }), board2: P({ role: 'device' }),
};
const ctx = (u: string) => env.authenticatedContext(u, { email: `${u}@example.com` }).firestore();
const at = (u: string, path: string) => doc(ctx(u), path);
const gate = (o: Record<string, unknown> = {}) => ({ name: 'Main gate', location: '', demo: true, boardId: '', state: 'unknown', stateAt: null, command: '', commandBy: '', commandAt: null, commandLog: '', createdBy: 'admin', createdAt: new Date(), ...o });
const logRow = (u: string, o: Record<string, unknown> = {}) => ({ gateId: 'g1', gateName: 'Main gate', action: 'open', by: u, byName: USERS[u].name, at: serverTimestamp(), demo: true, ...o });

beforeAll(async () => { env = await initializeTestEnvironment({ projectId: 'demo-nexus-rules', firestore: { rules: readFileSync('firestore.rules', 'utf8') } }); });
afterAll(async () => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore();
    await setDoc(doc(db, 'societies/s1'), { name: 'S1' });
    await setDoc(doc(db, 'societies/s2'), { name: 'S2' });
    for (const [u, d] of Object.entries(USERS)) await setDoc(doc(db, 'users', u), d);
    await setDoc(doc(db, 'societies/s1/gates/g1'), gate());
    await setDoc(doc(db, 'societies/s1/gates/g2'), gate({ name: 'Back gate', demo: false, boardId: 'board' }));
  });
});

/** The command and its log row, in one write, as the app does it. */
const send = (u: string, gid: string, action: 'open' | 'close', o: { logId?: string; log?: Record<string, unknown>; gate?: Record<string, unknown> } = {}) => {
  const db = ctx(u); const b = writeBatch(db);
  const logId = o.logId ?? 'l1';
  const demo = gid === 'g1';
  b.set(doc(db, `societies/s1/gateLog/${logId}`), logRow(u, { gateId: gid, action, demo, ...(o.log ?? {}) }));
  b.update(doc(db, `societies/s1/gates/${gid}`), { command: action, commandBy: u, commandAt: serverTimestamp(), commandLog: logId, ...(demo ? { state: action === 'open' ? 'open' : 'closed', stateAt: serverTimestamp() } : {}), ...(o.gate ?? {}) });
  return b.commit();
};

describe('gates: who sees and manages them', () => {
  it('admin, facility and guard of the society see gates; others do not', async () => {
    for (const u of ['admin', 'fac', 'guard']) { await assertSucceeds(getDoc(at(u, 'societies/s1/gates/g1'))); await assertSucceeds(getDocs(collection(ctx(u), 'societies/s1/gates'))); }
    for (const u of ['res', 'acct', 'visitor', 'guardS2', 'adminS2']) await assertFails(getDoc(at(u, 'societies/s1/gates/g1')));
  });
  it('only the admin creates, renames and deletes gates, and a new gate is a demo gate', async () => {
    await assertSucceeds(setDoc(at('admin', 'societies/s1/gates/g3'), gate({ createdAt: serverTimestamp() })));
    await assertFails(setDoc(at('admin', 'societies/s1/gates/g4'), gate({ createdAt: serverTimestamp(), demo: false, boardId: 'board' })));
    await assertFails(setDoc(at('admin', 'societies/s1/gates/g4'), gate({ createdAt: serverTimestamp(), state: 'open' })));
    await assertFails(setDoc(at('admin', 'societies/s1/gates/g4'), gate({ createdAt: serverTimestamp(), name: '' })));
    await assertSucceeds(updateDoc(at('admin', 'societies/s1/gates/g1'), { name: 'North gate' }));
    for (const u of ['guard', 'fac', 'res', 'adminS2']) {
      await assertFails(setDoc(at(u, 'societies/s1/gates/g5'), gate({ createdAt: serverTimestamp(), createdBy: u })));
      await assertFails(updateDoc(at(u, 'societies/s1/gates/g1'), { name: 'Hacked' }));
      await assertFails(deleteDoc(at(u, 'societies/s1/gates/g1')));
    }
    await assertSucceeds(deleteDoc(at('admin', 'societies/s1/gates/g1')));
  });
  it('the admin links a board (no longer demo) and can go back to demo; state starts again', async () => {
    await assertSucceeds(updateDoc(at('admin', 'societies/s1/gates/g1'), { boardId: 'board', demo: false }));
    await assertFails(updateDoc(at('admin', 'societies/s1/gates/g1'), { boardId: 'board', demo: true }));
    await assertFails(updateDoc(at('admin', 'societies/s1/gates/g1'), { boardId: '', demo: false }));
    await assertFails(updateDoc(at('admin', 'societies/s1/gates/g1'), { boardId: 'board', demo: false, state: 'open' }));
    await assertSucceeds(updateDoc(at('admin', 'societies/s1/gates/g2'), { boardId: '', demo: true }));
  });
});

describe('gates: commands', () => {
  it('a guard or the admin opens a demo gate and the state follows at once, with a log row', async () => {
    await assertSucceeds(send('guard', 'g1', 'open'));
    await assertSucceeds(send('admin', 'g1', 'close', { logId: 'l2' }));
    for (const u of ['res', 'fac', 'acct', 'visitor', 'guardS2']) await assertFails(send(u, 'g1', 'open', { logId: `x-${u}` }));
  });
  it('a command without its log row, with someone else\'s log row or a different action is refused', async () => {
    const db = ctx('guard');
    await assertFails(updateDoc(doc(db, 'societies/s1/gates/g1'), { command: 'open', commandBy: 'guard', commandAt: serverTimestamp(), commandLog: 'nope', state: 'open', stateAt: serverTimestamp() }));
    await assertFails(send('guard', 'g1', 'open', { log: { by: 'admin' } }));
    await assertFails(send('guard', 'g1', 'open', { log: { action: 'close' } }));
    await assertFails(send('guard', 'g1', 'open', { log: { gateId: 'g2' } }));
    await assertFails(send('guard', 'g1', 'open', { gate: { commandBy: 'admin' } }));
    await assertFails(send('guard', 'g1', 'open', { gate: { command: 'explode' } }));
    await assertFails(send('guard', 'g1', 'open', { gate: { state: 'closed' } })); // a demo gate must show what was commanded
  });
  it('a demo gate cannot pose as real in the log, and the log is append only', async () => {
    await assertFails(send('guard', 'g1', 'open', { log: { demo: false } }));
    await assertSucceeds(send('guard', 'g1', 'open'));
    await assertFails(updateDoc(at('guard', 'societies/s1/gateLog/l1'), { action: 'close' }));
    await assertFails(deleteDoc(at('admin', 'societies/s1/gateLog/l1')));
  });
  it('a visitor can be named on the log row, with sensible sizes', async () => {
    await assertSucceeds(send('guard', 'g1', 'open', { log: { passId: 'abc1234567', visitorName: 'Ravi' } }));
    await assertFails(send('guard', 'g1', 'open', { logId: 'l9', log: { visitorName: 'x'.repeat(61) } }));
    await assertFails(send('guard', 'g1', 'open', { logId: 'l8', log: { extra: 1 } }));
  });
  it('a real gate takes a command but the app cannot claim its state; a second command waits for the first', async () => {
    await assertSucceeds(send('guard', 'g2', 'open'));
    await assertFails(send('guard', 'g2', 'close', { logId: 'l2' })); // still waiting for the board
    await assertFails(send('admin', 'g2', 'close', { logId: 'l3', gate: { state: 'closed', stateAt: serverTimestamp() } }));
  });
  it('log rows can be read by watchers only', async () => {
    await assertSucceeds(send('guard', 'g1', 'open'));
    for (const u of ['admin', 'fac', 'guard']) await assertSucceeds(getDoc(at(u, 'societies/s1/gateLog/l1')));
    for (const u of ['res', 'acct', 'guardS2']) await assertFails(getDoc(at(u, 'societies/s1/gateLog/l1')));
  });
});

describe('gates: the board', () => {
  it('the linked board finds its gate, reports the state and clears the command; nobody else can', async () => {
    await assertSucceeds(send('guard', 'g2', 'open'));
    await assertSucceeds(getDocs(query(collection(ctx('board'), 'societies/s1/gates'), where('boardId', '==', 'board'))));
    await assertFails(getDocs(collection(ctx('board'), 'societies/s1/gates')));
    await assertFails(getDoc(at('board2', 'societies/s1/gates/g2')));
    await assertFails(updateDoc(at('board2', 'societies/s1/gates/g2'), { state: 'open', stateAt: serverTimestamp(), command: '' }));
    await assertFails(updateDoc(at('board', 'societies/s1/gates/g2'), { state: 'ajar', stateAt: serverTimestamp(), command: '' }));
    await assertFails(updateDoc(at('board', 'societies/s1/gates/g2'), { state: 'open', stateAt: new Date(0), command: '' }));
    await assertFails(updateDoc(at('board', 'societies/s1/gates/g2'), { state: 'open', stateAt: serverTimestamp(), command: 'open' }));
    await assertFails(updateDoc(at('board', 'societies/s1/gates/g2'), { state: 'open', stateAt: serverTimestamp(), command: '', name: 'X' }));
    await assertSucceeds(updateDoc(at('board', 'societies/s1/gates/g2'), { state: 'open', stateAt: serverTimestamp(), command: '' }));
    await assertSucceeds(send('guard', 'g2', 'close', { logId: 'l2' })); // the first command is done: the next one goes
  });
  it('a board cannot touch a demo gate or send commands', async () => {
    await assertFails(updateDoc(at('board', 'societies/s1/gates/g1'), { state: 'open', stateAt: serverTimestamp(), command: '' }));
    await assertFails(send('board', 'g2', 'open'));
  });
});
