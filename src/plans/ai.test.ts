import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_WIDTH_M, layoutFromAi, planReaderConfigured, readPlan, ReadError } from './ai';
import { checkUpload, kindOf } from './image';

const room = (name: string, kind: string, x: number, y: number, w: number, h: number) => ({ name, kind, x, y, w, h });
const answer = {
  widthMetres: 20,
  flats: [
    { label: 'A', rooms: [room('Hall', 'living', 0, 0, 0.3, 0.5), room('Kitchen', 'kitchen', 0.3, 0, 0.2, 0.5)], entry: { x1: 0, y1: 0.2, x2: 0, y2: 0.3 }, doors: [{ x1: 0.3, y1: 0.1, x2: 0.3, y2: 0.2 }], windows: [{ x1: 0.05, y1: 0, x2: 0.2, y2: 0 }] },
    { label: '', rooms: [room('Bedroom', 'bedroom', 0.5, 0, 0.5, 0.5)], entry: null, doors: [], windows: [] },
  ],
};

describe('layoutFromAi', () => {
  it('turns fractions of the picture into metres with one scale in both directions', () => {
    const l = layoutFromAi(answer, 0.5);
    expect(l.width).toBe(20);
    expect(l.rooms[0]).toMatchObject({ slot: 'f1', x: 0, z: 0, w: 6, d: 5, kind: 'living' }); // d = 0.5 * 20 * aspect 0.5
    expect(l.rooms[2]).toMatchObject({ slot: 'f2', x: 10, w: 10 });
    expect(l.slots).toEqual([{ id: 'f1', label: 'A' }, { id: 'f2', label: '2' }]);
    expect(l.entries[0]).toMatchObject({ slot: 'f1', x1: 0, x2: 0 });
    expect(l.doors).toHaveLength(1);
    expect(l.windows).toHaveLength(1);
  });
  it('uses the default width when none was read, or a silly one', () => {
    expect(layoutFromAi({ ...answer, widthMetres: null }, 1).width).toBe(DEFAULT_WIDTH_M);
    expect(layoutFromAi({ ...answer, widthMetres: 9999 }, 1).width).toBe(DEFAULT_WIDTH_M);
  });
  it('survives junk and clamps wild numbers', () => {
    for (const j of [null, 3, 'x', {}, { flats: 'no' }, { flats: [null, 5, { rooms: [null, { x: 'a' }, { name: 'r', kind: 'zzz', x: 9, y: 9, w: 9, h: 9 }] }] }]) expect(() => layoutFromAi(j, 1)).not.toThrow();
    const wild = layoutFromAi({ flats: [{ label: 'x'.repeat(99), rooms: [room('r'.repeat(99), 'nonsense', -5, -5, 50, 50)], doors: [], windows: [] }] }, 99);
    expect(wild.rooms[0].w).toBeLessThanOrEqual(DEFAULT_WIDTH_M);
    expect(wild.slots[0].label.length).toBeLessThanOrEqual(20);
    expect(wild.rooms[0].kind).toBe('other');
  });
});

describe('readPlan', () => {
  afterEach(() => vi.unstubAllEnvs());
  it('is not set up without an https address', async () => {
    vi.stubEnv('VITE_PLAN_WORKER_URL', ''); vi.stubEnv('VITE_PUSH_WORKER_URL', 'http://x.example');
    expect(planReaderConfigured()).toBe(false);
    await expect(readPlan('s1', 'AAAA', 1)).rejects.toMatchObject({ code: 'notSetUp' });
    await expect(readPlan('s1', 'AAAA', 1)).rejects.toBeInstanceOf(ReadError);
  });
  it('uses the push address when no plan address is given', () => {
    vi.stubEnv('VITE_PLAN_WORKER_URL', ''); vi.stubEnv('VITE_PUSH_WORKER_URL', 'https://w.example/');
    expect(planReaderConfigured()).toBe(true);
  });
});

describe('upload checks', () => {
  it('accepts PNG, JPEG and PDF within 12 MB only', () => {
    expect(kindOf({ type: 'image/png', name: 'a.png' })).toBe('image');
    expect(kindOf({ type: '', name: 'plan.PDF' })).toBe('pdf');
    expect(kindOf({ type: 'image/svg+xml', name: 'a.svg' })).toBeNull();
    expect(kindOf({ type: 'image/gif', name: 'a.gif' })).toBeNull();
    expect(checkUpload({ type: 'image/png', name: 'a.png', size: 1000 })).toBeNull();
    expect(checkUpload({ type: 'image/png', name: 'a.png', size: 13 * 1024 * 1024 })).toMatch(/12 MB/);
    expect(checkUpload({ type: 'image/png', name: 'a.png', size: 0 })).toMatch(/empty/);
    expect(checkUpload({ type: 'text/html', name: 'a.html', size: 10 })).toMatch(/PNG or JPEG/);
  });
});
