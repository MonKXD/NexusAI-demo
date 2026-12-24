import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { LANGUAGES, LANG_KEY, isLang, type LangCode } from './languages';
import { hi } from './hi';
import { gu } from './gu';
import { mr } from './mr';
import { CORE8 } from './core8';
import { ROWS1 } from './rows1';
import { ROWS2 } from './rows2';
import { ROWS3 } from './rows3';
import { ROWS4 } from './rows4';
import { SOUTH1 } from './south1';
import { SOUTH2 } from './south2';
import { SOUTH3 } from './south3';
import { EAST1 } from './east1';
import { EAST2 } from './east2';
import { EAST3 } from './east3';
import { LONG } from './long';
import { P27A } from './p27a';
import { P27B } from './p27b';
import { P27C } from './p27c';
import { P27D } from './p27d';
import { P27E } from './p27e';
import { P27F } from './p27f';
import { P32A } from './p32a';
import { P32B } from './p32b';
import { P33 } from './p33';
import { P34A } from './p34a';
import { P34B } from './p34b';
import { P35 } from './p35';
import { P36 } from './p36';
import { P37 } from './p37';
import { P38 } from './p38';
import { P39 } from './p39';
import { P40 } from './p40';
import { P41 } from './p41';

const ROWS = [...ROWS1, ...ROWS2, ...ROWS3, ...ROWS4];
const SOUTH = [...SOUTH1, ...SOUTH2, ...SOUTH3];
const EAST = [...EAST1, ...EAST2, ...EAST3];
const withRows = (base: Record<string, string>, col: 1 | 2 | 3) => ({ ...Object.fromEntries(ROWS.map((r) => [r[0], r[col]])), ...Object.fromEntries(LONG.map((r) => [r[0], r[col]])), ...base });
const south = (col: number): Record<string, string> => ({ ...Object.fromEntries(SOUTH.map((r) => [r[0], r[col]])), ...Object.fromEntries(LONG.map((r) => [r[0], r[col + 3]])) });
const east = (col: number): Record<string, string> => ({ ...Object.fromEntries(EAST.map((r) => [r[0], r[col]])), ...Object.fromEntries(LONG.map((r) => [r[0], r[col + 7]])) });
const core = (col: number): Record<string, string> => Object.fromEntries(CORE8.map((r) => [r[0], r[col]]));
/** Phase 27 phrases for the Phase 19-26 screens. Columns: English, hi, gu, mr, ta, te, kn, ml, bn, pa, or, ur. */
export const ROWS27 = [...P27A, ...P27B, ...P27C, ...P27D, ...P27E, ...P27F];
export const ROWS32 = [...P32A, ...P32B, ...P33, ...P34A, ...P34B, ...P35, ...P36, ...P37, ...P38, ...P39, ...P40, ...P41];
const p27 = (col: number): Record<string, string> => Object.fromEntries([...ROWS27, ...ROWS32].map((r) => [r[0], r[col]]));
export const DICTS: Record<LangCode, Record<string, string>> = {
  en: {}, hi: { ...p27(1), ...withRows(hi, 1) }, gu: { ...p27(2), ...withRows(gu, 2) }, mr: { ...p27(3), ...withRows(mr, 3) },
  ta: { ...p27(4), ...south(1), ...core(1) }, te: { ...p27(5), ...south(2), ...core(2) }, kn: { ...p27(6), ...south(3), ...core(3) }, ml: { ...p27(7), ...south(4), ...core(4) }, bn: { ...p27(8), ...east(1), ...core(5) }, pa: { ...p27(9), ...east(2), ...core(6) }, or: { ...p27(10), ...east(3), ...core(7) }, ur: { ...p27(11), ...east(4), ...core(8) },
};

/** Looks an English phrase up in a language. A missing phrase stays English, so nothing is ever blank. */
export type Vars = Record<string, string | number | null | undefined>;
/** A phrase may hold {names}; the translation keeps them and they are filled in here. */
export function translate(lang: LangCode, text: string, vars?: Vars): string {
  const out = DICTS[lang]?.[text] ?? text;
  return vars ? out.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k] ?? '') : m)) : out;
}

interface Ctx { lang: LangCode; setLang: (l: LangCode) => void; t: (text: string, vars?: Vars) => string }
const I18nCtx = createContext<Ctx | null>(null);

function stored(): LangCode {
  try { const v = localStorage.getItem(LANG_KEY); return isLang(v) ? v : 'en'; } catch { return 'en'; }
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<LangCode>(stored);
  useEffect(() => {
    const l = LANGUAGES.find((x) => x.code === lang)!;
    document.documentElement.lang = l.code;
    document.documentElement.dir = l.dir;
  }, [lang]);
  const setLang = useCallback((l: LangCode) => { setLangState(l); try { localStorage.setItem(LANG_KEY, l); } catch { /* not saved */ } }, []);
  const value = useMemo<Ctx>(() => ({ lang, setLang, t: (text, vars) => translate(lang, text, vars) }), [lang, setLang]);
  return <I18nCtx.Provider value={value}>{children}</I18nCtx.Provider>;
}

/** Works without the provider too (unit tests, demo screens): then it returns English. */
export function useI18n(): Ctx {
  return useContext(I18nCtx) ?? { lang: 'en', setLang: () => {}, t: (x, v) => translate('en', x, v) };
}
export const useT = () => useI18n().t;
