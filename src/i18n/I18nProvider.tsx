import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { LANGUAGES, LANG_KEY, isLang, type LangCode } from './languages';
import { hi } from './hi';
import { gu } from './gu';
import { mr } from './mr';

const DICTS: Record<LangCode, Record<string, string>> = { en: {}, hi, gu, mr };

/** Looks an English phrase up in a language. A missing phrase stays English, so nothing is ever blank. */
export function translate(lang: LangCode, text: string): string {
  return DICTS[lang]?.[text] ?? text;
}

interface Ctx { lang: LangCode; setLang: (l: LangCode) => void; t: (text: string) => string }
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
  const value = useMemo<Ctx>(() => ({ lang, setLang, t: (text) => translate(lang, text) }), [lang, setLang]);
  return <I18nCtx.Provider value={value}>{children}</I18nCtx.Provider>;
}

/** Works without the provider too (unit tests, demo screens): then it returns English. */
export function useI18n(): Ctx {
  return useContext(I18nCtx) ?? { lang: 'en', setLang: () => {}, t: (x) => x };
}
export const useT = () => useI18n().t;
