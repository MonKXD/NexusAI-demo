import { describe, expect, it } from 'vitest';
import { BATCH, handle, uidOf, type Env } from './index';
import { b64u, makeVapidKeys } from './webpush';

const tok = (sub: string) => `x.${btoa(JSON.stringify({ sub })).replace(/=/g, '')}.y`;
let env: Env;
async function setup() { const k = await makeVapidKeys(); env = { FIREBASE_PROJECT_ID: 'p', VAPID_PUBLIC: k.publicKey, VAPID_PRIVATE: k.privateKey }; }
async function sub() {
  const ua = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  return { p256dh: b64u(await crypto.subtle.exportKey('raw', ua.publicKey)), auth: b64u(crypto.getRandomValues(new Uint8Array(16))) };
}
const notice = (o: Record<string, string> = {}, ageMs = 1000) => ({ fields: { by: { stringValue: 'u1' }, audience: { stringValue: 'role:resident' }, type: { stringValue: 'complaintNew' }, title: { stringValue: 'T' }, body: { stringValue: 'B' }, createdAt: { timestampValue: new Date(Date.now() - ageMs).toISOString() }, ...Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { stringValue: v }])) } });
const req = (body: unknown, token: string | null = tok('u1')) => new Request('https://w.example/send', { method: 'POST', headers: token ? { Authorization: `Bearer ${token}` } : {}, body: JSON.stringify(body) });
const B = { societyId: 's1', notificationId: 'n1' };

async function run(n: unknown, nStatus: number, subs: unknown[], request = req(B)) {
  const calls: string[] = [];
  const pushed: string[] = [];
  const f = (async (url: string, init?: RequestInit) => {
    calls.push(url + ' ' + (init?.headers ? JSON.stringify(Object.keys(init.headers as object)) : ''));
    if (url.includes('/notifications/')) return new Response(JSON.stringify(n), { status: nStatus });
    if (url.includes(':runQuery')) { calls.push(String(init?.body)); return new Response(JSON.stringify(subs.map((document) => ({ document })))); }
    pushed.push(url); return new Response('', { status: url.includes('gone') ? 410 : 201 });
  }) as unknown as typeof fetch;
  const res = await handle(request, env, f);
  return { res, calls, pushed, body: await res.json() as Record<string, unknown> };
}
const doc = async (endpoint: string) => ({ fields: { endpoint: { stringValue: endpoint }, ...Object.fromEntries(Object.entries(await sub()).map(([k, v]) => [k, { stringValue: v }])) } });

describe('push sender', () => {
  it('reads the uid from the token and refuses odd ones', () => {
    expect(uidOf(tok('abc_DEF-1'))).toBe('abc_DEF-1');
    expect(uidOf(tok('a/b'))).toBeNull();
    expect(uidOf('nonsense')).toBeNull();
  });
  it('sends to the devices of the audience and counts delivered and gone', async () => {
    await setup();
    const r = await run(notice(), 200, [await doc('https://push.example/a'), await doc('https://push.example/gone')]);
    expect(r.res.status).toBe(200);
    expect(r.body).toMatchObject({ sent: 1, gone: 1, failed: 0, next: null });
    expect(r.pushed).toHaveLength(2);
    expect(r.calls.some((c) => c.includes('"stringValue":"resident"'))).toBe(true);
  });
  it('asks Firestore with the caller\'s token and never needs a stored secret for it', async () => {
    await setup();
    const r = await run(notice(), 200, []);
    expect(r.calls[0]).toContain('Authorization');
  });
  it('asks for the next piece when a full batch came back', async () => {
    await setup();
    const many = await Promise.all(Array.from({ length: BATCH }, (_, i) => doc(`https://push.example/${i}`)));
    const r = await run(notice(), 200, many);
    expect(r.body.next).toBe(BATCH);
    const r2 = await run(notice(), 200, [], req({ ...B, from: BATCH }));
    expect(r2.calls.join(' ')).toContain(`"offset":${BATCH}`);
  });
  it('refuses: no token, forged ownership, an old notification, a bad audience, and a read Firestore refused', async () => {
    await setup();
    expect((await run(notice(), 200, [], req(B, null))).res.status).toBe(401);
    expect((await run(notice({ by: 'someoneElse' }), 200, [])).res.status).toBe(403);
    expect((await run(notice({}, 10 * 60_000), 200, [])).res.status).toBe(410);
    expect((await run(notice({ audience: 'everyone' }), 200, [])).res.status).toBe(400);
    expect((await run({}, 403, [])).res.status).toBe(403);
    expect((await run({}, 404, [])).res.status).toBe(404);
    expect((await run(notice(), 200, [], req({ societyId: '../x', notificationId: 'n' }))).res.status).toBe(400);
  });
  it('skips devices whose address is not https', async () => {
    await setup();
    const r = await run(notice(), 200, [await doc('http://insecure.example/a')]);
    expect(r.body).toMatchObject({ sent: 0, failed: 1 });
    expect(r.pushed).toHaveLength(0);
  });
  it('answers the browser pre-check', async () => {
    await setup();
    const r = await handle(new Request('https://w.example/send', { method: 'OPTIONS', headers: { Origin: 'https://app.example' } }), env);
    expect(r.status).toBe(204);
  });
});
