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
