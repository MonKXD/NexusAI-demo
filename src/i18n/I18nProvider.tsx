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

const ROWS = [...ROWS1, ...ROWS2, ...ROWS3, ...ROWS4];
const SOUTH = [...SOUTH1, ...SOUTH2, ...SOUTH3];
const EAST = [...EAST1, ...EAST2, ...EAST3];
const withRows = (base: Record<string, string>, col: 1 | 2 | 3) => ({ ...Object.fromEntries(ROWS.map((r) => [r[0], r[col]])), ...Object.fromEntries(LONG.map((r) => [r[0], r[col]])), ...base });
const south = (col: number): Record<string, string> => ({ ...Object.fromEntries(SOUTH.map((r) => [r[0], r[col]])), ...Object.fromEntries(LONG.map((r) => [r[0], r[col + 3]])) });
const east = (col: number): Record<string, string> => ({ ...Object.fromEntries(EAST.map((r) => [r[0], r[col]])), ...Object.fromEntries(LONG.map((r) => [r[0], r[col + 7]])) });
const core = (col: number): Record<string, string> => Object.fromEntries(CORE8.map((r) => [r[0], r[col]]));
export const DICTS: Record<LangCode, Record<string, string>> = {
  en: {}, hi: withRows(hi, 1), gu: withRows(gu, 2), mr: withRows(mr, 3),
  ta: { ...south(1), ...core(1) }, te: { ...south(2), ...core(2) }, kn: { ...south(3), ...core(3) }, ml: { ...south(4), ...core(4) }, bn: { ...east(1), ...core(5) }, pa: { ...east(2), ...core(6) }, or: { ...east(3), ...core(7) }, ur: { ...east(4), ...core(8) },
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
