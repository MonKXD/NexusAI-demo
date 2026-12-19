import { describe, expect, it } from 'vitest';
import { drop, loopLength, motionAllowed, onLoop, pingPong, type Pt } from './motion';

const square: Pt[] = [[0, 0], [10, 0], [10, 10], [0, 10]];

describe('3D life movement', () => {
  it('measures and wraps a loop', () => {
    expect(loopLength(square)).toBe(40);
    expect(onLoop(square, 5)).toMatchObject({ x: 5, z: 0 });
    expect(onLoop(square, 15)).toMatchObject({ x: 10, z: 5 });
    expect(onLoop(square, 45).x).toBeCloseTo(5);
    expect(onLoop(square, -5).z).toBeCloseTo(5); // going backwards still lands on the loop
  });
  it('heads along the road it is on', () => {
    expect(onLoop(square, 5).heading).toBeCloseTo(0);
    expect(Math.abs(onLoop(square, 25).heading)).toBeCloseTo(Math.PI);
  });
  it('walks to the end of a line and back', () => {
    expect(pingPong(10, 4)).toEqual({ k: 0.4, back: false });
    expect(pingPong(10, 14)).toEqual({ k: 0.6, back: true });
    expect(pingPong(10, 20).k).toBe(0);
  });
  it('a fountain drop rises and falls back to the water', () => {
    expect(drop(0, 0, 2, 1).y).toBe(0);
    expect(drop(0.75, 0, 2, 1, 1.5).y).toBeCloseTo(1);
    expect(drop(0, 0.5, 2, 1).r).toBeCloseTo(1);
    expect(drop(1.5, 0, 2, 1).y).toBeCloseTo(0);
  });
  it('is off in Light mode and when reduced motion is asked for', () => {
    expect(motionAllowed(false, false)).toBe(true);
    expect(motionAllowed(true, false)).toBe(false);
    expect(motionAllowed(false, true)).toBe(false);
  });
});
