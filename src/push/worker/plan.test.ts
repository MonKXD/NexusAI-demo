import { describe, expect, it } from 'vitest';
import { handle, type Env } from './index';
import { MAX_IMAGE_CHARS, SCHEMA } from './plan';

const tok = (sub: string) => `x.${btoa(JSON.stringify({ sub })).replace(/=/g, '')}.y`;
const env: Env = { FIREBASE_PROJECT_ID: 'p', VAPID_PUBLIC: 'k', VAPID_PRIVATE: 'v', GEMINI_API_KEY: 'SECRET-KEY-123' };
const IMG = 'A'.repeat(400);
const req = (body: unknown, token: string | null = tok('u1')) => new Request('https://w.example/plan', { method: 'POST', headers: token ? { Authorization: `Bearer ${token}` } : {}, body: JSON.stringify(body) });
const B = { societyId: 's1', image: IMG, mime: 'image/jpeg' };
const profile = (o: Record<string, string> = {}) => ({ fields: Object.fromEntries(Object.entries({ role: 'societyAdmin', status: 'active', societyId: 's1', ...o }).map(([k, v]) => [k, { stringValue: v }])) });
const answer = { flats: [{ label: '1', rooms: [{ name: 'Hall', kind: 'living', x: 0, y: 0, w: 0.5, h: 0.5 }], doors: [], windows: [] }] };

async function run(request: Request, prof: unknown, profStatus: number, gemini: { status: number; body: unknown } = { status: 200, body: { candidates: [{ content: { parts: [{ text: JSON.stringify(answer) }] } }] } }, e: Env = env) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const f = (async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    if (url.includes('/users/')) return new Response(JSON.stringify(prof), { status: profStatus });
    return new Response(JSON.stringify(gemini.body), { status: gemini.status });
  }) as unknown as typeof fetch;
  const res = await handle(request, e, f);
  return { res, calls, body: (await res.json()) as Record<string, unknown> };
}

describe('floor-plan reader (worker)', () => {
  it('lets an admin of the society read a plan, sending the picture and a JSON-only request to Gemini with the key in a header', async () => {
    const r = await run(req(B), profile(), 200);
    expect(r.res.status).toBe(200);
    expect(r.body).toEqual({ plan: answer });
    const g = r.calls.find((c) => c.url.includes('generateContent'))!;
    expect(g.url).not.toContain('SECRET-KEY-123');
    expect((g.init!.headers as Record<string, string>)['x-goog-api-key']).toBe('SECRET-KEY-123');
    const sent = JSON.parse(String(g.init!.body));
    expect(sent.generationConfig).toMatchObject({ responseMimeType: 'application/json', temperature: 0, responseSchema: SCHEMA });
    expect(sent.contents[0].parts[1].inline_data).toEqual({ mime_type: 'image/jpeg', data: IMG });
  });
  it('checks the caller with the caller\'s own token and never returns the key', async () => {
    const r = await run(req(B), profile(), 200);
    expect((r.calls[0].init!.headers as Record<string, string>).Authorization).toContain('Bearer x.');
    expect(JSON.stringify(r.body)).not.toContain('SECRET');
  });
  it('refuses everyone who is not an active admin of that society', async () => {
    for (const p of [profile({ role: 'resident' }), profile({ societyId: 's2' }), profile({ status: 'pending' }), profile({ role: 'facility' })]) expect((await run(req(B), p, 200)).res.status).toBe(403);
    expect((await run(req(B), {}, 403)).res.status).toBe(403);
    expect((await run(req(B), {}, 500)).res.status).toBe(502);
    expect((await run(req(B, null), profile(), 200)).res.status).toBe(401);
    expect((await run(req(B), profile({ role: 'superAdmin', societyId: 'other' }), 200)).res.status).toBe(200);
  });
  it('says "not set up" without a key, and does not call Gemini', async () => {
    const r = await run(req(B), profile(), 200, undefined, { ...env, GEMINI_API_KEY: undefined });
    expect(r.res.status).toBe(503);
    expect(r.calls).toHaveLength(0);
  });
  it('refuses bad requests before calling anyone', async () => {
    for (const b of [{ ...B, societyId: '../x' }, { ...B, mime: 'application/pdf' }, { ...B, image: 'short' }, { ...B, image: 'not base64!' + 'A'.repeat(200) }, { ...B, image: 'A'.repeat(MAX_IMAGE_CHARS + 1) }]) {
      const r = await run(req(b), profile(), 200);
      expect(r.res.status).toBe(400);
      expect(r.calls).toHaveLength(0);
    }
  });
  it('turns the reader\'s problems into plain codes and never passes its text on', async () => {
    expect((await run(req(B), profile(), 200, { status: 429, body: { error: 'quota' } })).res.status).toBe(429);
    const bad = await run(req(B), profile(), 200, { status: 403, body: { error: { message: 'API key SECRET-KEY-123 invalid' } } });
    expect(bad.res.status).toBe(502);
    expect(JSON.stringify(bad.body)).not.toContain('SECRET');
    expect((await run(req(B), profile(), 200, { status: 200, body: { candidates: [{ content: { parts: [{ text: 'not json' }] } }] } })).res.status).toBe(502);
    expect((await run(req(B), profile(), 200, { status: 200, body: { candidates: [{ content: { parts: [{ text: '{"x":1}' }] } }] } })).res.status).toBe(502);
  });
});
