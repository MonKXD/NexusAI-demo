import { useEffect, useMemo, useState } from 'react';
import type { Profile } from '../../auth/types';
import * as data from '../../data/service';
import type { Complaint } from '../../data/types';
import { watchInvoices } from '../../payments/service';
import { periodLabel, periodOf, rupees, todayStr, type Invoice } from '../../payments/types';
import { RANGES, buildAnalytics, type Months } from '../../reports/analytics';
import { downloadReport } from '../../reports/pdf';
import { useMe } from '../complaints/shared';

export function AnalyticsScreen() {
  const me = useMe();
  if (!me) return null;
  return <Inner me={me} />;
}

function Inner({ me }: { me: Profile }) {
  const [inv, setInv] = useState<Invoice[] | null>(null);
  const [cmp, setCmp] = useState<Complaint[] | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [months, setMonths] = useState<Months>(6);
  useEffect(() => watchInvoices(me, setInv, () => setInv([])), [me.uid]);
  useEffect(() => (me.role === 'societyAdmin' ? data.watchComplaints(me, setCmp, () => setCmp([])) : (setCmp([]), () => {})), [me.uid, me.role]);
  const ready = inv !== null && cmp !== null;
  const a = useMemo(() => (ready ? buildAnalytics(inv, cmp, todayStr(), periodOf(), Date.now(), months) : null), [ready, inv, cmp, months]);
  const save = async () => {
    if (!a) return;
    setBusy(true); setErr('');
    try { await downloadReport(a, ''); } catch { setErr('Could not make the PDF. Try again.'); }
    setBusy(false);
  };
  const max = a ? Math.max(1, ...a.payments.trend.map((p) => p.billed)) : 1;
  const maxC = a ? Math.max(1, ...a.complaints.byCategory.map((c) => c.count)) : 1;
  return (
    <>
      <h1>Analytics</h1>
      <p className="muted small">A summary made from the records in the app. Payments are records only. Complaints are shown to the admin.</p>
      <div className="chips" role="group" aria-label="Months to include">
        {RANGES.map((m) => <button key={m} type="button" className={`chip ${months === m ? 'ok' : ''}`} aria-pressed={months === m} onClick={() => setMonths(m)}>Last {m} months</button>)}
      </div>
      {!a && <p className="muted">Loading…</p>}
      {a && (
        <>
          <section className="card" aria-labelledby="an-pay">
            <h2 id="an-pay">Maintenance payments</h2>
            {a.payments.bills === 0 ? <p className="muted">No bills in the last {months} months.</p> : (
              <>
                <p><strong className="num">{a.payments.collectionPct === null ? "--" : `${a.payments.collectionPct}%`}</strong> collected · billed {rupees(a.payments.totals.billed)}, paid {rupees(a.payments.totals.paid)}</p>
                <p className="small muted">Due {rupees(a.payments.totals.due)} · Overdue {rupees(a.payments.totals.overdue)}</p>
                <ul className="bars" aria-label={`Billed and collected, last ${months} months`}>
                  {a.payments.trend.map((t) => (
                    <li key={t.period} className="small">
                      <span>{periodLabel(t.period)}</span>
                      <span className="bar-track" aria-hidden="true"><span className="bar-billed" style={{ width: `${(t.billed / max) * 100}%` }} /></span>
                      <span>billed {rupees(t.billed)}, collected {rupees(t.collected)}</span>
                    </li>
                  ))}
                </ul>
                {a.payments.topOwing.length > 0 && (
                  <>
                    <h3>Owing the most</h3>
                    <ul>{a.payments.topOwing.map((r) => <li key={r.flat}>Flat {r.flat}: {rupees(r.outstanding)}{r.overdueCount ? ` (${r.overdueCount} overdue)` : ''}</li>)}</ul>
                  </>
                )}
              </>
            )}
          </section>
          {me.role === 'societyAdmin' && (
            <section className="card" aria-labelledby="an-cmp">
              <h2 id="an-cmp">Complaints</h2>
              {a.complaints.total === 0 ? <p className="muted">No complaints filed.</p> : (
                <>
                  <p><strong className="num">{a.complaints.open}</strong> open of {a.complaints.total}{a.complaints.oldestOpenDays !== null && ` · oldest open ${a.complaints.oldestOpenDays} ${a.complaints.oldestOpenDays === 1 ? 'day' : 'days'}`}</p>
                  <p className="small muted">{a.complaints.byStatus.map((s) => `${s.label} ${s.count}`).join(' · ')}</p>
                  <ul className="bars" aria-label="Complaints by type">
                    {a.complaints.byCategory.map((c) => (
                      <li key={c.id} className="small"><span>{c.label}</span><span className="bar-track" aria-hidden="true"><span className="bar-billed" style={{ width: `${(c.count / maxC) * 100}%` }} /></span><span>{c.count}</span></li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          )}
          <section className="card" aria-labelledby="an-pdf">
            <h2 id="an-pdf">PDF report</h2>
            <p className="muted small">Makes a PDF on this device. Nothing is uploaded. The PDF uses the months chosen above and shows the rupee sign as “Rs”. Complaints are always all of them.</p>
            {err && <p role="alert" className="form-error">{err}</p>}
            <button type="button" className="btn" disabled={busy} onClick={() => void save()}>{busy ? 'Making PDF…' : 'Download PDF'}</button>
          </section>
        </>
      )}
    </>
  );
}
