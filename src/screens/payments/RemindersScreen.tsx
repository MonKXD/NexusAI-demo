import { useT } from '../../i18n/I18nProvider';
import { useEffect, useMemo, useState } from 'react';
import type { Profile } from '../../auth/types';
import { remindedLabel, reminderNotice, reminderRows, reminderText, residentsOfFlat, type ReminderRow } from '../../payments/reminders';
import { sendReminder, watchInvoices, watchPaymentSettings, watchReminderLog } from '../../payments/service';
import { dateLabel, rupees, todayStr, type Invoice, type PaymentSettings } from '../../payments/types';
import { gmailConfigured, isEmail, requestSendToken, sendGmail } from '../../google/gmail';
import { watchContacts, watchDirectory } from '../../society/service';
import type { Contact, DirEntry } from '../../society/types';
import { useMe } from '../complaints/shared';

export function RemindersScreen() {
  const me = useMe();
  if (!me) return null;
  return <Inner me={me} />;
}

type Result = 'sent' | 'already' | 'nobody' | 'failed';
const RESULT_TEXT: Record<Result, string> = {
  sent: 'Notice sent',
  already: 'Already reminded today',
  nobody: 'No resident is listed for this flat. Copy the message instead',
  failed: 'Could not send. Try again',
};

function Inner({ me }: { me: Profile }) {
  const tr = useT();
  const [list, setList] = useState<Invoice[] | null>(null);
  const [dir, setDir] = useState<DirEntry[] | null>(null);
  const [settings, setSettings] = useState<PaymentSettings | null>(null);
  const [done, setDone] = useState<Record<string, Result>>({});
  const [copied, setCopied] = useState('');
  const [log, setLog] = useState<Map<string, number>>(new Map());
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [mailFor, setMailFor] = useState('');
  const [testMsg, setTestMsg] = useState('');
  const [mailMsg, setMailMsg] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const isAdmin = me.role === 'societyAdmin';
  const blocked = busy || dir === null;
  const today = todayStr();
  useEffect(() => watchInvoices(me, setList, () => setList([])), [me.uid]);
  useEffect(() => watchDirectory(me, setDir, () => setDir([])), [me.uid]);
  useEffect(() => (isAdmin ? watchContacts(me, setContacts, () => setContacts([])) : undefined), [me.uid, isAdmin]);
  useEffect(() => watchReminderLog(me, setLog, () => setLog(new Map())), [me.uid]);
  useEffect(() => watchPaymentSettings(me, setSettings, () => setSettings(null)), [me.uid]);
  const rows = useMemo(() => (list ? reminderRows(list, today) : []), [list, today]);

  const notify = async (row: ReminderRow): Promise<Result> => {
    const uids = residentsOfFlat(dir ?? [], row.flat);
    if (uids.length === 0) return 'nobody';
    const notice = reminderNotice(row);
    try {
      const results = await Promise.all(uids.map((u) => sendReminder(me, u, row.flat, notice)));
      return results.some(Boolean) ? 'sent' : 'already';
    } catch {
      return 'failed';
    }
  };
  const sendOne = async (row: ReminderRow) => { setBusy(true); const r = await notify(row); setDone((d) => ({ ...d, [row.flat]: r })); setBusy(false); };
  const chosen = rows.filter((r) => picked.has(r.flat));
  const sendMany = async (which: ReminderRow[]) => {
    setBusy(true);
    const next: Record<string, Result> = {};
    for (const row of which) next[row.flat] = await notify(row);
    setDone((d) => ({ ...d, ...next }));
    setBusy(false);
  };
  const toggle = (flat: string) => setPicked((p) => { const n = new Set(p); if (n.has(flat)) n.delete(flat); else n.add(flat); return n; });
  /** Residents of the flat who have a valid e-mail address (the admin may read these). */
  const emailsOf = (flat: string): string[] => {
    const ids = new Set(residentsOfFlat(dir ?? [], flat));
    return [...new Set(contacts.filter((c) => ids.has(c.uid) && isEmail(c.email)).map((c) => c.email.trim()))];
  };
  const mail = async (row: ReminderRow) => {
    const to = emailsOf(row.flat);
    setMailFor('');
    if (to.length === 0) { setMailMsg((m) => ({ ...m, [row.flat]: 'No e-mail address is saved for this flat.' })); return; }
    setBusy(true);
    try {
      const token = await requestSendToken();
      const text = reminderText(row, settings?.payeeName ?? '');
      for (const addr of to) await sendGmail(token, addr, `Payment reminder for flat ${row.flat}`, text);
      setMailMsg((m) => ({ ...m, [row.flat]: `E-mail sent to ${to.length} ${to.length === 1 ? 'person' : 'people'} from your Gmail.` }));
    } catch (e) {
      setMailMsg((m) => ({ ...m, [row.flat]: (e as Error).message || 'Could not send.' }));
    }
    setBusy(false);
  };
  const testMail = async () => {
    setBusy(true);
    try {
      const token = await requestSendToken();
      await sendGmail(token, me.email, 'Nexus AI test e-mail', 'This is a test from the Nexus AI Reminders screen. Gmail sending is set up correctly. No resident was e-mailed.');
      setTestMsg(`Test e-mail sent to ${me.email}. Check that inbox.`);
    } catch (e) { setTestMsg((e as Error).message || 'Could not send.'); }
    setBusy(false);
  };
  const copy = async (row: ReminderRow) => {
    const text = reminderText(row, settings?.payeeName ?? '');
    try { await navigator.clipboard.writeText(text); setCopied(row.flat); } catch { setCopied(''); window.prompt('Copy this message:', text); }
  };

  return (
    <>
      <h1>{tr('Reminders')}</h1>
      <p className="muted small">{tr('Flats with overdue bills, or bills due in the next 3 days. A notice appears in the resident’s Alerts, and only while their app is open (there are no push notifications). Each resident gets at most one notice a day. The app never sends WhatsApp or SMS: copy the message and send it yourself. The admin can also send e-mail from their own Gmail once it is set up.')}</p>
      {isAdmin && gmailConfigured() && (
        <section className="card" aria-label={tr('Gmail test')}>
          <p className="small">{tr('Check the Google setup first: this sends one test e-mail to your own address (')}{me.email}{tr(') and no resident.')}</p>
          <button type="button" className="btn ghost" disabled={busy} onClick={() => void testMail()}>{tr('Send me a test e-mail')}</button>
          {testMsg && <p role="status" className="muted small">{testMsg}</p>}
        </section>
      )}
      {list === null && <p className="muted">{tr('Loading…')}</p>}
      {list && rows.length === 0 && <p className="muted">{tr('Nobody needs a reminder right now. Bills where the resident has already sent a payment reference are left out: confirm those in Dues.')}</p>}
      {rows.length > 0 && (
        <div className="chips">
          <button type="button" className="btn" disabled={blocked || chosen.length === 0} onClick={() => void sendMany(chosen)}>{tr('Send notice to ticked (')}{chosen.length})</button>
          <button type="button" className="btn ghost" disabled={blocked} onClick={() => void sendMany(rows)}>{tr('Send to all')} {rows.length}</button>
          <button type="button" className="btn ghost" onClick={() => setPicked(picked.size === rows.length ? new Set() : new Set(rows.map((r) => r.flat)))}>{picked.size === rows.length ? tr('Untick all') : tr('Tick all')}</button>
        </div>
      )}
      <ul className="plain-list" aria-label={tr('Flats to remind')}>
        {rows.map((r) => (
          <li key={r.flat} className="card stack">
            <div className="row-between">
              <label className="check"><input type="checkbox" checked={picked.has(r.flat)} onChange={() => toggle(r.flat)} aria-label={tr('Tick flat {flat}', { flat: r.flat })} /> <strong>{tr('Flat')} {r.flat}</strong></label>
              <span className={`chip ${r.overdueTotal > 0 ? 'bad' : 'warn'}`}>{r.overdueTotal > 0 ? tr('Overdue') : tr('Due soon')} · {rupees(r.total)}</span>
            </div>
            <ul className="small">
              {r.items.map((i) => (
                <li key={i.invoice.id}>{i.invoice.title} {i.invoice.period} · {rupees(i.invoice.amount)} · {i.state === 'overdue' ? `${i.daysLate} ${i.daysLate === 1 ? 'day' : 'days'} late (due ${dateLabel(i.invoice.dueDate)})` : `due ${dateLabel(i.invoice.dueDate)}`}</li>
              ))}
            </ul>
            <div className="chips">
              <button type="button" className="btn" disabled={blocked} onClick={() => void sendOne(r)} aria-label={tr('Send notice to flat {flat}', { flat: r.flat })}>{tr('Send notice')}</button>
              <button type="button" className="btn ghost" onClick={() => void copy(r)} aria-label={tr('Copy message for flat {flat}', { flat: r.flat })}>{copied === r.flat ? tr('Copied') : tr('Copy message')}</button>
            </div>
            <p className="muted small">{remindedLabel(log.get(r.flat), Date.now())}</p>
            {isAdmin && (
              gmailConfigured() ? (
                mailFor === r.flat ? (
                  <div className="stack" role="group" aria-label={tr('Confirm e-mail for flat {flat}', { flat: r.flat })}>
                    <p className="small">{tr('Send')} {emailsOf(r.flat).length} {tr('real e-mail')}{emailsOf(r.flat).length === 1 ? '' : tr('s')} {tr('from your own Gmail? Google will ask you to sign in.')}</p>
                    <div className="chips"><button type="button" className="btn" disabled={busy} onClick={() => void mail(r)}>{tr('Send e-mail')}</button><button type="button" className="btn ghost" onClick={() => setMailFor('')}>{tr('Cancel')}</button></div>
                  </div>
                ) : <div className="chips"><button type="button" className="btn ghost" disabled={blocked} onClick={() => setMailFor(r.flat)} aria-label={tr('E-mail flat {flat} with Gmail', { flat: r.flat })}>{tr('E-mail with Gmail')}</button></div>
              ) : <p className="muted small">{tr('E-mail with Gmail: not set up yet (see docs/GOOGLE.md).')}</p>
            )}
            {mailMsg[r.flat] && <p role="status" className="muted small">{mailMsg[r.flat]}</p>}
            {done[r.flat] && <p role="status" className="muted small">{RESULT_TEXT[done[r.flat]]}</p>}
          </li>
        ))}
      </ul>
    </>
  );
}
