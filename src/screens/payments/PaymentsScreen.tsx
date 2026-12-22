import { ReceiptButtons } from './ReceiptButtons';
import { FundForm, ReceiptDetailsForm } from './ReceiptSetup';
import { useT } from '../../i18n/I18nProvider';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import QRCode from 'qrcode';
import { calendarUrl } from '../../google/calendar';
import type { Profile } from '../../auth/types';
import { createBills, keepsBooks, markPaid, markUnpaid, removeInvoice, savePaymentSettings, submitReference, watchInvoices, watchPaymentSettings } from '../../payments/service';
import {
  STATE_LABEL, byFlat, checkBill, checkReference, checkSettings, dateLabel, filterInvoices, forecast, invoiceState, isFlatName, isPeriod, nextPeriod, periodLabel, periodOf,
  planMonthly, rupees, todayStr, totals, trend, upiLink, type Invoice, type InvoiceFilter, type PaymentSettings,
} from '../../payments/types';
import { watchFlats } from '../../society/service';
import type { Flat } from '../../society/types';
import { useMe } from '../complaints/shared';

export type PaymentsView = 'all' | 'dues' | 'invoices';

export function PaymentsScreen({ view = 'all' }: { view?: PaymentsView }) {
  const me = useMe();
  if (!me) return null;
  return <Inner me={me} view={view} />;
}

const tone = (s: ReturnType<typeof invoiceState>) => (s === 'paid' ? 'ok' : s === 'overdue' ? 'bad' : 'warn');
const StateChip = ({ i, today }: { i: Invoice; today: string }) => { const s = invoiceState(i, today); return <span className={`chip ${tone(s)}`}>{STATE_LABEL[s]}</span>; };

function Inner({ me, view }: { me: Profile; view: PaymentsView }) {
  const tr = useT();
  const [list, setList] = useState<Invoice[] | null>(null);
  const [settings, setSettings] = useState<PaymentSettings | null | undefined>(undefined);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const books = keepsBooks(me);
  const today = todayStr();
  useEffect(() => watchInvoices(me, setList, () => setList([])), [me.uid, me.flat]);
  useEffect(() => watchPaymentSettings(me, setSettings, () => setSettings(null)), [me.uid]);
  const run = async (fn: () => Promise<void>, ok = '') => { setErr(''); setMsg(''); try { await fn(); if (ok) setMsg(ok); } catch { setErr(tr('Could not save. Try again.')); } };

  return (
    <>
      <h1>{books ? (view === 'invoices' ? tr('Invoices') : view === 'dues' ? tr('Dues') : tr('Payments')) : tr('Maintenance')}</h1>
      <p className="muted small">{tr('Payments are records only. The app does not move money: pay in your own UPI app, then the accountant confirms it here.')}</p>
      {err && <p role="alert" className="form-error">{err}</p>}
      {msg && <p role="status" className="muted">{msg}</p>}
      {list === null && <p className="muted">{tr('Loading…')}</p>}
      {list && !books && <Resident me={me} list={list} settings={settings} today={today} run={run} />}
      {list && books && <Books me={me} list={list} settings={settings} today={today} view={view} run={run} />}
    </>
  );
}

type Run = (fn: () => Promise<void>, ok?: string) => Promise<void>;

/* ---------- Resident ---------- */

function UpiQr({ link, amount }: { link: string; amount: number }) {
  const tr = useT();
  const [url, setUrl] = useState('');
  useEffect(() => { void QRCode.toDataURL(link, { margin: 2, width: 240, errorCorrectionLevel: 'M' }).then(setUrl); }, [link]);
  return url ? <img src={url} alt={tr('UPI QR code to pay {v1}', { v1: rupees(amount) })} width={240} height={240} /> : null;
}

