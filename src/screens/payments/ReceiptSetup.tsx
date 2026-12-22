import { useEffect, useState, type FormEvent } from 'react';
import type { Profile } from '../../auth/types';
import { useT } from '../../i18n/I18nProvider';
import { createBills, saveReceiptDetails, watchReceiptDetails } from '../../payments/service';
import { isPeriod, planFund, periodLabel, periodOf, rupees, type Invoice, type ReceiptDetails } from '../../payments/types';

type Run = (fn: () => Promise<void>, ok?: string) => Promise<void>;
const EMPTY: ReceiptDetails = { address: '', regNo: '', signerName: '', signerRole: '' };

/** Address, registration number and signer printed on every receipt. */
export function ReceiptDetailsForm({ me, run }: { me: Profile; run: Run }) {
  const t = useT();
  const [d, setD] = useState<ReceiptDetails>(EMPTY);
  const [typed, setTyped] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => watchReceiptDetails(me, (v) => { if (v && !typed) setD(v); }, () => undefined), [me.uid, typed]);
  const set = (k: keyof ReceiptDetails, v: string) => { setTyped(true); setD((o) => ({ ...o, [k]: v })); };
  const save = (e: FormEvent) => {
    e.preventDefault();
    const bad = d.address.trim().length > 160 ? 'The address is too long.' : '';
    setErr(bad);
    if (!bad) void run(() => saveReceiptDetails(me, d), t('Receipt details saved.'));
  };
  return (
    <form className="card" onSubmit={save} aria-label={t('Receipt details')}>
      <h2>{t('Receipt details')}</h2>
      <p className="muted small">{t('Printed on every receipt. The accountant or admin can change them.')}</p>
      <label className="field"><span>{t('Society address')}</span><input value={d.address} maxLength={160} onChange={(e) => set('address', e.target.value)} /></label>
      <label className="field"><span>{t('Registration number (optional)')}</span><input value={d.regNo} maxLength={40} onChange={(e) => set('regNo', e.target.value)} /></label>
      <label className="field"><span>{t('Signed by (name)')}</span><input value={d.signerName} maxLength={60} onChange={(e) => set('signerName', e.target.value)} /></label>
      <label className="field"><span>{t('Role, for example Treasurer')}</span><input value={d.signerRole} maxLength={40} onChange={(e) => set('signerRole', e.target.value)} /></label>
      {err && <p role="alert" className="form-error">{err}</p>}
      <button type="submit" className="btn">{t('Save receipt details')}</button>
    </form>
  );
}

/** One fund bill for every flat: drainage, festival, repair work and so on. */
export function FundForm({ me, flatNames, list, run }: { me: Profile; flatNames: string[]; list: Invoice[]; run: Run }) {
  const t = useT();
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [due, setDue] = useState(`${periodOf()}-10`);
  const [err, setErr] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const title = name.trim();
    const bad = !title ? 'Say which fund it is.' : title.length > 80 ? 'The fund name is too long.' : !(Number.isInteger(Number(amount)) && Number(amount) >= 1 && Number(amount) <= 10_000_000) ? 'Enter the amount in whole rupees.' : !/^\d{4}-\d{2}-\d{2}$/.test(due) ? 'Choose the due date.' : flatNames.length === 0 ? 'Add the flats first (Society directory > Manage).' : '';
    setErr(bad);
    if (bad) return;
    const period = due.slice(0, 7);
    const plan = planFund(flatNames, list, title, period, Number(amount), due);
    if (!isPeriod(period) || plan.bills.length === 0) { setErr(`Every flat already has ${title} for ${periodLabel(period)}.`); return; }
    void run(async () => { await createBills(me, plan.bills); setName(''); setAmount(''); }, `${plan.bills.length} ${title} bill${plan.bills.length === 1 ? '' : 's'} of ${rupees(Number(amount))} created${plan.skipped ? `. ${plan.skipped} flat${plan.skipped === 1 ? ' already had' : 's already had'} it.` : '.'}`);
  };
  return (
    <form className="card" onSubmit={submit} aria-label={t('Fund for every flat')}>
      <h2>{t('Fund for every flat')}</h2>
      <p className="muted small">{t('Money every flat pays for something the society decided, such as drainage, festival or repair work. One bill per flat; a flat that already has the same fund for that month is skipped.')}</p>
      <label className="field"><span>{t('Fund name')}</span><input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder={t('Drainage fund, festival fund, repair fund…')} /></label>
      <label className="field"><span>{t('Fund amount per flat (₹)')}</span><input inputMode="numeric" value={amount} maxLength={8} onChange={(e) => setAmount(e.target.value.replace(/[^0-9]/g, ''))} /></label>
      <label className="field"><span>{t('Fund due date')}</span><input type="date" value={due} onChange={(e) => setDue(e.target.value)} /></label>
      {err && <p role="alert" className="form-error">{err}</p>}
      <button type="submit" className="btn">{t('Create fund bills')}</button>
    </form>
  );
}
