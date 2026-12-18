import { describe, expect, it } from 'vitest';
import { COOLDOWN_MS, MotionDetector, changedFraction, lumaOf } from './motion';

const flat = (v: number, n = 100) => new Uint8Array(n).fill(v);
const part = (n: number, changed: number) => { const a = flat(0, n); for (let i = 0; i < changed; i++) a[i] = 200; return a; };

describe('lumaOf', () => {
  it('turns RGBA into grey', () => {
    expect([...lumaOf(new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255, 255, 0, 0, 255]))]).toEqual([255, 0, 76]);
  });
});
describe('changedFraction', () => {
  it('counts only clear changes', () => {
    expect(changedFraction(flat(10), flat(10))).toBe(0);
    expect(changedFraction(flat(10), flat(30))).toBe(0); // small light drift
    expect(changedFraction(flat(10), flat(200))).toBe(1);
    expect(changedFraction(part(100, 10), flat(0))).toBe(0.1);
    expect(changedFraction(flat(1, 10), flat(1, 20))).toBe(0); // different sizes cannot be compared
  });
});
describe('MotionDetector', () => {
  it('needs two changed pictures in a row, then waits a minute before the next alert', () => {
    const d = new MotionDetector('medium');
    const still = flat(0), moved = part(100, 20), moved2 = part(100, 0);
    expect(d.push(still, 0).alert).toBe(false);          // first picture: nothing to compare
    expect(d.push(moved, 1000).alert).toBe(false);       // one hit
    expect(d.push(moved2, 2000).alert).toBe(true);       // second hit in a row
    expect(d.push(moved, 3000).alert).toBe(false);
    expect(d.push(moved2, 4000).alert).toBe(false);      // cooldown
    expect(d.push(moved, 1000 + COOLDOWN_MS).alert).toBe(false); // still inside the minute
    expect(d.push(moved2, 2000 + COOLDOWN_MS).alert).toBe(true); // movement went on past the minute: alert again
  });
  it('a single noisy picture does not alert', () => {
    const d = new MotionDetector('high');
    d.push(flat(0), 0);
    expect(d.push(part(100, 50), 1000).alert).toBe(false);
    expect(d.push(part(100, 50), 2000).alert).toBe(false); // same as before: no change, streak broken
  });
  it('low sensitivity ignores small movement that high sensitivity catches', () => {
    for (const [s, expected] of [['low', false], ['high', true]] as const) {
      const d = new MotionDetector(s);
      d.push(part(1000, 0), 0); d.push(part(1000, 30), 1000);
      expect(d.push(part(1000, 0), 2000).alert).toBe(expected);
    }
  });
});
