import { useEffect, useRef, useState } from 'react';
import { useT } from '../i18n/I18nProvider';
import { TEXT_SIZES } from './textSize';
import { useTextSize } from './useTextSize';
import { useThemeOptional, type ThemeChoice } from './ThemeProvider';

const THEMES: { id: ThemeChoice; label: string }[] = [
  { id: 'system', label: 'Match my device' },
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
];

/** "Aa" button next to the language globe: theme and text size from any screen. */
export function AppearanceButton() {
  const t = useT();
  const theme = useThemeOptional();
  const [size, setSize] = useTextSize();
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
    <div className="appear" ref={box}>
      <button type="button" className="globe-btn" aria-label={t('Appearance')} aria-haspopup="true" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span aria-hidden="true" className="aa">Aa</span>
      </button>
      {open && (
        <div className="globe-menu appear-menu">
          {theme && (<>
            <strong className="small">{t('Theme')}</strong>
            <div role="radiogroup" aria-label={t('Theme')}>
              {THEMES.map((th) => (
                <button key={th.id} type="button" role="radio" aria-checked={theme.choice === th.id} className={theme.choice === th.id ? 'on' : ''} onClick={() => theme.setChoice(th.id)}>{t(th.label)}</button>
              ))}
            </div>
          </>)}
          <strong className="small">{t('Text size')}</strong>
          <div role="radiogroup" aria-label={t('Text size')}>
            {TEXT_SIZES.map((s) => (
              <button key={s.id} type="button" role="radio" aria-checked={size === s.id} className={size === s.id ? 'on' : ''} onClick={() => setSize(s.id)}>{t(s.label)}</button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
