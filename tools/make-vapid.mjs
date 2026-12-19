// Makes the two keys the phone-alert sender needs. Run:  node tools/make-vapid.mjs
// The PUBLIC key goes in the app settings (it is not secret). The PRIVATE key goes ONLY into Cloudflare as a secret. Never commit it.
import { webcrypto as crypto } from 'node:crypto';
const k = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign']);
const jwk = await crypto.subtle.exportKey('jwk', k.privateKey);
const b = (s) => Buffer.from(s, 'base64url');
const pub = Buffer.concat([Buffer.from([4]), b(jwk.x), b(jwk.y)]).toString('base64url');
console.log('PUBLIC key  (safe to share):\n' + pub + '\n');
console.log('PRIVATE key (secret: paste into Cloudflare only, then close this window):\n' + jwk.d + '\n');
