// The Nexus AI push sender, a tiny Cloudflare Worker (free plan). It holds ONE secret: the VAPID private key.
// It never trusts the app: it reads the notification the caller just wrote, using the CALLER'S OWN sign-in token,
// so Firestore's own rules decide what the caller may see. It never writes anything.
import { handlePlan } from './plan';
import { sendWebPush, type Sender, type VapidConfig } from './webpush';

export interface Env {
  FIREBASE_PROJECT_ID: string;
  VAPID_PUBLIC: string;
  VAPID_PRIVATE: string; // secret: `wrangler secret put VAPID_PRIVATE`
  VAPID_SUBJECT?: string;
  ALLOWED_ORIGINS?: string; // comma separated; empty means any (a sign-in token is still required)
  FIRESTORE_BASE?: string; // tests only
  GEMINI_API_KEY?: string; // secret, optional: `wrangler secret put GEMINI_API_KEY` turns on floor-plan reading (docs/PLANS.md)
  GEMINI_MODEL?: string;
  GEMINI_BASE?: string; // tests only
}

/** The free Cloudflare plan allows 50 outgoing calls per request. Each device is one call, so work comes in pieces. */
export const BATCH = 40;
const MAX_AGE_MS = 5 * 60_000;
const CORS = (origin: string | null, env: Env): Record<string, string> => {
  const allowed = (env.ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  const ok = allowed.length === 0 || (origin !== null && allowed.includes(origin));
  return { 'Access-Control-Allow-Origin': ok ? (origin ?? '*') : 'null', 'Access-Control-Allow-Headers': 'authorization, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS', Vary: 'Origin' };
};
const json = (status: number, body: unknown, h: Record<string, string>) => new Response(JSON.stringify(body), { status, headers: { ...h, 'Content-Type': 'application/json' } });

type FsValue = { stringValue?: string; timestampValue?: string; integerValue?: string };
type FsDoc = { name?: string; fields?: Record<string, FsValue> };
const str = (d: FsDoc, k: string) => d.fields?.[k]?.stringValue ?? '';

const SAFE = /^[A-Za-z0-9_-]{1,128}$/;
/** The caller's uid, read from the token. It is NOT trusted by itself: Firestore rejects a forged token on the first read. */
export function uidOf(token: string): string | null {
  try {
    const p = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return typeof p.sub === 'string' && SAFE.test(p.sub) ? p.sub : (typeof p.user_id === 'string' && SAFE.test(p.user_id) ? p.user_id : null);
  } catch { return null; }
}

export async function handle(req: Request, env: Env, fetcher: typeof fetch = fetch, send?: Sender): Promise<Response> {
  const h = CORS(req.headers.get('Origin'), env);
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
  const path = new URL(req.url).pathname;
  if (req.method !== 'POST' || (path !== '/send' && path !== '/plan')) return json(404, { error: 'not found' }, h);
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const uid = token ? uidOf(token) : null;
  if (!uid) return json(401, { error: 'sign in first' }, h);
  if (path === '/plan') return handlePlan(req, env, fetcher, token, uid, (status, body) => json(status, body, h));
  let b: { societyId?: unknown; notificationId?: unknown; from?: unknown };
  try { b = await req.json(); } catch { return json(400, { error: 'bad request' }, h); }
  const sid = String(b.societyId ?? ''), nid = String(b.notificationId ?? '');
  const from = Number.isInteger(b.from) && (b.from as number) >= 0 && (b.from as number) < 100_000 ? (b.from as number) : 0;
  if (!SAFE.test(sid) || !SAFE.test(nid)) return json(400, { error: 'bad request' }, h);

  const base = `${env.FIRESTORE_BASE ?? 'https://firestore.googleapis.com/v1'}/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`;
  const auth = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

  // 1. The notification, read with the caller's own rights. Rules let a person read one they wrote.
  const nr = await fetcher(`${base}/societies/${sid}/notifications/${nid}`, { headers: auth });
  if (nr.status === 401 || nr.status === 403) return json(403, { error: 'not allowed' }, h);
  if (!nr.ok) return json(404, { error: 'no such notification' }, h);
  const n = (await nr.json()) as FsDoc;
  const at = Date.parse(n.fields?.createdAt?.timestampValue ?? '');
  if (str(n, 'by') !== uid) return json(403, { error: 'not yours' }, h);
  if (!Number.isFinite(at) || Date.now() - at > MAX_AGE_MS || at - Date.now() > 60_000) return json(410, { error: 'too old' }, h);
  const audience = str(n, 'audience');
  const m = /^(uid|role):([A-Za-z0-9_-]{1,64})$/.exec(audience);
  if (!m) return json(400, { error: 'bad audience' }, h);

  // 2. Who gets it: the devices that turned alerts on, matched by person or by role (rules: only members of this society can read them).
  const q = {
    structuredQuery: {
      from: [{ collectionId: 'pushSubs' }],
      where: { fieldFilter: { field: { fieldPath: m[1] === 'uid' ? 'uid' : 'role' }, op: 'EQUAL', value: { stringValue: m[2] } } },
      orderBy: [{ field: { fieldPath: '__name__' }, direction: 'ASCENDING' }],
      offset: from,
      limit: BATCH,
    },
  };
  const sr = await fetcher(`${base}/societies/${sid}:runQuery`, { method: 'POST', headers: auth, body: JSON.stringify(q) });
  if (!sr.ok) return json(sr.status === 401 || sr.status === 403 ? 403 : 502, { error: 'could not list devices' }, h);
  const subs = ((await sr.json()) as { document?: FsDoc }[]).flatMap((r) => (r.document ? [r.document] : []));

  const payload = JSON.stringify({ title: str(n, 'title').slice(0, 120), body: str(n, 'body').slice(0, 300), tag: str(n, 'type'), url: '/alerts' });
  const vapid: VapidConfig = { publicKey: env.VAPID_PUBLIC, privateKey: env.VAPID_PRIVATE, subject: env.VAPID_SUBJECT || 'mailto:admin@example.com' };
  const post: Sender = send ?? ((url, init) => fetcher(url, init as RequestInit).then((r) => ({ status: r.status })));
  let sent = 0, gone = 0, failed = 0;
  for (const d of subs) {
    const endpoint = str(d, 'endpoint');
    if (!/^https:\/\//.test(endpoint)) { failed++; continue; }
    try {
      const s = await sendWebPush({ endpoint, p256dh: str(d, 'p256dh'), auth: str(d, 'auth') }, payload, vapid, post);
      if (s >= 200 && s < 300) sent++; else if (s === 404 || s === 410) gone++; else failed++;
    } catch { failed++; }
  }
  return json(200, { sent, gone, failed, next: subs.length === BATCH ? from + BATCH : null }, h);
}

export default { fetch: (req: Request, env: Env) => handle(req, env) };
