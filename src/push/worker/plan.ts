// Floor-plan reader (Phase 40). It runs in the same free Cloudflare Worker as the phone-alert sender.
// The Gemini key lives ONLY here, as a Worker secret (`wrangler secret put GEMINI_API_KEY`). The app never sees it.
// Only a signed-in ADMIN of the society may call it: it checks the caller's own profile with the caller's own token.
// The answer is passed back as plain data. The app checks it again; nothing here is trusted by the app.

export interface PlanEnv { FIREBASE_PROJECT_ID: string; GEMINI_API_KEY?: string; GEMINI_MODEL?: string; FIRESTORE_BASE?: string; GEMINI_BASE?: string }
type Respond = (status: number, body: unknown) => Response;

export const MAX_IMAGE_CHARS = 1_800_000; // base64 characters (about 1.3 MB of picture)
const SAFE = /^[A-Za-z0-9_-]{1,128}$/;
const B64 = /^[A-Za-z0-9+/]+={0,2}$/;

export const PROMPT = `You read architectural floor plans. The picture is one floor of a residential building with one or more flats (apartments).
Return JSON only. All coordinates are fractions of the PICTURE: x from the left edge (0 to 1) and y from the top edge (0 to 1); w and h are width and height as fractions.
For each flat on the plan list its rooms as axis-aligned rectangles. Use the room names written on the plan when there are any. kind is one of: living, kitchen, bathroom, bedroom, other.
Rooms of one flat should touch along their shared walls. Do not invent rooms. Do not include stairs, lifts, corridors or balconies unless they are drawn as rooms of a flat.
For each flat give "entry": its front door as a short line {x1,y1,x2,y2} on a room edge (or null if you cannot see it), "doors": interior doors between its rooms, and "windows": windows on its outer walls, each as a short line {x1,y1,x2,y2} lying on a room edge.
If dimensions (metres or feet) are written on the plan, set widthMetres to the width of the WHOLE PICTURE content in metres. Otherwise use null. Never guess a number you cannot see.
"label" is the flat number or name written on the plan, or "" if there is none.`;

const GAP = { type: 'OBJECT', properties: { x1: { type: 'NUMBER' }, y1: { type: 'NUMBER' }, x2: { type: 'NUMBER' }, y2: { type: 'NUMBER' } }, required: ['x1', 'y1', 'x2', 'y2'] };
export const SCHEMA = {
  type: 'OBJECT',
  properties: {
    widthMetres: { type: 'NUMBER', nullable: true },
    flats: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          label: { type: 'STRING' },
          rooms: { type: 'ARRAY', items: { type: 'OBJECT', properties: { name: { type: 'STRING' }, kind: { type: 'STRING', enum: ['living', 'kitchen', 'bathroom', 'bedroom', 'other'] }, x: { type: 'NUMBER' }, y: { type: 'NUMBER' }, w: { type: 'NUMBER' }, h: { type: 'NUMBER' } }, required: ['name', 'kind', 'x', 'y', 'w', 'h'] } },
          entry: { ...GAP, nullable: true },
          doors: { type: 'ARRAY', items: GAP },
          windows: { type: 'ARRAY', items: GAP },
        },
        required: ['label', 'rooms', 'doors', 'windows'],
      },
    },
  },
  required: ['flats'],
};

type FsDoc = { fields?: Record<string, { stringValue?: string }> };

/** Is the caller an active admin of this society (or the super admin)? Read with the caller's own token, so Firestore's rules decide. */
async function callerIsAdmin(env: PlanEnv, fetcher: typeof fetch, token: string, uid: string, sid: string): Promise<boolean | null> {
  const base = `${env.FIRESTORE_BASE ?? 'https://firestore.googleapis.com/v1'}/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`;
  const r = await fetcher(`${base}/users/${uid}`, { headers: { Authorization: `Bearer ${token}` } });
  if (r.status === 401 || r.status === 403) return false;
  if (!r.ok) return null;
  const f = ((await r.json()) as FsDoc).fields ?? {};
  const role = f.role?.stringValue, status = f.status?.stringValue, soc = f.societyId?.stringValue;
  return status === 'active' && (role === 'superAdmin' || (role === 'societyAdmin' && soc === sid));
}

export async function handlePlan(req: Request, env: PlanEnv, fetcher: typeof fetch, token: string, uid: string, respond: Respond): Promise<Response> {
  if (!env.GEMINI_API_KEY) return respond(503, { error: 'not set up' });
  let b: { societyId?: unknown; image?: unknown; mime?: unknown };
  try { b = await req.json(); } catch { return respond(400, { error: 'bad request' }); }
  const sid = String(b.societyId ?? ''), image = typeof b.image === 'string' ? b.image : '', mime = b.mime === 'image/png' ? 'image/png' : b.mime === 'image/jpeg' ? 'image/jpeg' : '';
  if (!SAFE.test(sid) || !mime || image.length < 100 || image.length > MAX_IMAGE_CHARS || !B64.test(image)) return respond(400, { error: 'bad request' });
  const admin = await callerIsAdmin(env, fetcher, token, uid, sid);
  if (admin === null) return respond(502, { error: 'could not check' });
  if (!admin) return respond(403, { error: 'admins only' });

  const model = /^[a-z0-9.-]{3,40}$/.test(env.GEMINI_MODEL ?? '') ? env.GEMINI_MODEL! : 'gemini-2.5-flash';
  let r: Response;
  try {
    r = await fetcher(`${env.GEMINI_BASE ?? 'https://generativelanguage.googleapis.com/v1beta'}/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: PROMPT }, { inline_data: { mime_type: mime, data: image } }] }],
        generationConfig: { responseMimeType: 'application/json', responseSchema: SCHEMA, temperature: 0 },
      }),
    });
  } catch { return respond(502, { error: 'reader unreachable' }); }
  if (r.status === 429) return respond(429, { error: 'busy' });
  if (!r.ok) return respond(502, { error: 'reader failed' }); // the key or the reader's answer is never passed on
  try {
    const j = (await r.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    const plan = JSON.parse(j.candidates?.[0]?.content?.parts?.[0]?.text ?? '');
    if (!plan || typeof plan !== 'object' || !Array.isArray((plan as { flats?: unknown }).flats)) return respond(502, { error: 'unreadable answer' });
    return respond(200, { plan });
  } catch { return respond(502, { error: 'unreadable answer' }); }
}
