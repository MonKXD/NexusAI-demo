export type LangCode = 'en' | 'hi' | 'gu' | 'mr';

export interface Language {
  code: LangCode;
  name: string; // written in its own script, so people can find it
  dir: 'ltr' | 'rtl';
  /** Machine-written drafts stay false until a native speaker has checked them. */
  reviewed: boolean;
}

export const LANGUAGES: Language[] = [
  { code: 'en', name: 'English', dir: 'ltr', reviewed: true },
  { code: 'hi', name: 'हिन्दी', dir: 'ltr', reviewed: false },
  { code: 'gu', name: 'ગુજરાતી', dir: 'ltr', reviewed: false },
  { code: 'mr', name: 'मराठी', dir: 'ltr', reviewed: false },
];

export const LANG_KEY = 'nexus.lang';
export const isLang = (v: unknown): v is LangCode => LANGUAGES.some((l) => l.code === v);
