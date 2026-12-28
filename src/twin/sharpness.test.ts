import { describe, expect, it } from 'vitest';
import { movingRatio } from './sharpness';

describe('sharpness while walking', () => {
  it('stays full on a device that keeps up, even with one slow frame', () => { expect(movingRatio(2, [16, 17, 16, 90])).toBe(2); expect(movingRatio(2, [33, 33, 33, 34])).toBe(2); });
  it('drops in step with how slow the device is, and never below the floor', () => {
    const a = movingRatio(2, [60, 60, 60, 60]), b = movingRatio(2, [120, 120, 120, 120]);
    expect(a).toBeLessThan(2); expect(b).toBeLessThan(a); expect(movingRatio(2, [900, 900, 900, 900])).toBe(0.75);
  });
  it('never rises, and ignores a hidden tab', () => { expect(movingRatio(0.75, [16, 16, 16, 16])).toBe(0.75); expect(movingRatio(2, [9000, 9000])).toBe(2); expect(movingRatio(2, [])).toBe(2); });
});