function Resident({ me, list, settings, today, run }: { me: Profile; list: Invoice[]; settings: PaymentSettings | null | undefined; today: string; run: Run }) {
  const tr = useT();
  const [open, setOpen] = useState('');
  const [ref, setRef] = useState('');
  const [refErr, setRefErr] = useState('');
  const t = totals(list, today);
  const sorted = [...list].sort((a, b) => (a.status === b.status ? b.period.localeCompare(a.period) : a.status === 'due' ? -1 : 1));
  const send = (e: FormEvent, i: Invoice) => {
    e.preventDefault();
    const bad = checkReference(ref);
    setRefErr(bad);
    if (bad) return;
    void run(async () => { await submitReference(me, i, ref); setRef(''); setOpen(''); }, 'Reference sent. The accountant will confirm your payment.');
  };
  return (
    <>
      <div className="counts" aria-label={tr('My dues summary')}>
        <div className="count-box"><b>{rupees(t.due + t.overdue)}</b><span>{tr('To pay')}</span></div>
        <div className="count-box"><b>{rupees(t.overdue)}</b><span>{tr('Overdue')}</span></div>
        <div className="count-box"><b>{rupees(t.paid)}</b><span>{tr('Paid')}</span></div>
      </div>
      {list.length === 0 && <p className="muted">{tr('No bills for flat')} {me.flat || '--'} {tr('yet. Bills are matched to your flat name exactly, so ask the admin if yours looks different.')}</p>}
      <ul className="plain-list bills">
        {sorted.map((i) => (
          <li key={i.id} className="card bill" aria-label={tr('Bill {title} {v2}', { title: i.title, v2: periodLabel(i.period) })}>
            <div className="row"><strong>{i.title} · {periodLabel(i.period)}</strong><StateChip i={i} today={today} /></div>
            <p><strong className="big">{rupees(i.amount)}</strong> <span className="muted small">{tr('Due')} {dateLabel(i.dueDate)} {tr('· Flat')} {i.flat}</span></p>
            {i.status === 'due' && calendarUrl({ title: `Pay ${i.title} ${rupees(i.amount)}`, date: i.dueDate, details: `${i.title} for ${periodLabel(i.period)}, flat ${i.flat}. Pay in the Nexus AI app.` }) && (
              <p><a className="small" href={calendarUrl({ title: `Pay ${i.title} ${rupees(i.amount)}`, date: i.dueDate, details: `${i.title} for ${periodLabel(i.period)}, flat ${i.flat}. Pay in the Nexus AI app.` }) ?? undefined} target="_blank" rel="noopener noreferrer" aria-label={tr('Add due date of {title} {v2} to Google Calendar', { title: i.title, v2: periodLabel(i.period) })}>{tr('Add due date to Google Calendar')}</a></p>
            )}
            {i.status === 'paid' ? (
              <div className="receipt" role="group" aria-label={tr('Receipt for {title} {v2}', { title: i.title, v2: periodLabel(i.period) })}>
                <strong>{tr('Receipt')}</strong>
                <span className="small">{tr('Paid')}{i.paidAtMs ? ` on ${dateLabel(todayStr(i.paidAtMs))}` : ''}{i.reference ? ` · Ref ${i.reference}` : ''}</span>
                <ReceiptButtons me={me} inv={i} all={list} />
              </div>
            ) : i.reference ? (
              <p className="small">{tr('Reference sent:')} <code>{i.reference}</code>{tr('. Waiting for the accountant to confirm.')}</p>
            ) : open === i.id ? (
              <div className="stack">
                {settings ? (
                  <div className="qr">
                    <UpiQr link={upiLink(settings, i.amount, `${i.title} ${i.flat} ${periodLabel(i.period)}`)} amount={i.amount} />
                    <p className="small">{tr('Pay')} {rupees(i.amount)} {tr('to')} <strong>{settings.payeeName}</strong><br /><code>{settings.upiId}</code></p>
                    <a className="btn ghost" href={upiLink(settings, i.amount, `${i.title} ${i.flat} ${periodLabel(i.period)}`)}>{tr('Open my UPI app')}</a>
                  </div>
                ) : <p className="muted">{tr('The society has not added its UPI id yet. Ask the accountant.')}</p>}
                <form onSubmit={(e) => send(e, i)} className="stack" aria-label={tr('Send reference for {title} {v2}', { title: i.title, v2: periodLabel(i.period) })}>
                  <label className="field"><span>{tr('UPI transaction reference')}</span><input value={ref} maxLength={40} onChange={(e) => setRef(e.target.value)} placeholder={tr('From your UPI app after paying')} /></label>
                  {refErr && <p role="alert" className="form-error">{refErr}</p>}
                  <div className="chips"><button type="submit" className="btn">{tr('Send reference')}</button><button type="button" className="btn ghost" onClick={() => { setOpen(''); setRef(''); setRefErr(''); }}>{tr('Close')}</button></div>
                </form>
              </div>
            ) : <button type="button" className="btn" onClick={() => { setOpen(i.id); setRef(''); setRefErr(''); }}>{tr('Pay')} {rupees(i.amount)}</button>}
          </li>
        ))}
      </ul>
    </>
  );
}

/* ---------- Admin and accountant ---------- */

