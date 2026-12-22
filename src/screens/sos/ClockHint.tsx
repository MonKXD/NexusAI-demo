import { useT } from '../../i18n/I18nProvider';

/** Shown when an SOS was not sent. The server picks the 2-minute slot from its own clock, so a phone clock that is badly wrong is one possible cause. */
export function ClockHint() {
  const t = useT();
  return <p className="muted">{t('If you did not press SOS in the last 2 minutes, your phone date or time may be wrong. Set date and time to automatic in your phone settings, then press SOS again.')}</p>;
}
