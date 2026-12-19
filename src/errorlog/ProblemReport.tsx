import { useEffect, useState } from 'react';
import { useT } from '../i18n/I18nProvider';
import { LOG_EVENT, clearLog, readLog, reportText } from './log';

/** A card on the More screen: see what went wrong on this device and copy it without personal data. */
export function ProblemReport() {
  const t = useT();
  const [list, setList] = useState(readLog);
  const [copied, setCopied] = useState(false);
  useEffect(() => { const on = () => setList(readLog()); window.addEventListener(LOG_EVENT, on); return () => window.removeEventListener(LOG_EVENT, on); }, []);
  const text = reportText(list, { version: (typeof __APP_VERSION__ === "string" ? __APP_VERSION__ : "dev"), agent: navigator.userAgent });
  const copy = async () => { try { await navigator.clipboard.writeText(text); setCopied(true); } catch { setCopied(false); } };
  return (
    <section className="card" aria-labelledby="prob-h">
      <h2 id="prob-h">{t('Problem report')}</h2>
      <p className="muted small">{t('Problems stay on this device. Nothing is sent. Copy the report to share it with whoever helps with the app. It has no names, emails or phone numbers.')}</p>
      {list.length === 0 ? <p className="muted">{t('No problems recorded.')}</p> : (
        <ul className="plain-list" aria-label={t('Recent problems')}>
          {list.slice(-5).reverse().map((e) => <li key={`${e.at}-${e.message}`} className="small"><strong>{e.kind}</strong> ×{e.count} {e.where} {e.message}</li>)}
        </ul>
      )}
      <div className="chips">
        <button type="button" className="btn ghost" onClick={copy} disabled={list.length === 0}>{copied ? t('Copied') : t('Copy report')}</button>
        <button type="button" className="btn ghost" onClick={() => { clearLog(); setCopied(false); }} disabled={list.length === 0}>{t('Clear')}</button>
      </div>
    </section>
  );
}
