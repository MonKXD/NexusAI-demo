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

import { readFileSync } from 'node:fs';
import { DICTS, ROWS27, ROWS32 } from './I18nProvider';
import { STEPS } from '../move/types';
import { EXPORTS } from '../export/service';
import { KIND_LABEL } from '../helpers/types';
import { CATEGORY_LABEL } from '../contacts/types';
import { EVENT_TYPE_LABEL } from '../events/types';
import { AUDIENCE_LABEL } from '../board/types';

describe('Phase 27 translations (screens from Phases 19 to 26)', () => {
  const codes = ['hi', 'gu', 'mr', 'ta', 'te', 'kn', 'ml', 'bn', 'pa', 'or', 'ur'] as const;
  const names = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();
  const SAME_OK = new Set(['SOS']);
  it('has 12 columns, no empty cells and no duplicate phrases', () => {
    expect(new Set(ROWS27.map((r) => r[0])).size).toBe(ROWS27.length);
    for (const r of ROWS27) { expect(r.length, r[0]).toBe(12); for (const c of r) expect(c.trim(), r[0]).not.toBe(''); }
  });
  it('keeps every {placeholder} and never copies English (except SOS)', () => {
    for (const r of ROWS27) for (const c of r.slice(1)) {
      expect(names(c), r[0]).toBe(names(r[0]));
      if (!SAME_OK.has(r[0])) expect(c, r[0]).not.toBe(r[0]);
    }
  });
  it('gives every language every phrase', () => {
    for (const code of codes) for (const r of ROWS27) expect(DICTS[code][r[0]], `${code}: ${r[0]}`).toBeTruthy();
  });
  it('covers every t(\'...\') phrase in the Phase 19-26 screens', () => {
    const files = ['push/PushSettings.tsx', 'screens/sos/SosScreen.tsx', 'screens/helpers/HelpersScreen.tsx', 'screens/contacts/ContactsScreen.tsx', 'screens/export/ExportScreen.tsx', 'screens/board/BoardScreen.tsx', 'screens/events/EventsScreen.tsx', 'screens/move/MoveScreen.tsx'];
    const missing: string[] = [];
    for (const f of files) for (const m of readFileSync('src/' + f, 'utf8').matchAll(/\bt\(\s*'((?:\\.|[^'\\])*)'/g)) {
      const k = m[1].replace(/\\'/g, "'");
      if (!DICTS.hi[k]) missing.push(`${f}: ${k}`);
    }
    expect(missing).toEqual([]);
  });
  it('covers the labels, hints and messages that screens look up by variable', () => {
    const dyn: string[] = [];
    for (const k of ['in', 'out'] as const) for (const s of STEPS[k]) dyn.push(s.label, s.hint);
    for (const e of EXPORTS) dyn.push(e.title, e.about);
    dyn.push(...Object.values(KIND_LABEL), ...Object.values(CATEGORY_LABEL), ...Object.values(EVENT_TYPE_LABEL), ...Object.values(AUDIENCE_LABEL), 'Police', 'Fire brigade', 'Ambulance', 'Done', 'Done (by the app)', 'Skipped', 'To do');
    for (const f of ['helpers', 'contacts', 'board', 'events', 'move', 'sos']) for (const m of readFileSync(`src/${f}/types.ts`, 'utf8').matchAll(/return '((?:\\.|[^'\\])+)'/g)) dyn.push(m[1].replace(/\\'/g, "'"));
    const internal = new Set(['done', 'skipped', 'auto', 'todo']);
    const missing = [...new Set(dyn)].filter((k) => !internal.has(k) && !DICTS.ur[k]);
    expect(missing).toEqual([]);
  });
});

