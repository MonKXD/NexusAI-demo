import QRCode from 'qrcode';
import jsQR from 'jsqr';
import { describe, expect, it } from 'vitest';
import { checkNewPass, encodePassCode, entryDecision, parsePassCode, passStatus, sharePassText, validityLeft, type Pass } from './types';

const H = 3600_000;
const NOW = 1_800_000_000_000;
const pass = (o: Partial<Pass> = {}): Pass => ({ id: 'abcdefghij1234567890', visitorName: 'Rahul', visitorPhone: '', purpose: '', flat: 'A-1', createdBy: 'u', createdByName: 'R', validFrom: NOW - H, validUntil: NOW + H, maxEntries: 1, entries: 0, status: 'active', lastEntryAt: null, ...o });

describe('passStatus', () => {
  it('is valid inside the window with entries left', () => { expect(passStatus(pass(), NOW)).toBe('valid'); });
  it('is not valid before the window or after it', () => {
    expect(passStatus(pass({ validFrom: NOW + H, validUntil: NOW + 2 * H }), NOW)).toBe('upcoming');
    expect(passStatus(pass({ validFrom: NOW - 3 * H, validUntil: NOW - H }), NOW)).toBe('expired');
  });
  it('is used once all entries are spent, and a repeat pass keeps working until then', () => {
    expect(passStatus(pass({ entries: 1 }), NOW)).toBe('used');
    expect(passStatus(pass({ maxEntries: 5, entries: 4 }), NOW)).toBe('valid');
    expect(passStatus(pass({ maxEntries: 5, entries: 5 }), NOW)).toBe('used');
  });
  it('cancelled beats everything', () => { expect(passStatus(pass({ status: 'cancelled', entries: 1 }), NOW)).toBe('cancelled'); });
  it('the window edges count as valid', () => {
    expect(passStatus(pass({ validFrom: NOW }), NOW)).toBe('valid');
    expect(passStatus(pass({ validUntil: NOW }), NOW)).toBe('valid');
  });
});

describe('entryDecision', () => {
  it('lets a valid pass in', () => { expect(entryDecision(pass(), NOW)).toEqual({ ok: true, reason: '' }); });
  it.each([
    [pass({ status: 'cancelled' }), 'Cancelled'], [pass({ entries: 1 }), 'All entries used'],
    [pass({ validUntil: NOW - 1 }), 'Expired'], [pass({ validFrom: NOW + 1 }), 'Not valid yet'],
  ])('refuses and says why', (p, reason) => { expect(entryDecision(p, NOW)).toEqual({ ok: false, reason }); });
  it('refuses an unknown pass', () => { expect(entryDecision(null, NOW)).toEqual({ ok: false, reason: 'Pass not found' }); });
});

describe('pass codes', () => {
  it('round trips and holds no personal data', () => {
    const code = encodePassCode('sunrise', 'abcdefghij1234567890');
    expect(code).toBe('nexus-pass:sunrise:abcdefghij1234567890');
    expect(parsePassCode(code, 'other')).toEqual({ societyId: 'sunrise', passId: 'abcdefghij1234567890' });
  });
  it('accepts a hand-typed id for the guard\'s own society', () => {
    expect(parsePassCode(' abcdefghij1234567890 ', 'own')).toEqual({ societyId: 'own', passId: 'abcdefghij1234567890' });
  });
  it.each(['', 'hello', 'nexus-pass:', 'nexus-pass:s:short', 'https://evil.example/abcdefghij1234567890', 'nexus-pass:s:abc defghij1234567890', 'nexus-pass:s/../x:abcdefghij1234567890'])('rejects %s', (t) => {
    expect(parsePassCode(t, 'own')).toBeNull();
  });
  it('a generated QR image decodes back to the same text', () => {
    const text = encodePassCode('sunrise-heights', 'Ab12Cd34Ef56Gh78Ij90');
    const qr = QRCode.create(text, { errorCorrectionLevel: 'M' });
    const size = qr.modules.size; const scale = 6; const quiet = 4; const px = (size + quiet * 2) * scale;
    const data = new Uint8ClampedArray(px * px * 4).fill(255);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (qr.modules.get(x, y)) {
      for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) {
        const i = (((y + quiet) * scale + dy) * px + (x + quiet) * scale + dx) * 4;
        data[i] = data[i + 1] = data[i + 2] = 0;
      }
    }
    expect(jsQR(data, px, px)?.data).toBe(text);
  });
});

describe('checkNewPass', () => {
  const ok = { visitorName: 'Rahul', purpose: 'Dinner', from: NOW, until: NOW + 2 * H, entries: 1 };
  it('accepts a good pass', () => { expect(checkNewPass(ok, NOW)).toBe(''); });
  it('says what is wrong in plain words', () => {
    expect(checkNewPass({ ...ok, visitorName: '  ' }, NOW)).toMatch(/name/);
    expect(checkNewPass({ ...ok, until: NOW - 1 }, NOW)).toMatch(/end time/);
    expect(checkNewPass({ ...ok, from: NOW - 5 * H, until: NOW - H }, NOW)).toMatch(/passed/);
    expect(checkNewPass({ ...ok, until: NOW + 40 * 24 * H }, NOW)).toMatch(/31 days/);
    expect(checkNewPass({ ...ok, entries: 0 }, NOW)).toMatch(/Entries/);
    expect(checkNewPass({ ...ok, entries: 101 }, NOW)).toMatch(/Entries/);
    expect(checkNewPass({ ...ok, from: NaN }, NOW)).toMatch(/Choose/);
    expect(checkNewPass({ ...ok, purpose: 'x'.repeat(81) }, NOW)).toMatch(/purpose/);
  });
});

describe('validityLeft and sharePassText', () => {
  it('counts down inside the window, and is null before it starts', () => {
    expect(validityLeft(pass({ validFrom: NOW + H, validUntil: NOW + 2 * H }), NOW)).toBeNull();
    const v = validityLeft(pass({ validFrom: NOW, validUntil: NOW + 4 * H }), NOW + 1 * H)!;
    expect(v.text).toBe('03:00:00 left');
    expect(v.used).toBeCloseTo(0.25);
    expect(validityLeft(pass(), NOW + 5 * H)!.text).toBe('00:00:00 left');
    expect(validityLeft(pass({ validFrom: NOW, validUntil: NOW + 10 * 24 * H }), NOW)!.text).toBe('10 days left');
  });
  it('the share text has the code but never the phone number', () => {
    const t = sharePassText('s1', pass({ visitorPhone: '9876543210' }));
    expect(t).toContain('nexus-pass:s1:abcdefghij1234567890');
    expect(t).not.toContain('9876543210');
  });
  it('checks the phone number', () => {
    const base = { visitorName: 'R', purpose: '', from: NOW, until: NOW + H, entries: 1 };
    expect(checkNewPass({ ...base, phone: '+91 98765 43210' }, NOW - 1)).toBe('');
    expect(checkNewPass({ ...base, phone: 'abc' }, NOW - 1)).toMatch(/phone/);
  });
});
