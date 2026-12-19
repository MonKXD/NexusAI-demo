import { useEffect, useRef, useState } from 'react';
import { LANGUAGES } from './languages';
import { useI18n } from './I18nProvider';

/** A small globe in the top corner of every screen. Opens a list of languages, each written in its own script. */
export function LanguageGlobe() {
  const { lang, setLang, t } = useI18n();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc); };
  }, [open]);
  return (
    <div className="globe" ref={box}>
      <button type="button" className="globe-btn" aria-label={lang === 'en' ? 'Language' : `${t('Language')} · Language`} aria-haspopup="true" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.6 2.6 3.9 5.6 3.9 9S14.6 18.4 12 21c-2.6-2.6-3.9-5.6-3.9-9S9.4 5.600 12 3z" />
        </svg>
      </button>
      {open && (
        <div className="globe-menu" role="radiogroup" aria-label={lang === 'en' ? 'Language' : `${t('Language')} · Language`}>
          {LANGUAGES.map((l) => (
            <button key={l.code} type="button" role="radio" aria-checked={lang === l.code} className={lang === l.code ? 'on' : ''}
              onClick={() => { setLang(l.code); setOpen(false); }}>
              {l.name}{l.reviewed ? '' : ' (draft)'}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
