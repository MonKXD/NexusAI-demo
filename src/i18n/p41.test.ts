import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DICTS } from './I18nProvider';
import { P41 } from './p41';

const codes = ['hi', 'gu', 'mr', 'ta', 'te', 'kn', 'ml', 'bn', 'pa', 'or', 'ur'] as const;
const names = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();
const unq = (s: string) => s.replace(/\\'/g, "'").replace(/\\"/g, '"');

describe('Phase 41 translations (photo mode, recording, Showcase)', () => {
  it('has 12 columns, no empty cells, no duplicates, the same {placeholders}, and never copies English', () => {
    expect(new Set(P41.map((r) => r[0])).size).toBe(P41.length);
    for (const r of P41) {
      expect(r.length, r[0]).toBe(12);
      for (const c of r) expect(c.trim(), r[0]).not.toBe('');
      for (const c of r.slice(1)) { expect(names(c), r[0]).toBe(names(r[0])); expect(c, r[0]).not.toBe(r[0]); }
    }
  });
  it('covers every phrase the photo mode and Showcase screens use, in every language', () => {
    const keys = new Set<string>();
    for (const f of ['screens/twin/PhotoMode.tsx', 'screens/showcase/ShowcaseScreen.tsx'])
      for (const m of readFileSync('src/' + f, 'utf8').matchAll(/\btr?\(\s*(?:'((?:\\.|[^'\\])*)'|"((?:\\.|[^"\\])*)")/g)) keys.add(unq(m[1] ?? m[2]));
    // texts that are looked up by variable: size names, check messages, picture and scene errors
    for (const f of ['twin/photo.ts', 'showcase/types.ts', 'showcase/image.ts', 'twin/scene.ts'])
      for (const m of readFileSync('src/' + f, 'utf8').matchAll(/(?:return|new Error\(|new Error\()\s*'((?:\\.|[^'\\])+)'/g)) if (!/\$\{/.test(m[1]) && /^[A-Z]/.test(m[1])) keys.add(unq(m[1]));
    for (const m of readFileSync('src/twin/photo.ts', 'utf8').matchAll(/(?:\w+|'\w+'): '((?:Screen size|Sharp|Largest)[^']*)'/g)) keys.add(m[1]);
    keys.add('Showcase'); // the Home link
    const missing = [...keys].filter((k) => codes.some((c) => !DICTS[c][k]));
    expect(missing).toEqual([]);
    expect(keys.size).toBeGreaterThan(40);
  });
});
