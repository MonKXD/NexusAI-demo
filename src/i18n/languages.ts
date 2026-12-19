export type LangCode = 'en' | 'hi' | 'gu' | 'mr' | 'ta' | 'te' | 'kn' | 'ml' | 'bn' | 'pa' | 'or' | 'ur';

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
  { code: 'ta', name: 'தமிழ்', dir: 'ltr', reviewed: false },
  { code: 'te', name: 'తెలుగు', dir: 'ltr', reviewed: false },
  { code: 'kn', name: 'ಕನ್ನಡ', dir: 'ltr', reviewed: false },
  { code: 'ml', name: 'മലയാളം', dir: 'ltr', reviewed: false },
  { code: 'bn', name: 'বাংলা', dir: 'ltr', reviewed: false },
  { code: 'pa', name: 'ਪੰਜਾਬੀ', dir: 'ltr', reviewed: false },
  { code: 'or', name: 'ଓଡ଼ିଆ', dir: 'ltr', reviewed: false },
  { code: 'ur', name: 'اردو', dir: 'rtl', reviewed: false },
];

export const LANG_KEY = 'nexus.lang';
export const isLang = (v: unknown): v is LangCode => LANGUAGES.some((l) => l.code === v);
