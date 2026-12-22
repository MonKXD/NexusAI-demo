import { describe, expect, it } from 'vitest';
import { SOS_SLOT_MS, sosSlot } from './types';
import { altSlot } from './service';

describe('SOS slot retry (Phase 33)', () => {
  const start = Math.floor(1_700_000_000_000 / SOS_SLOT_MS) * SOS_SLOT_MS;
  it('late in a slot it tries the next slot', () => {
    expect(altSlot(start + 100_000)).toBe(sosSlot(start) + 1);
    expect(altSlot(start + SOS_SLOT_MS / 2)).toBe(sosSlot(start) + 1);
  });
  it('early in a slot it tries the previous slot', () => {
    expect(altSlot(start + 5_000)).toBe(sosSlot(start) - 1);
    expect(altSlot(start)).toBe(sosSlot(start) - 1);
  });
  it('never returns the slot that was already tried', () => {
    for (let o = 0; o < SOS_SLOT_MS; o += 7_000) expect(altSlot(start + o)).not.toBe(sosSlot(start + o));
  });
});