describe('Phase 32 translations (SOS replies, SOS location, helper photo, monthly attendance)', () => {
  const codes = ['hi', 'gu', 'mr', 'ta', 'te', 'kn', 'ml', 'bn', 'pa', 'or', 'ur'] as const;
  const names = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();
  const unq = (s: string) => s.replace(/\\'/g, "'").replace(/\\"/g, '"');
  it('has 12 columns, no empty cells, no duplicates, and no clash with Phase 27 rows', () => {
    const keys = ROWS32.map((r) => r[0]);
    expect(new Set(keys).size).toBe(keys.length);
    const old = new Set(ROWS27.map((r) => r[0]));
    expect(keys.filter((k) => old.has(k))).toEqual([]);
    for (const r of ROWS32) { expect(r.length, r[0]).toBe(12); for (const c of r) expect(c.trim(), r[0]).not.toBe(''); }
  });
  it('keeps every {placeholder} and never copies English', () => {
    for (const r of ROWS32) for (const c of r.slice(1)) {
      expect(names(c), r[0]).toBe(names(r[0]));
      expect(c, r[0]).not.toBe(r[0]);
    }
  });
  it('covers every t(\'...\') phrase in the new screens, and the photo and distance texts', () => {
    const files = ['screens/sos/SosReplies.tsx', 'screens/sos/SosLocation.tsx', 'screens/helpers/HelperPhoto.tsx', 'screens/helpers/AttendanceCard.tsx', 'screens/sos/ClockHint.tsx', 'screens/parcels/ParcelsScreen.tsx', 'screens/payments/ReceiptButtons.tsx', 'screens/payments/ReceiptSetup.tsx', 'screens/lostfound/LostFoundScreen.tsx', 'screens/vehicles/VehiclesScreen.tsx'];
    const keys = new Set<string>();
    for (const f of files) for (const m of readFileSync('src/' + f, 'utf8').matchAll(/\bt\(\s*(?:'((?:\\.|[^'\\])*)'|"((?:\\.|[^"\\])*)")/g)) keys.add(unq(m[1] ?? m[2]));
    for (const m of readFileSync('src/helpers/photo.ts', 'utf8').matchAll(/new Error\('((?:\\.|[^'\\])*)'\)/g)) keys.add(unq(m[1])); // shown to the resident through t()
    for (const m of readFileSync('src/helpers/service.ts', 'utf8').matchAll(/new Error\('(That photo is not usable\.)'\)/g)) keys.add(m[1]);
    for (const k of ['Could not save the photo. Try again.', 'about {n} m', 'about {n} km', 'just now', '{n} min ago', 'Enter the courier or sender name.', 'Enter what the item is.', 'The number plate must have 4 to 12 letters and digits.', 'The number plate must be 20 characters or fewer.', 'Choose the vehicle type.', 'The make must be 40 letters or fewer.', 'The colour must be 30 letters or fewer.', 'The parking slot must be 20 letters or fewer.', 'The sticker number must be 20 letters or fewer.', 'A flat can register at most 3 vehicles. Remove one first.', 'Show in 3D', 'Inside {flat}', 'Exit flat', 'Enter flat', 'Readings and help', 'Typical layout for this flat', 'Default', 'The flat layout could not be saved', 'Living room', 'Kitchen', 'Bedroom', 'Bedroom 1', 'Bedroom 2', 'Bedroom 3', 'Bathroom', 'Fire sensor', 'Water flow', 'Water clarity', 'Power meter', 'You are in a doorway.', 'You are in: {room}', 'Alert shown in 3D', 'Close alert', 'Time not known', 'Leak alert', 'Fire alert', 'Water quality alert', 'Tank alert', 'SOS alert', 'This alert has no place, so the whole society is shown.', "We could not find the sender's flat in the 3D view. The whole society is shown.", 'The title must be 60 letters or fewer.', 'The description must be 300 letters or fewer.', 'The place must be 60 letters or fewer.', 'Choose a valid date.', 'The kept-at note must be 40 letters or fewer.', 'The courier name must be 60 letters or fewer.', 'The note must be 200 letters or fewer.', 'The shelf or slot must be 20 letters or fewer.']) keys.add(k);
    const missing = [...keys].filter((k) => codes.some((c) => !DICTS[c][k]));
    expect(missing).toEqual([]);
    expect(keys.size).toBeGreaterThan(40);
  });
  it('fills in numbers and names', () => {
    expect(translate('hi', 'about {n} m', { n: 25 })).toBe('लगभग 25 मी');
    expect(translate('ur', 'Photo of {name}', { name: 'Meena' })).toBe('Meena کی تصویر');
    expect(translate('gu', '{n} min ago', { n: 3 })).toContain('3');
  });
});
