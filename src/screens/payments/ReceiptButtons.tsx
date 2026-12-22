import { useState } from 'react';
import type { Profile } from '../../auth/types';
import { downloadFile } from '../../export/csv';
import { useT } from '../../i18n/I18nProvider';
import { loadReceiptContext } from '../../payments/service';
import { canReceipt, downloadReceiptPdf, receiptCsv, receiptName } from '../../payments/receipt';
import type { Invoice } from '../../payments/types';

/** Save a paid bill's receipt as a printable PDF or a CSV row. Nothing for a bill that is not paid. */
export function ReceiptButtons({ me, inv, all }: { me: Profile; inv: Invoice; all?: Invoice[] }) {
  const t = useT();
  const [busy, setBusy] = useState<'csv' | 'pdf' | null>(null);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  if (!canReceipt(inv)) return null;
  const go = async (kind: 'csv' | 'pdf') => {
    setErr(''); setMsg(''); setBusy(kind);
    try {
      const r = { invoice: inv, all, ...(await loadReceiptContext(me, inv)) };
      if (kind === 'csv') downloadFile(receiptName(inv, 'csv'), receiptCsv(r), 'text/csv;charset=utf-8'); else await downloadReceiptPdf(r);
      setMsg(t('Saved. Check your downloads.'));
    } catch { setErr(t('Could not make the file. Check your internet connection and try again.')); } finally { setBusy(null); }
  };
  return (
    <div className="chips">
      <button type="button" className="btn ghost" disabled={busy !== null} aria-label={`${t('Receipt PDF')} ${inv.flat} ${inv.title} ${inv.period}`} onClick={() => void go('pdf')}>{busy === 'pdf' ? t('Making…') : t('Receipt PDF')}</button>
      <button type="button" className="btn ghost" disabled={busy !== null} aria-label={`${t('Receipt CSV')} ${inv.flat} ${inv.title} ${inv.period}`} onClick={() => void go('csv')}>{busy === 'csv' ? t('Making…') : t('Receipt CSV')}</button>
      {msg && <span role="status" className="muted small">{msg}</span>}
      {err && <span role="alert" className="error small">{err}</span>}
    </div>
  );
}
