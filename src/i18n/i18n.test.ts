import { describe, expect, it } from 'vitest';
import { LANGUAGES } from './languages';
import { translate } from './I18nProvider';
import { hi } from './hi';
import { gu } from './gu';
import { mr } from './mr';
import { ROLES } from '../roles';

const all = { hi, gu, mr } as const;

describe('languages', () => {
  it('falls back to English for a missing phrase', () => {
    expect(translate('hi', 'Some phrase nobody translated')).toBe('Some phrase nobody translated');
    expect(translate('en', 'Home')).toBe('Home');
  });
  it('gives every language the same set of phrases', () => {
    const keys = Object.keys(hi).sort();
    for (const [code, d] of Object.entries(all)) expect(Object.keys(d).sort(), code).toEqual(keys);
  });
  it('has no empty or copied-English translations', () => {
    for (const [code, d] of Object.entries(all)) for (const [k, v] of Object.entries(d)) {
      expect(v.trim(), `${code}: ${k}`).not.toBe('');
      if (k !== 'Gate' && k !== 'Plant') expect(v, `${code}: ${k}`).not.toBe(k);
    }
  });
  it('covers every menu name and role name', () => {
    const names = new Set<string>();
    for (const r of Object.values(ROLES)) { names.add(r.label); r.tabs.forEach((t) => names.add(t.label)); }
    for (const [code, d] of Object.entries(all)) for (const n of names) expect(d[n], `${code}: ${n}`).toBeTruthy();
  });
  it('marks drafts as unreviewed and English as reviewed', () => {
    expect(LANGUAGES.find((l) => l.code === 'en')!.reviewed).toBe(true);
    for (const l of LANGUAGES.filter((x) => x.code !== 'en')) expect(l.reviewed).toBe(false);
  });
  it('keeps technical words in English', () => {
    for (const d of Object.values(all)) expect(d['Local Wi-Fi address (optional)']).toMatch(/Wi-Fi/);
  });
});

import { ROWS1 } from './rows1';
import { ROWS2 } from './rows2';
import { ROWS3 } from './rows3';
import { ROWS4 } from './rows4';

describe('screen phrase rows', () => {
  const rows = [...ROWS1, ...ROWS2, ...ROWS3, ...ROWS4];
  const names = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();
  it('has no duplicate or empty phrases', () => {
    expect(new Set(rows.map((r) => r[0])).size).toBe(rows.length);
    for (const r of rows) for (const c of r) expect(c.trim(), r[0]).not.toBe('');
  });
  it('keeps every {placeholder} in every language', () => {
    for (const r of rows) for (const c of r.slice(1)) expect(names(c), r[0]).toBe(names(r[0]));
  });
  it('fills placeholders when translating', () => {
    expect(translate('hi', 'Camera {name}', { name: 'Gate' })).toBe('कैमरा Gate');
    expect(translate('en', 'Camera {name}', { name: 'Gate' })).toBe('Camera Gate');
  });
});

import { CORE8 } from './core8';

describe('eight more languages (core screens)', () => {
  it('has all eight translations for every phrase, none empty', () => {
    for (const r of CORE8) { expect(r.length, r[0]).toBe(9); for (const c of r) expect(c.trim(), r[0]).not.toBe(''); }
  });
  it('covers the same phrases as Hindi', () => {
    expect(CORE8.map((r) => r[0]).sort()).toEqual(Object.keys(hi).sort());
  });
  it('lists 12 languages, only Urdu right-to-left, all but English unreviewed', () => {
    expect(LANGUAGES).toHaveLength(12);
    expect(LANGUAGES.filter((l) => l.dir === 'rtl').map((l) => l.code)).toEqual(['ur']);
    expect(translate('ta', 'Home')).toBe('முகப்பு');
    expect(translate('ur', 'Home')).toBe('ہوم');
  });
  it('keeps Wi-Fi in English everywhere', () => {
    for (const c of CORE8.find((r) => r[0] === 'Local Wi-Fi address (optional)')!.slice(1)) expect(c).toMatch(/Wi-Fi/);
  });
});

