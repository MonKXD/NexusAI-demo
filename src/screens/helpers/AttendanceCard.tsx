import { useMemo, useState } from 'react';
import type { Profile } from '../../auth/types';
import { downloadFile } from '../../export/csv';
import { useI18n } from '../../i18n/I18nProvider';
import { attendanceCsv, attendanceName, buildMonth, downloadAttendancePdf, monthKeyOf, monthOptions } from '../../helpers/attendance';
import { loadMyHelperLog } from '../../helpers/service';
import type { Helper } from '../../helpers/types';

/** For the resident: days present per helper in a chosen month, saved as a CSV or a printable PDF, for paying salary. */
export function AttendanceCard({ me, helpers }: { me: Profile; helpers: Helper[] | null }) {
  const { t, lang } = useI18n();
  const months = useMemo(() => monthOptions(Date.now(), 12, lang), [lang]);
  const [key, setKey] = useState(monthKeyOf(Date.now()));
  const [busy, setBusy] = useState<'csv' | 'pdf' | null>(null);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const go = async (kind: 'csv' | 'pdf') => {
    if (!helpers) return;
    setErr(''); setMsg(''); setBusy(kind);
    try {
      const m = buildMonth(helpers, await loadMyHelperLog(me), key);
      if (kind === 'csv') downloadFile(attendanceName(key, 'csv'), attendanceCsv(m), 'text/csv;charset=utf-8');
      else await downloadAttendancePdf(m, `Flat ${me.flat}, ${me.name}`);
      setMsg(t('Saved. Check your downloads.'));
    } catch { setErr(t('Could not make the file. Check your internet connection and try again.')); } finally { setBusy(null); }
  };
  return (
    <section className="card" aria-labelledby="hat-h">
      <h2 id="hat-h">{t('Monthly attendance')}</h2>
      <p className="muted small">{t('Days each of your helpers was logged IN at the gate, with the first IN and last OUT of each day. Use it to check before paying salary.')}</p>
      <label className="field"><span>{t('Month')}</span>
        <select value={key} onChange={(e) => { setKey(e.target.value); setMsg(''); }}>{months.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}</select></label>
      <div className="row" style={{ display: 'flex', gap: '.5rem', flexWrap: 'wrap' }}>
        <button type="button" className="btn" disabled={busy !== null || !helpers?.length} onClick={() => void go('csv')}>{busy === 'csv' ? t('Making…') : t('Save as CSV (Excel)')}</button>
        <button type="button" className="btn ghost" disabled={busy !== null || !helpers?.length} onClick={() => void go('pdf')}>{busy === 'pdf' ? t('Making…') : t('Save as PDF (print)')}</button>
      </div>
      {helpers?.length === 0 && <p className="muted small">{t('Add a helper first.')}</p>}
      {msg && <p role="status" className="muted">{msg}</p>}
      {err && <p role="alert" className="error">{err}</p>}
      <p className="muted small">{t('The PDF cannot show Hindi, Gujarati or other scripts in names (they appear as "?"). The CSV shows them correctly.')}</p>
    </section>
  );
}
