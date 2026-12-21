import { useState } from 'react';
import { useT } from '../../i18n/I18nProvider';
import { downloadCsv, exportName } from '../../export/csv';
import { EXPORTS, auditExport, buildExport, canExport, type ExportKind } from '../../export/service';
import { useMe } from '../complaints/shared';

export function ExportScreen() {
  const t = useT();
  const me = useMe();
  const [busy, setBusy] = useState<ExportKind | null>(null);
  const [done, setDone] = useState<Partial<Record<ExportKind, string>>>({});
  const [err, setErr] = useState('');
  if (!me) return null;
  const go = async (kind: ExportKind) => {
    setBusy(kind); setErr('');
    try {
      const { csv, count } = await buildExport(me, kind);
      downloadCsv(exportName(kind, Date.now()), csv);
      setDone((d) => ({ ...d, [kind]: `${count}` }));
      void auditExport(me, kind, count).catch(() => {});
    } catch { setErr(t('Could not make the file. Check your internet connection and try again.')); } finally { setBusy(null); }
  };
  return (
    <div className="stack">
      <h1>{t('Export data')}</h1>
      <p className="muted small">{t('Save your society\'s records as CSV files. They open in Excel and Google Sheets. This is a copy for safekeeping; there is no restore button.')}</p>
      {EXPORTS.filter((e) => canExport(me, e.kind)).map((e) => (
        <section key={e.kind} className="card" aria-labelledby={`ex-${e.kind}`}>
          <h2 id={`ex-${e.kind}`}>{t(e.title)}</h2>
          <p className="muted small">{t(e.about)}</p>
          <button type="button" className="btn" disabled={busy !== null} onClick={() => go(e.kind)} aria-label={`${t('Save as file')}: ${t(e.title)}`}>{busy === e.kind ? t('Making the file…') : t('Save as file')}</button>
          {done[e.kind] !== undefined && <p role="status" className="muted">{t('Saved')} {done[e.kind]} {t('rows')}.</p>}
        </section>
      ))}
      {err && <p role="alert" className="error">{err}</p>}
      <p className="muted small">{t('These files hold private information about your residents. Keep them safe and do not share them. Each export is recorded on the Audit screen.')}</p>
    </div>
  );
}
