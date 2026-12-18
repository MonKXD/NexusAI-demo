import { describe, expect, it } from 'vitest';
import { buildRaw, encodeHeader, gmailConfigured, isEmail } from './gmail';

const decode = (raw: string) => {
  const b = raw.replace(/-/g, '+').replace(/_/g, '/');
  return new TextDecoder().decode(Uint8Array.from(atob(b + '='.repeat((4 - (b.length % 4)) % 4)), (c) => c.charCodeAt(0)));
};

describe('gmail helpers', () => {
  it('is not set up without a client id', () => expect(gmailConfigured()).toBe(false));
  it('checks addresses', () => {
    expect(isEmail('ravi@example.com')).toBe(true);
    for (const bad of ['', 'ravi', 'a@b', 'a b@c.com', 'a@b.com,c@d.com', '"x"@y.com', 'a@b.com\nBcc: x@y.com']) expect(isEmail(bad)).toBe(false);
  });
  it('keeps ASCII headers and encodes others', () => {
    expect(encodeHeader('Payment reminder')).toBe('Payment reminder');
    expect(encodeHeader('Reminder ₹2,500')).toMatch(/^=\?UTF-8\?B\?[A-Za-z0-9+/=]+\?=$/);
  });
  it('refuses a line break in a header', () => expect(() => encodeHeader('Hi\r\nBcc: x@y.com')).toThrow());
  it('builds a message with the address, subject and a UTF-8 body', () => {
    const mime = decode(buildRaw('ravi@example.com', 'Reminder', 'Hello ₹2,500\nThanks'));
    expect(mime).toContain('To: ravi@example.com');
    expect(mime).toContain('Subject: Reminder');
    expect(mime).toContain('Content-Transfer-Encoding: base64');
    const bodyB64 = mime.split('\r\n\r\n')[1].replace(/\r\n/g, '');
    expect(new TextDecoder().decode(Uint8Array.from(atob(bodyB64), (c) => c.charCodeAt(0)))).toBe('Hello ₹2,500\r\nThanks');
  });
  it('uses only URL-safe characters', () => expect(buildRaw('a@b.co', 'S', 'x'.repeat(500))).toMatch(/^[A-Za-z0-9_-]+$/));
  it('refuses a bad address or a header injection', () => {
    expect(() => buildRaw('nope', 'S', 'b')).toThrow();
    expect(() => buildRaw('a@b.co', 'S\nBcc: x@y.co', 'b')).toThrow();
  });
});
