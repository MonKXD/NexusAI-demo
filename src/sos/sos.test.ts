import { describe, expect, it } from 'vitest';
import { NATIONAL, SOS_ROLES, SOS_SLOT_MS, checkNumber, sosDocId, sosText, telHref, timings } from './types';

describe('SOS helpers', () => {
  it('tells the admin, facility manager and guard only', () => { expect([...SOS_ROLES]).toEqual(['societyAdmin', 'facility', 'guard']); });
  it('ids are one per responder, person and 2-minute slot', () => {
    const t = 1_700_000_000_000;
    expect(sosDocId('guard', 'u1', t)).toBe(sosDocId('guard', 'u1', t + 1000));
    expect(sosDocId('guard', 'u1', t)).not.toBe(sosDocId('guard', 'u1', t + SOS_SLOT_MS));
    expect(sosDocId('guard', 'u1', t)).not.toBe(sosDocId('guard', 'u2', t));
    expect(sosDocId('guard', 'u1', t)).not.toBe(sosDocId('facility', 'u1', t));
  });
  it('the text has name, flat and phone but no location, and fits the limits', () => {
    const x = sosText({ name: 'Asha Rao', flat: 'A-101', phone: '98765 43210' });
    expect(x.title).toBe('SOS: Asha Rao needs help');
    expect(x.body).toContain('Flat A-101');
    expect(x.body).toContain('98765 43210');
    expect(x.body).not.toMatch(/location|gps|latitude/i);
    expect(sosText({ name: 'N'.repeat(60), flat: 'F', phone: '' }).title.length).toBeLessThanOrEqual(120);
    expect(sosText({ name: 'A', flat: 'F', phone: '' }).body).not.toContain(' · call ');
  });
  it('always lists police, fire and ambulance', () => { expect(NATIONAL.map((n) => n.phone)).toEqual(['100', '101', '102']); });
  it('checks numbers', () => {
    expect(checkNumber('Guard room', '98765 43210')).toBe('');
    expect(checkNumber('Hospital', '+91 22 2345 6789')).toBe('');
    expect(checkNumber('', '100')).not.toBe('');
    expect(checkNumber('X', '12')).not.toBe('');
    expect(checkNumber('X', 'abc')).not.toBe('');
    expect(checkNumber('X', '1'.repeat(16))).not.toBe('');
    expect(checkNumber('X'.repeat(41), '100')).not.toBe('');
  });
  it('makes a tel link', () => {
    expect(telHref('98765 43210')).toBe('tel:9876543210');
    expect(telHref('+91 22 2345 6789')).toBe('tel:+912223456789');
  });
  it('uses the full safety catch outside the test build', () => { expect(timings()).toEqual({ hold: 2000, cancel: 10 }); });
});
