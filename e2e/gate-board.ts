import { PASSWORD, emailOf } from './seed';

// A pretend gate board. It signs in with the device account, finds its gates, and does what a real board will do:
// when a gate has a command, report the new state and clear the command. The emulator enforces the real security rules on it.
const AUTH = 'http://127.0.0.1:9099';
const FS = 'http://127.0.0.1:8081/v1/projects/demo-nexus/databases/(default)/documents';

export async function boardLogin(): Promise<{ uid: string; token: string }> {
  const res = await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: emailOf('device'), password: PASSWORD, returnSecureToken: true }),
  });
  const j = await res.json();
  return { uid: j.localId as string, token: j.idToken as string };
}

/** One pass of the board's loop for the gate with this name. Returns what it did, or null when there was nothing to do. */
export async function boardTick(b: { uid: string; token: string }, gateName: string): Promise<{ state: string } | null> {
  const q = await fetch(`${FS}/societies/s1:runQuery`, {
    method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${b.token}` },
    body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'gates' }], where: { fieldFilter: { field: { fieldPath: 'boardId' }, op: 'EQUAL', value: { stringValue: b.uid } } } } }),
  });
  if (!q.ok) throw new Error(`board query failed: ${q.status} ${await q.text()}`);
  const rows = (await q.json()) as { document?: { name: string; fields: Record<string, { stringValue?: string }> } }[];
  const g = rows.map((r) => r.document).find((d) => d && d.fields.name?.stringValue === gateName && (d.fields.command?.stringValue ?? '') !== '');
  if (!g) return null;
  const state = g.fields.command.stringValue === 'open' ? 'open' : 'closed';
  const c = await fetch(`${FS}:commit`, {
    method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${b.token}` },
    body: JSON.stringify({ writes: [{ update: { name: g.name, fields: { state: { stringValue: state }, command: { stringValue: '' } } }, updateMask: { fieldPaths: ['state', 'command'] }, updateTransforms: [{ fieldPath: 'stateAt', setToServerValue: 'REQUEST_TIME' }] }] }),
  });
  if (!c.ok) throw new Error(`board report failed: ${c.status} ${await c.text()}`);
  return { state };
}
