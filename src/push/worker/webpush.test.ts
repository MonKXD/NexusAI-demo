import { describe, expect, it } from 'vitest';
import { b64u, encryptPayload, makeVapidKeys, sendWebPush, unb64u, vapidHeader } from './webpush';

const enc = new TextEncoder();
async function hkdf(salt: BufferSource, ikm: BufferSource, info: BufferSource, n: number) {
  const k = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, k, n * 8));
}
/** What a browser does with the message: the other half of the round trip. */
async function decrypt(body: Uint8Array<ArrayBuffer>, ua: CryptoKeyPair, auth: Uint8Array<ArrayBuffer>) {
  const salt = body.slice(0, 16);
  expect(new DataView(body.buffer, body.byteOffset).getUint32(16)).toBe(4096);
  expect(body[20]).toBe(65);
  const asPub = body.slice(21, 86);
  const uaPub = new Uint8Array(await crypto.subtle.exportKey('raw', ua.publicKey));
  const asKey = await crypto.subtle.importKey('raw', asPub, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: asKey }, ua.privateKey, 256));
  const cat = (...a: Uint8Array[]) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let p = 0; for (const x of a) { o.set(x, p); p += x.length; } return o; };
  const ikm = await hkdf(auth, shared, cat(enc.encode('WebPush: info\0'), uaPub, asPub), 32);
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const aes = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt']);
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, aes, body.slice(86)));
  expect(plain[plain.length - 1]).toBe(2);
  return new TextDecoder().decode(plain.slice(0, -1));
}
async function browser() {
  const ua = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const auth = crypto.getRandomValues(new Uint8Array(16));
  return { ua, auth, keys: { p256dh: b64u(await crypto.subtle.exportKey('raw', ua.publicKey)), auth: b64u(auth) } };
}

// Also checked once by hand against the independent `http_ece` library: it decrypted this code's output.
describe('web push encryption', () => {
  it('a browser can read what the sender encrypted (round trip), including non-English text', async () => {
    const b = await browser();
    const msg = JSON.stringify({ title: 'Complaint', body: 'पानी की टंकी, flat A-1' });
    const body = await encryptPayload(msg, b.keys);
    expect(await decrypt(body, b.ua, b.auth)).toBe(msg);
  });
  it('uses a fresh key and salt every time', async () => {
    const b = await browser();
    const a1 = await encryptPayload('x', b.keys); const a2 = await encryptPayload('x', b.keys);
    expect(b64u(a1)).not.toBe(b64u(a2));
  });
  it('refuses bad keys and too-long messages', async () => {
    const b = await browser();
    await expect(encryptPayload('x', { ...b.keys, auth: 'AAAA' })).rejects.toThrow();
    await expect(encryptPayload('x', { ...b.keys, p256dh: 'AAAA' })).rejects.toThrow();
    await expect(encryptPayload('x'.repeat(5000), b.keys)).rejects.toThrow();
  });
});

describe('VAPID', () => {
  it('signs a token the public key verifies, for the push service origin, valid under 24 h', async () => {
    const { publicKey, privateKey } = await makeVapidKeys();
    const now = Date.now();
    const h = await vapidHeader('https://fcm.googleapis.com/fcm/send/abc', publicKey, privateKey, 'mailto:x@example.com', now);
    const m = /^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=([\w-]+)$/.exec(h)!;
    expect(m[4]).toBe(publicKey);
    const claims = JSON.parse(new TextDecoder().decode(unb64u(m[2])));
    expect(claims.aud).toBe('https://fcm.googleapis.com');
    expect(claims.exp * 1000 - now).toBeLessThan(24 * 3600_000);
    const pub = unb64u(publicKey);
    const key = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: b64u(pub.slice(1, 33)), y: b64u(pub.slice(33)), ext: true }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    expect(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, unb64u(m[3]), enc.encode(`${m[1]}.${m[2]}`))).toBe(true);
  });
  it('makes 65-byte public and 32-byte private keys', async () => {
    const k = await makeVapidKeys();
    expect(unb64u(k.publicKey)).toHaveLength(65);
    expect(unb64u(k.privateKey)).toHaveLength(32);
  });
});

describe('sendWebPush', () => {
  it('posts the encrypted body with the right headers and returns the status', async () => {
    const b = await browser(); const v = { ...(await makeVapidKeys()), subject: 'mailto:x@example.com' };
    let seen: { url: string; headers: Record<string, string>; body: Uint8Array } | null = null;
    const status = await sendWebPush({ endpoint: 'https://push.example.com/send/1', ...b.keys }, 'hello', v, async (url, init) => { seen = { url, ...init }; return { status: 201 }; });
    expect(status).toBe(201);
    expect(seen!.url).toBe('https://push.example.com/send/1');
    expect(seen!.headers['Content-Encoding']).toBe('aes128gcm');
    expect(seen!.headers.Authorization).toMatch(/^vapid t=/);
    expect(await decrypt(seen!.body as Uint8Array<ArrayBuffer>, b.ua, b.auth)).toBe('hello');
  });
});
