import { describe, expect, it } from 'vitest';
import { MAX_PATHS, addPath, builtInPath, checkPath, parsePaths, photoName, photoSize, samplePath, videoName, type View } from './photo';

const v = (x: number, y = 0, z = 0): View => ({ pos: [x, y, z], target: [0, 0, 0] });

describe('samplePath', () => {
  const pts = [v(0), v(10, 5), v(20, 0), v(30, 10)];
  it('starts and ends exactly on the first and last point', () => {
    expect(samplePath(pts, 0).pos).toEqual([0, 0, 0]);
    expect(samplePath(pts, 1).pos).toEqual([30, 10, 0]);
    expect(samplePath(pts, -5).pos).toEqual([0, 0, 0]);
    expect(samplePath(pts, 7).pos).toEqual([30, 10, 0]);
  });
  it('passes through the middle points and moves forward only', () => {
    expect(samplePath(pts, 1 / 2).pos[0]).toBeGreaterThan(10);
    let last = -1;
    for (let i = 0; i <= 20; i++) { const x = samplePath(pts, i / 20).pos[0]; expect(x).toBeGreaterThanOrEqual(last); last = x; }
    const mid = samplePath([v(0), v(10), v(20)], 0.5).pos[0];
    expect(mid).toBeCloseTo(10, 5);
  });
  it('copes with one or no points', () => {
    expect(samplePath([v(4)], 0.5).pos[0]).toBe(4);
    expect(samplePath([], 0.5).pos).toEqual([0, 0, 0]);
  });
});

describe('builtInPath', () => {
  it('has three points ending in front and low, and keeps looking at the society', () => {
    const p = builtInPath([10, 20, 30], [10, 5, 0]);
    expect(p.points).toHaveLength(3);
    expect(p.points[1].pos).toEqual([10, 20, 30]);
    expect(p.points[2].pos[1]).toBeLessThan(p.points[0].pos[1]);
    expect(p.points[2].pos[2]).toBeGreaterThan(0);
    expect(p.seconds).toBeGreaterThanOrEqual(4);
  });
});

describe('photoSize', () => {
  it('gives 1x, 2x and the largest, keeping the shape', () => {
    expect(photoSize('1x', 800, 400, 8192)).toEqual({ w: 800, h: 400, capped: false });
    expect(photoSize('2x', 800, 400, 8192)).toEqual({ w: 1600, h: 800, capped: false });
    expect(photoSize('max', 800, 400, 8192)).toEqual({ w: 4096, h: 2048, capped: false });
  });
  it('cuts the size down to what the device can draw, and says so', () => {
    expect(photoSize('max', 800, 400, 2048)).toEqual({ w: 2048, h: 1024, capped: true });
    expect(photoSize('2x', 390, 700, 1024)).toEqual({ w: 571, h: 1024, capped: true });
    const big = photoSize('max', 800, 400, 99999);
    expect(Math.max(big.w, big.h)).toBe(4096);
  });
});

describe('names and saved paths', () => {
  it('makes safe file names', () => {
    const d = new Date(2030, 0, 2, 14, 5, 9);
    expect(photoName(d)).toBe('nexus-3d-20300102-140509.png');
    expect(videoName(d, 'webm')).toBe('nexus-flythrough-20300102-140509.webm');
  });
  it('reads saved paths and drops anything broken', () => {
    const good = { id: 'a', name: ' Front ', seconds: 6, points: [v(0), v(1)] };
    expect(parsePaths(JSON.stringify([good]))).toEqual([{ ...good, name: 'Front' }]);
    expect(parsePaths('not json')).toEqual([]);
    expect(parsePaths(null)).toEqual([]);
    expect(parsePaths(JSON.stringify({ a: 1 }))).toEqual([]);
    expect(parsePaths(JSON.stringify([{ ...good, points: [v(0)] }, { ...good, id: '' }, { ...good, points: [v(0), { pos: [1, 2], target: [0, 0, 0] }] }, { ...good, points: [v(0), { pos: [1e9, 0, 0], target: [0, 0, 0] }] }, null]))).toEqual([]);
    expect(parsePaths(JSON.stringify([{ ...good, seconds: 9999 }]))[0].seconds).toBe(40);
    expect(parsePaths(JSON.stringify(Array.from({ length: 30 }, (_, i) => ({ ...good, id: 'p' + i })))).length).toBe(MAX_PATHS);
  });
  it('checks a new path', () => {
    const ex = [{ id: 'a', name: 'Front', seconds: 8, points: [v(0), v(1)] }];
    expect(checkPath('Roof', [v(0), v(1)], ex)).toBe('');
    expect(checkPath('', [v(0), v(1)], ex)).toMatch(/name/);
    expect(checkPath('Roof', [v(0)], ex)).toMatch(/2/);
    expect(checkPath('front', [v(0), v(1)], ex)).toMatch(/already/);
    expect(checkPath('Roof', Array.from({ length: 13 }, () => v(0)), ex)).toMatch(/at most/);
    expect(checkPath('Roof', [v(0), v(1)], Array.from({ length: MAX_PATHS }, (_, i) => ({ id: 'x' + i, name: 'n' + i, seconds: 8, points: [v(0), v(1)] })))).toMatch(/Delete/);
    expect(addPath(ex, ' Roof ', [v(0), v(1)], 100, 'b')[1]).toMatchObject({ id: 'b', name: 'Roof', seconds: 40 });
  });
});
