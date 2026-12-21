import { describe, expect, it } from 'vitest';
import { accText, agoText, locId, locationFor, mapLink, round5, sosSlot, validLoc, type SosLocation } from './types';

const L = (o: Partial<SosLocation> = {}): SosLocation => ({ id: 'u1_100', senderUid: 'u1', slot: 100, lat: 12.9, lng: 77.6, accM: 20, atMs: 0, ...o });

describe('SOS location', () => {
  it('accepts real positions and refuses nonsense', () => {
    expect(validLoc(12.9, 77.6, 20)).toBe(true);
    for (const [a, b, c] of [[91, 0, 1], [0, 181, 1], [0, 0, -1], [0, 0, 100001], [NaN, 0, 1], ['1', 0, 1], [0, 0, undefined]]) expect(validLoc(a, b, c), String([a, b, c])).toBe(false);
  });
  it('words accuracy and age without claiming more than the phone said', () => {
    expect(accText(0.2)).toBe('about 1 m');
    expect(accText(24.6)).toBe('about 25 m');
    expect(accText(1250)).toBe('about 1.3 km');
    expect(agoText(1000, 30_000)).toBe('just now');
    expect(agoText(0, 3 * 60_000 + 5)).toBe('3 min ago');
    expect(agoText(5000, 0)).toBe('just now');
  });
  it('builds a map link with rounded coordinates and an id from sender and slot', () => {
    expect(round5(12.3456789)).toBe(12.34568);
    expect(mapLink(12.3456789, 77.1)).toBe('https://www.google.com/maps?q=12.34568,77.1');
    expect(locId('u1', 7)).toBe('u1_7');
  });
  it('finds the location for one SOS only while it is inside the hour', () => {
    const now = 120_000 * 110;
    expect(locationFor([L()], 'u1', 100, now)).not.toBeNull();
    expect(locationFor([L()], 'u2', 100, now)).toBeNull();
    expect(locationFor([L()], 'u1', 99, now)).toBeNull();
    expect(locationFor(null, 'u1', 100, now)).toBeNull();
    expect(locationFor([L()], 'u1', 100, 120_000 * (sosSlot(now) + 200))).toBeNull(); // older than an hour
  });
});