import { SOUTH1 } from './south1';
import { SOUTH2 } from './south2';
import { SOUTH3 } from './south3';
import { LONG } from './long';

describe('Tamil, Telugu, Kannada, Malayalam on the screens (Phase 15c-2)', () => {
  const south = [...SOUTH1, ...SOUTH2, ...SOUTH3];
  const names = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();
  const screens = [...ROWS1, ...ROWS2, ...ROWS3, ...ROWS4].map((r) => r[0]);
  it('has four non-empty translations for every row, no duplicates', () => {
    for (const r of south) { expect(r.length, r[0]).toBe(5); for (const c of r) expect(c.trim(), r[0]).not.toBe(''); }
    expect(new Set(south.map((r) => r[0])).size).toBe(south.length);
  });
  it('keeps every {placeholder}', () => {
    for (const r of south) for (const c of r.slice(1)) expect(names(c), r[0]).toBe(names(r[0]));
  });
  it('covers every screen phrase, either here or in the core set', () => {
    const have = new Set([...south.map((r) => r[0]), ...CORE8.map((r) => r[0])]);
    expect(screens.filter((p) => !have.has(p))).toEqual([]);
  });
  it('translates screen phrases in all four, and falls back to English for the rest', () => {
    expect(translate('ta', 'Complaints')).toBe('புகார்கள்');
    expect(translate('ml', 'Camera {name}', { name: 'Gate' })).toBe('ക്യാമറ Gate');
    expect(translate('bn', 'A phrase nobody translated')).toBe('A phrase nobody translated');
  });
  it('long sentences: eleven translations, technical words and the address kept', () => {
    for (const r of LONG) { expect(r.length, r[0]).toBe(12); for (const c of r) expect(c.trim()).not.toBe(''); }
    for (const c of LONG[0].slice(1)) { expect(c).toMatch(/Wi-Fi/); expect(c).toMatch(/http:\/\/192\.168\.4\.1\/readings/); expect(c).toMatch(/ESP32/); }
    expect(translate('kn', LONG[2][0])).toBe(LONG[2][6]);
    expect(translate('hi', LONG[2][0])).toBe(LONG[2][1]);
  });
});

import { EAST1 } from './east1';
import { EAST2 } from './east2';
import { EAST3 } from './east3';

describe('Bengali, Punjabi, Odia, Urdu on the screens (Phase 15c-3)', () => {
  const east = [...EAST1, ...EAST2, ...EAST3];
  const names = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();
  const screens = [...ROWS1, ...ROWS2, ...ROWS3, ...ROWS4].map((r) => r[0]);
  it('has four non-empty translations for every row, no duplicates', () => {
    for (const r of east) { expect(r.length, r[0]).toBe(5); for (const c of r) expect(c.trim(), r[0]).not.toBe(''); }
    expect(new Set(east.map((r) => r[0])).size).toBe(east.length);
  });
  it('keeps every {placeholder}', () => {
    for (const r of east) for (const c of r.slice(1)) expect(names(c), r[0]).toBe(names(r[0]));
  });
  it('covers the same phrases as the south files', () => {
    expect(east.map((r) => r[0])).toEqual([...SOUTH1, ...SOUTH2, ...SOUTH3].map((r) => r[0]));
  });
  it('covers every screen phrase, either here or in the core set', () => {
    const have = new Set([...east.map((r) => r[0]), ...CORE8.map((r) => r[0])]);
    expect(screens.filter((p) => !have.has(p))).toEqual([]);
  });
  it('translates in all four, long sentences included', () => {
    expect(translate('bn', 'Camera {name}', { name: 'Gate' })).toContain('Gate');
    expect(translate('ur', LONG[2][0])).toBe(LONG[2][11]);
    expect(translate('or', LONG[2][0])).toBe(LONG[2][10]);
    for (const c of LONG[0].slice(8)) { expect(c).toMatch(/Wi-Fi/); expect(c).toMatch(/http:\/\/192\.168\.4\.1\/readings/); }
  });
});
