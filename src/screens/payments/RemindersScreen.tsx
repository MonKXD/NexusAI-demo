import { useEffect, useMemo, useState } from 'react';
import type { Profile } from '../../auth/types';
import { remindedLabel, reminderNotice, reminderRows, reminderText, residentsOfFlat, type ReminderRow } from '../../payments/reminders';
import { sendReminder, watchInvoices, watchPaymentSettings, watchReminderLog } from '../../payments/service';
import { dateLabel, rupees, todayStr, type Invoice, type PaymentSettings } from '../../payments/types';
import { watchDirectory } from '../../society/service';
import type { DirEntry } from '../../society/types';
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
  const [list, setList] = useState<Invoice[] | null>(null);
  const [dir, setDir] = useState<DirEntry[] | null>(null);
  const [settings, setSettings] = useState<PaymentSettings | null>(null);
  const [done, setDone] = useState<Record<string, Result>>({});
  const [copied, setCopied] = useState('');
  const [log, setLog] = useState<Map<string, number>>(new Map());
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const blocked = busy || dir === null;
  const today = todayStr();
  useEffect(() => watchInvoices(me, setList, () => setList([])), [me.uid]);
  useEffect(() => watchDirectory(me, setDir, () => setDir([])), [me.uid]);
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
  const copy = async (row: ReminderRow) => {
    const text = reminderText(row, settings?.payeeName ?? '');
    try { await navigator.clipboard.writeText(text); setCopied(row.flat); } catch { setCopied(''); window.prompt('Copy this message:', text); }
  };

  return (
    <>
      <h1>Reminders</h1>
      <p className="muted small">Flats with overdue bills, or bills due in the next 3 days. A notice appears in the resident’s Alerts, and only while their app is open (there are no push notifications). Each resident gets at most one notice a day. Nothing is sent to WhatsApp, SMS or email: copy the message and send it yourself.</p>
      {list === null && <p className="muted">Loading…</p>}
      {list && rows.length === 0 && <p className="muted">Nobody needs a reminder right now. Bills where the resident has already sent a payment reference are left out: confirm those in Dues.</p>}
      {rows.length > 0 && (
        <div className="chips">
          <button type="button" className="btn" disabled={blocked || chosen.length === 0} onClick={() => void sendMany(chosen)}>Send notice to ticked ({chosen.length})</button>
          <button type="button" className="btn ghost" disabled={blocked} onClick={() => void sendMany(rows)}>Send to all {rows.length}</button>
          <button type="button" className="btn ghost" onClick={() => setPicked(picked.size === rows.length ? new Set() : new Set(rows.map((r) => r.flat)))}>{picked.size === rows.length ? 'Untick all' : 'Tick all'}</button>
        </div>
      )}
      <ul className="plain-list" aria-label="Flats to remind">
        {rows.map((r) => (
          <li key={r.flat} className="card stack">
            <div className="row-between">
              <label className="check"><input type="checkbox" checked={picked.has(r.flat)} onChange={() => toggle(r.flat)} aria-label={`Tick flat ${r.flat}`} /> <strong>Flat {r.flat}</strong></label>
              <span className={`chip ${r.overdueTotal > 0 ? 'bad' : 'warn'}`}>{r.overdueTotal > 0 ? 'Overdue' : 'Due soon'} · {rupees(r.total)}</span>
            </div>
            <ul className="small">
              {r.items.map((i) => (
                <li key={i.invoice.id}>{i.invoice.title} {i.invoice.period} · {rupees(i.invoice.amount)} · {i.state === 'overdue' ? `${i.daysLate} ${i.daysLate === 1 ? 'day' : 'days'} late (due ${dateLabel(i.invoice.dueDate)})` : `due ${dateLabel(i.invoice.dueDate)}`}</li>
              ))}
            </ul>
            <div className="chips">
              <button type="button" className="btn" disabled={blocked} onClick={() => void sendOne(r)} aria-label={`Send notice to flat ${r.flat}`}>Send notice</button>
              <button type="button" className="btn ghost" onClick={() => void copy(r)} aria-label={`Copy message for flat ${r.flat}`}>{copied === r.flat ? 'Copied' : 'Copy message'}</button>
            </div>
            <p className="muted small">{remindedLabel(log.get(r.flat), Date.now())}</p>
            {done[r.flat] && <p role="status" className="muted small">{RESULT_TEXT[done[r.flat]]}</p>}
          </li>
        ))}
      </ul>
    </>
  );
}