function TrendChart({ points }: { points: ReturnType<typeof trend> }) {
  const tr = useT();
  const max = Math.max(1, ...points.map((p) => p.billed));
  const label = points.map((p) => `${periodLabel(p.period)}: billed ${rupees(p.billed)}, collected ${rupees(p.collected)}`).join('; ');
  return (
    <div className="trend" role="img" aria-label={tr('Billed and collected by month. {label}', { label })}>
      {points.map((p) => (
        <div key={p.period} className="trend-col" aria-hidden="true">
          <div className="trend-bars">
            <div className="bar-billed" style={{ height: `${(p.billed / max) * 100}%` }} />
            <div className="bar-collected" style={{ height: `${(p.collected / max) * 100}%` }} />
          </div>
          <span className="small">{periodLabel(p.period).slice(0, 3)}</span>
          <span className="small muted">{rupees(p.collected)}</span>
        </div>
      ))}
    </div>
  );
}

function Books({ me, list, settings, today, view, run }: { me: Profile; list: Invoice[]; settings: PaymentSettings | null | undefined; today: string; view: PaymentsView; run: Run }) {
  const tr = useT();
  const t = totals(list, today);
  const rows = byFlat(list, today);
  const points = trend(list, periodOf(), 6);
  const next = nextPeriod(periodOf());
  const fc = forecast(points, next);
  const waiting = list.filter((i) => i.status === 'due' && i.reference);
  const showDues = view !== 'invoices';
  const showInvoices = view !== 'dues';
  return (
    <>
      {showDues && (
        <>
          <div className="counts" aria-label={tr('Dues summary')}>
            <div className="count-box"><b>{rupees(t.paid)}</b><span>{tr('Paid (')}{t.paidCount})</span></div>
            <div className="count-box"><b>{rupees(t.due)}</b><span>{tr('Due (')}{t.dueCount})</span></div>
            <div className="count-box"><b>{rupees(t.overdue)}</b><span>{tr('Overdue (')}{t.overdueCount})</span></div>
            <div className="count-box"><b>{t.awaiting}</b><span>{tr('Waiting to confirm')}</span></div>
          </div>
          {waiting.length > 0 && (
            <section className="card" aria-labelledby="wait-h">
              <h2 id="wait-h">{tr('Waiting for you to confirm')}</h2>
              <p className="muted small">{tr('The resident says they paid. Check the reference in your bank or UPI app, then mark it paid.')}</p>
              <ul className="plain-list">
                {waiting.map((i) => (
                  <li key={i.id} className="row" aria-label={tr('Waiting {flat} {v2}', { flat: i.flat, v2: periodLabel(i.period) })}>
                    <span><strong>{tr('Flat')} {i.flat}</strong> · {i.title} {periodLabel(i.period)} · {rupees(i.amount)}<br /><span className="muted small">{tr('Reference')} <code>{i.reference}</code></span></span>
                    <button type="button" className="btn" onClick={() => void run(() => markPaid(me, i), `Flat ${i.flat} marked paid.`)}>{tr('Mark paid')}</button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section className="card" aria-labelledby="trend-h">
            <h2 id="trend-h">{tr('Collection by month')}</h2>
            {list.length === 0 ? <p className="muted">{tr('No bills yet, so there is no trend to show.')}</p> : (
              <>
                <TrendChart points={points} />
                <p className="muted small"><span className="key billed" /> {tr('Billed')} <span className="key collected" /> {tr('Collected, by billing month.')}</p>
              </>
            )}
            <p aria-label={tr('Forecast')}><span className="chip warn">{tr('Estimate')}</span>{' '}
              {fc ? <>{tr('Next month (')}{periodLabel(fc.period)}{tr('): about')} <strong>{rupees(fc.amount)}</strong> {tr('expected, from the last')} {fc.basedOn} {tr('billed months. An estimate, not a promise.')}</>
                : <span className="muted">{tr('No forecast yet. It needs at least two billed months.')}</span>}
            </p>
          </section>
          <section className="card" aria-labelledby="flats-h">
            <h2 id="flats-h">{tr('By flat')}</h2>
            {rows.length === 0 && <p className="muted">{tr('No bills yet.')}</p>}
            <ul className="plain-list">
              {rows.map((r) => (
                <li key={r.flat} className="row" aria-label={tr('Flat {flat} summary', { flat: r.flat })}>
                  <span><strong>{tr('Flat')} {r.flat}</strong><br /><span className="muted small">{tr('Billed')} {rupees(r.billed)} {tr('· Paid')} {rupees(r.paid)}</span></span>
                  <span className={`chip ${r.outstanding === 0 ? 'ok' : r.overdueCount ? 'bad' : 'warn'}`}>{r.outstanding === 0 ? tr('Clear') : `Owes ${rupees(r.outstanding)}`}</span>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
      {showInvoices && <InvoicesPart me={me} list={list} settings={settings} today={today} run={run} />}
    </>
  );
}

function InvoicesPart({ me, list, settings, today, run }: { me: Profile; list: Invoice[]; settings: PaymentSettings | null | undefined; today: string; run: Run }) {
  const tr = useT();
  const [flats, setFlats] = useState<Flat[] | null>(null);
  useEffect(() => watchFlats(me, setFlats, () => setFlats([])), [me.uid]);
  const flatNames = useMemo(() => [...new Set((flats ?? []).map((f) => f.number))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })), [flats]);

  const [upi, setUpi] = useState('');
  const [payee, setPayee] = useState('');
  const [upiErr, setUpiErr] = useState('');
  const [typed, setTyped] = useState(false); // once the person types, a later update from the cloud must not overwrite it
  useEffect(() => { if (settings && !typed) { setUpi(settings.upiId); setPayee(settings.payeeName); } }, [settings?.upiId, settings?.payeeName, typed]);

  const [period, setPeriod] = useState(periodOf());
  const [amount, setAmount] = useState('');
  const [due, setDue] = useState(`${periodOf()}-10`);
  const [billErr, setBillErr] = useState('');
  const [oneFlat, setOneFlat] = useState('');
  const [oneTitle, setOneTitle] = useState('');
  const [oneAmount, setOneAmount] = useState('');
  const [oneDue, setOneDue] = useState(`${periodOf()}-10`);
  const [oneErr, setOneErr] = useState('');
  const [filter, setFilter] = useState<InvoiceFilter>('all');
  const [q, setQ] = useState('');

  const saveUpi = (e: FormEvent) => { e.preventDefault(); const bad = checkSettings(upi, payee); setUpiErr(bad); if (!bad) void run(() => savePaymentSettings(me, upi, payee), 'UPI details saved.'); };
  const plan = isPeriod(period) && Number.isInteger(Number(amount)) ? planMonthly(flatNames, list, period, Number(amount), due) : null;
  const createMonthly = (e: FormEvent) => {
    e.preventDefault();
    const bad = !isPeriod(period) ? 'Choose the month.' : flatNames.length === 0 ? 'Add the flats first (Society directory > Manage).' : checkBill(amount, due);
    setBillErr(bad);
    if (bad || !plan) return;
    if (plan.bills.length === 0) { setBillErr(`Every flat is already billed for ${periodLabel(period)}.`); return; }
    void run(() => createBills(me, plan.bills), `${plan.bills.length} bill${plan.bills.length === 1 ? '' : 's'} created for ${periodLabel(period)}${plan.skipped ? `. ${plan.skipped} flat${plan.skipped === 1 ? ' was' : 's were'} already billed.` : '.'}${plan.badNames.length ? ` Skipped flat names that cannot be billed: ${plan.badNames.join(', ')}.` : ''}`);
  };
  const createOne = (e: FormEvent) => {
    e.preventDefault();
    const bad = !isFlatName(oneFlat.trim()) ? 'Enter the flat (letters, numbers, - and . only).' : !oneTitle.trim() ? 'Say what the charge is for.' : oneTitle.trim().length > 80 ? 'The description is too long.' : checkBill(oneAmount, oneDue);
    setOneErr(bad);
    if (bad) return;
    void run(async () => { await createBills(me, [{ flat: oneFlat.trim(), period: oneDue.slice(0, 7), kind: 'other', title: oneTitle.trim(), amount: Number(oneAmount), dueDate: oneDue }]); setOneTitle(''); setOneAmount(''); }, `Charge added to flat ${oneFlat.trim()}.`);
  };
  const shown = filterInvoices(list, filter, q, today);

  return (
    <>
      <form className="card" onSubmit={saveUpi} aria-label={tr('Society UPI details')}>
        <h2>{tr('Where residents pay')}</h2>
        <p className="muted small">{tr('The society\'s UPI id. Residents see it and a QR code with the exact amount. The app never touches the money.')}</p>
        <label className="field"><span>{tr('Society UPI id')}</span><input value={upi} onChange={(e) => { setTyped(true); setUpi(e.target.value); }} placeholder={tr('society@bank')} maxLength={80} autoCapitalize="none" /></label>
        <label className="field"><span>{tr('Name the money is paid to')}</span><input value={payee} onChange={(e) => { setTyped(true); setPayee(e.target.value); }} maxLength={60} /></label>
        {upiErr && <p role="alert" className="form-error">{upiErr}</p>}
        <button type="submit" className="btn">{tr('Save UPI details')}</button>
      </form>

      <form className="card" onSubmit={createMonthly} aria-label={tr('Create monthly bills')}>
        <h2>{tr('Create monthly bills')}</h2>
        <p className="muted small">{tr('One maintenance bill for every flat in the society for the month. A flat that is already billed for that month is skipped.')}</p>
        <label className="field"><span>{tr('Month')}</span><input type="month" value={period} onChange={(e) => { setPeriod(e.target.value); if (isPeriod(e.target.value)) setDue(`${e.target.value}-10`); }} /></label>
        <label className="field"><span>{tr('Amount per flat (₹)')}</span><input inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^0-9]/g, ''))} maxLength={8} /></label>
        <label className="field"><span>{tr('Due date')}</span><input type="date" value={due} onChange={(e) => setDue(e.target.value)} /></label>
        {plan && Number(amount) > 0 && <p className="muted small">{plan.bills.length} {tr('flat')}{plan.bills.length === 1 ? '' : tr('s')} {tr('will be billed')} {rupees(Number(amount))} {tr('each')}{plan.skipped ? ` · ${plan.skipped} already billed` : ''}.</p>}
        {billErr && <p role="alert" className="form-error">{billErr}</p>}
        <button type="submit" className="btn" disabled={flats === null}>{flats === null ? tr('Loading flats…') : tr('Create bills')}</button>
      </form>

      <form className="card" onSubmit={createOne} aria-label={tr('Add a charge to one flat')}>
        <h2>{tr('Add a charge to one flat')}</h2>
        <label className="field"><span>{tr('Flat')}</span><input list="flat-names" value={oneFlat} onChange={(e) => setOneFlat(e.target.value)} maxLength={20} /></label>
        <datalist id="flat-names">{flatNames.map((n) => <option key={n} value={n} />)}</datalist>
        <label className="field"><span>{tr('What is it for?')}</span><input value={oneTitle} onChange={(e) => setOneTitle(e.target.value)} maxLength={80} placeholder={tr('Late fee, repair, parking…')} /></label>
        <label className="field"><span>{tr('Charge amount (₹)')}</span><input inputMode="numeric" value={oneAmount} onChange={(e) => setOneAmount(e.target.value.replace(/[^0-9]/g, ''))} maxLength={8} /></label>
        <label className="field"><span>{tr('Charge due date')}</span><input type="date" value={oneDue} onChange={(e) => setOneDue(e.target.value)} /></label>
        {oneErr && <p role="alert" className="form-error">{oneErr}</p>}
        <button type="submit" className="btn">{tr('Add charge')}</button>
      </form>

      <FundForm me={me} flatNames={flatNames} list={list} run={run} />
      <ReceiptDetailsForm me={me} run={run} />

      <section className="card" aria-labelledby="all-h">
        <h2 id="all-h">{tr('All bills')}</h2>
        <div className="pills" role="group" aria-label={tr('Bill filter')}>
          {([['all', 'All'], ['due', 'Due'], ['overdue', 'Overdue'], ['awaiting', 'Waiting to confirm'], ['paid', 'Paid']] as const).map(([k, l]) => <button key={k} type="button" className="pill" aria-pressed={filter === k} onClick={() => setFilter(k)}>{l}</button>)}
        </div>
        <label className="field"><span>{tr('Search flat or charge')}</span><input type="search" value={q} onChange={(e) => setQ(e.target.value)} /></label>
        {shown.length === 0 && <p className="muted">{tr('No bill matches.')}</p>}
        <ul className="plain-list">
          {shown.map((i) => (
            <li key={i.id} className="bill-row" aria-label={tr('Invoice {flat} {title} {v3}', { flat: i.flat, title: i.title, v3: periodLabel(i.period) })}>
              <div className="row"><strong>{tr('Flat')} {i.flat}</strong><StateChip i={i} today={today} /></div>
              <span className="small">{i.title} · {periodLabel(i.period)} · {rupees(i.amount)} {tr('· due')} {dateLabel(i.dueDate)}</span>
              {i.reference && <span className="small muted">{tr('Reference')} <code>{i.reference}</code></span>}
              {i.status === 'paid' && <ReceiptButtons me={me} inv={i} all={list} />}
              <div className="chips">
                {i.status === 'due' && <button type="button" className="btn" onClick={() => void run(() => markPaid(me, i), `Flat ${i.flat} marked paid.`)}>{tr('Mark paid')}</button>}
                {i.status === 'paid' && <button type="button" className="btn ghost" onClick={() => void run(() => markUnpaid(me, i), `Flat ${i.flat} set back to unpaid.`)}>{tr('Undo paid')}</button>}
                {i.status === 'due' && <button type="button" className="btn ghost" onClick={() => void run(() => removeInvoice(me, i), 'Bill removed.')}>{tr('Remove')}</button>}
              </div>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
