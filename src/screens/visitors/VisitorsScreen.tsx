import { useT } from '../../i18n/I18nProvider';
import QRCode from 'qrcode';
import { calendarUrlMs } from '../../google/calendar';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type { Profile } from '../../auth/types';
import { formatWhen } from '../../data/types';
import { cancelPass, createPass, findPass, recordDenied, recordEntry, recordExit, watchLog, watchPasses } from '../../visitors/service';
import { STATUS_TEXT, checkNewPass, encodePassCode, entryDecision, parsePassCode, passStatus, sharePassText, validityLeft, type LogRow, type Pass, type PassStatus } from '../../visitors/types';
import { useMe } from '../complaints/shared';
import { QrScanner } from './QrScanner';

const when = (ms: number) => formatWhen(new Date(ms));
const toInput = (ms: number) => { const d = new Date(ms - new Date(ms).getTimezoneOffset() * 60000); return d.toISOString().slice(0, 16); };
const TONE: Record<PassStatus, string> = { valid: 'ok', upcoming: 'warn', expired: 'bad', used: 'bad', cancelled: 'bad' };

function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 15000); return () => clearInterval(t); }, []);
  return now;
}

function LogList({ rows, empty }: { rows: LogRow[] | null; empty: string }) {
  const tr = useT();
  return (
    <>
      {rows === null && <p className="muted">{tr('Loading…')}</p>}
      {rows && rows.length === 0 && <p className="muted">{empty}</p>}
      <ul className="plain-list">
        {rows?.map((r) => (
          <li key={r.id}>
            <strong>{r.visitorName}</strong> <span className={`chip ${r.result === 'denied' ? 'bad' : r.result === 'entry' ? 'ok' : ''}`}>{r.result === 'entry' ? tr('Entered') : r.result === 'exit' ? tr('Left') : tr('Refused')}</span><br />
            <span className="muted small">{r.flat ? `Flat ${r.flat} · ` : ''}{when(r.at)} {tr('· by')} {r.guardName}{r.reason ? ` · ${r.reason}` : ''}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

/** The gate pass: QR, short code, time left, who it is for, and Copy / Share. The QR holds only a random id. */
function QrCard({ societyId, p }: { societyId: string; p: Pass }) {
  const tr = useT();
  const [url, setUrl] = useState('');
  const [note, setNote] = useState('');
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { void QRCode.toDataURL(encodePassCode(societyId, p.id), { margin: 2, width: 240, errorCorrectionLevel: 'M' }).then(setUrl); }, [societyId, p.id]);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const left = validityLeft(p, now);
  // The calendar event holds the visitor and flat only: the pass code stays out of Google.
  const calUrl = calendarUrlMs({ title: `Visitor: ${p.visitorName}`, details: `Visitor pass for flat ${p.flat}${p.purpose ? `, ${p.purpose}` : ''}. Made in the Nexus AI app.`, startMs: p.validFrom, endMs: p.validUntil });
  const copy = async () => { try { await navigator.clipboard.writeText(encodePassCode(societyId, p.id)); setNote(tr('Code copied.')); } catch { setNote(tr('Could not copy. Select the code and copy it by hand.')); } };
  const share = async () => { try { await navigator.share({ title: 'Visitor pass', text: sharePassText(societyId, p) }); } catch { /* the person closed the share sheet */ } };
  return (
    <div className="pass-card" aria-label={tr('Gate pass for {visitorName}', { visitorName: p.visitorName })}>
      <div className="row"><strong>{tr('Community gate pass')}</strong><span className="chip">{p.maxEntries > 1 ? `Repeat · ${p.maxEntries} entries` : tr('Single entry')}</span></div>
      <p className="muted small">{tr('Valid:')} {when(p.validFrom)} {tr('to')} {when(p.validUntil)}</p>
      <div className="qr">
        {url && <img src={url} alt={tr('QR code for {visitorName}\'s pass', { visitorName: p.visitorName })} width={240} height={240} />}
        <code className="pass-code">{p.id}</code>
        <p className="muted small">{tr('Show this to the guard. The guard can also type the code.')}</p>
      </div>
      <div className="validity" aria-label={tr('Pass validity')}>
        <div className="row"><span className="small">{tr('Validity window')}</span><span className="chip ok">{left ? left.text : tr('Not valid yet')}</span></div>
        <div className="bar" role="presentation"><div className="bar-fill" style={{ width: `${Math.round((left?.used ?? 0) * 100)}%` }} /></div>
        <div className="row small muted"><span>{tr('From')} {new Date(p.validFrom).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}</span><span>{tr('Until')} {new Date(p.validUntil).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}</span></div>
      </div>
      <dl className="pass-facts">
        <div><dt>{tr('Visitor')}</dt><dd>{p.visitorName}</dd></div>
        <div><dt>{tr('Destination flat')}</dt><dd>{p.flat}</dd></div>
        {p.visitorPhone && <div><dt>{tr('Phone')}</dt><dd>{p.visitorPhone}</dd></div>}
      </dl>
      <div className="chips">
        <button type="button" className="btn ghost" onClick={() => void copy()}>{tr('Copy code')}</button>
        {typeof navigator !== 'undefined' && 'share' in navigator && <button type="button" className="btn" onClick={() => void share()}>{tr('Share')}</button>}
        {calUrl && <a className="btn ghost" href={calUrl} target="_blank" rel="noopener noreferrer" aria-label={tr('Add visit of {visitorName} to Google Calendar', { visitorName: p.visitorName })}>{tr('Add to Google Calendar')}</a>}
      </div>
      {note && <p role="status" className="muted small">{note}</p>}
    </div>
  );
}

function ResidentPasses({ me }: { me: Profile }) {
  const tr = useT();
  const now = useNow();
  const [passes, setPasses] = useState<Pass[] | null>(null);
  const [log, setLog] = useState<LogRow[] | null>(null);
  const [name, setName] = useState('');
  const [purpose, setPurpose] = useState('');
  const [phone, setPhone] = useState('');
  const [from, setFrom] = useState(() => toInput(Date.now()));
  const [until, setUntil] = useState(() => toInput(Date.now() + 4 * 3600_000));
  const [repeat, setRepeat] = useState(false);
  const [entries, setEntries] = useState('10');
  const [shown, setShown] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  useEffect(() => {
    const a = watchPasses(me, setPasses, () => setPasses([]));
    const b = watchLog(me, setLog, () => setLog([]));
    return () => { a(); b(); };
  }, [me.uid]);

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setErr(''); setMsg('');
    const input = { visitorName: name, phone, purpose, from: new Date(from).getTime(), until: new Date(until).getTime(), entries: repeat ? Number(entries) : 1 };
    const problem = checkNewPass(input, Date.now());
    if (problem) return setErr(problem);
    try {
      const id = await createPass(me, input);
      setName(''); setPhone(''); setPurpose(''); setShown(id); setMsg(tr('Pass created for {v1}. Show the QR below at the gate.', { v1: input.visitorName.trim() }));
    } catch { setErr(tr('Could not create the pass. Check your connection and try again.')); }
  };
  const cancel = async (p: Pass) => { setErr(''); try { await cancelPass(me, p); setMsg(tr('Pass for {visitorName} cancelled.', { visitorName: p.visitorName })); } catch { setErr(tr('Could not cancel. Try again.')); } };

  return (
    <>
      <h1>{tr('Visitor passes')}</h1>
      {err && <p role="alert" className="form-error">{err}</p>}
      {msg && <p role="status" className="muted">{msg}</p>}
      <form className="card" onSubmit={submit} aria-labelledby="newp-h">
        <h2 id="newp-h">{tr('New pass')}</h2>
        <label className="field"><span>{tr('Visitor name')}</span><input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} /></label>
        <label className="field"><span>{tr('Visitor phone (optional)')}</span><input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" maxLength={20} placeholder={tr('Only the guard and admin can see it')} /></label>
        <label className="field"><span>{tr('Purpose (optional)')}</span><input value={purpose} onChange={(e) => setPurpose(e.target.value)} maxLength={80} placeholder={tr('Dinner, delivery, tutor…')} /></label>
        <label className="field"><span>{tr('Valid from')}</span><input type="datetime-local" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="field"><span>{tr('Valid until')}</span><input type="datetime-local" value={until} onChange={(e) => setUntil(e.target.value)} /></label>
        <label className="check"><input type="checkbox" checked={repeat} onChange={(e) => setRepeat(e.target.checked)} /> {tr('Repeat visitor (maid, driver, tutor)')}</label>
        {repeat && <label className="field"><span>{tr('Number of entries allowed')}</span><input value={entries} onChange={(e) => setEntries(e.target.value)} inputMode="numeric" /></label>}
        <p className="muted small">{repeat ? tr('Works many times until the end time, up to the entries you set.') : tr('Works for one entry inside this time window.')} {tr('You can cancel it any time before it is used.')}</p>
        <button type="submit" className="btn">{tr('Create pass')}</button>
      </form>

      <section className="card" aria-labelledby="mine-h">
        <h2 id="mine-h">{tr('My passes')}</h2>
        {passes === null && <p className="muted">{tr('Loading…')}</p>}
        {passes && passes.length === 0 && <p className="muted">{tr('No passes yet.')}</p>}
        <ul className="plain-list">
          {passes?.map((p) => {
            const s = passStatus(p, now);
            return (
              <li key={p.id} aria-label={tr('Pass for {visitorName}', { visitorName: p.visitorName })}>
                <div className="row"><strong>{p.visitorName}</strong><span className={`chip ${TONE[s]}`}>{STATUS_TEXT[s]}</span></div>
                <span className="muted small">{p.purpose ? `${p.purpose} · ` : ''}{when(p.validFrom)} {tr('to')} {when(p.validUntil)} · {p.entries} {tr('of')} {p.maxEntries} {p.maxEntries === 1 ? tr('entry') : tr('entries')} {tr('used')}</span>
                {(s === 'valid' || s === 'upcoming') && (
                  <div className="chips">
                    <button type="button" className="btn ghost" onClick={() => setShown(shown === p.id ? null : p.id)}>{shown === p.id ? tr('Hide QR') : tr('Show QR')}</button>
                    <button type="button" className="btn ghost" onClick={() => void cancel(p)}>{tr('Cancel pass')}</button>
                  </div>
                )}
                {shown === p.id && <QrCard societyId={me.societyId} p={p} />}
              </li>
            );
          })}
        </ul>
      </section>

      <section className="card" aria-labelledby="vis-h">
        <h2 id="vis-h">{tr('Recent visits')}</h2>
        <LogList rows={log} empty="No visits recorded yet." />
      </section>
    </>
  );
}

function GuardDesk({ me }: { me: Profile }) {
  const tr = useT();
  const now = useNow();
  const [passes, setPasses] = useState<Pass[] | null>(null);
  const [log, setLog] = useState<LogRow[] | null>(null);
  const [code, setCode] = useState('');
  const [result, setResult] = useState<{ pass: Pass | null; passId: string; reason: string; ok: boolean } | null>(null);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const byId = useMemo(() => new Map((passes ?? []).map((p) => [p.id, p])), [passes]);
  useEffect(() => {
    const a = watchPasses(me, setPasses, () => setPasses([]));
    const b = watchLog(me, setLog, () => setLog([]));
    return () => { a(); b(); };
  }, [me.uid]);

  const check = async (text: string) => {
    setErr(''); setMsg('');
    const parsed = parsePassCode(text, me.societyId);
    if (!parsed) { setResult({ pass: null, passId: '', reason: 'Not a Nexus AI pass code', ok: false }); return; }
    if (parsed.societyId !== me.societyId) {
      setResult({ pass: null, passId: parsed.passId, reason: 'This pass is for another society', ok: false });
      void recordDenied(me, null, parsed.passId, 'Another society').catch(() => undefined);
      return;
    }
    const pass = byId.get(parsed.passId) ?? (await findPass(me.societyId, parsed.passId));
    const d = entryDecision(pass, Date.now());
    const reason = d.ok ? '' : !pass && typeof navigator !== 'undefined' && navigator.onLine === false ? 'Pass not found (you are offline, it may not have loaded)' : d.reason;
    setResult({ pass, passId: parsed.passId, reason, ok: d.ok });
    if (!d.ok) void recordDenied(me, pass, parsed.passId, reason).catch(() => undefined); // refusals are logged automatically
  };
  const act = async (fn: () => Promise<void>, ok: string) => { setErr(''); try { await fn(); setMsg(ok); setResult(null); setCode(''); } catch { setErr(tr('Could not save. Check your connection and try again.')); } };
  const p = result?.pass ?? null;

  return (
    <>
      <h1>{tr('Visitors')}</h1>
      {err && <p role="alert" className="form-error">{err}</p>}
      {msg && <p role="status" className="muted">{msg}</p>}
      <section className="card" aria-labelledby="scan-h">
        <h2 id="scan-h">{tr('Check a visitor pass')}</h2>
        <QrScanner onCode={(t) => void check(t)} />
        <form onSubmit={(e) => { e.preventDefault(); void check(code); }} className="stack">
          <label className="field"><span>{tr('Or type the pass code')}</span><input value={code} onChange={(e) => setCode(e.target.value)} autoCapitalize="off" autoCorrect="off" spellCheck={false} /></label>
          <button type="submit" className="btn ghost">{tr('Check code')}</button>
        </form>
      </section>

      {result && (
        <section className={`card verdict ${result.ok ? 'verdict-ok' : 'verdict-bad'}`} aria-label={tr('Pass result')} role="status">
          <h2>{result.ok ? tr('Valid pass') : tr('Do not allow')}</h2>
          {p && <p><strong>{p.visitorName}</strong> {tr('· Flat')} {p.flat}{p.visitorPhone ? ` · ${p.visitorPhone}` : ''}<br /><span className="muted small">{p.purpose ? `${p.purpose} · ` : ''}{when(p.validFrom)} {tr('to')} {when(p.validUntil)} · {p.entries} {tr('of')} {p.maxEntries} {tr('used ·')} {STATUS_TEXT[passStatus(p, now)]}</span></p>}
          {!result.ok && <p className="form-error">{result.reason}{tr('. This refusal was logged.')}</p>}
          <div className="chips">
            {result.ok && p && <button type="button" className="btn" onClick={() => void act(() => recordEntry(me, p), `Entry recorded for ${p.visitorName}.`)}>{tr('Allow entry')}</button>}
            {p && p.entries > 0 && <button type="button" className="btn ghost" onClick={() => void act(() => recordExit(me, p), `Exit recorded for ${p.visitorName}.`)}>{tr('Record exit')}</button>}
            <button type="button" className="btn ghost" onClick={() => setResult(null)}>{tr('Clear')}</button>
          </div>
        </section>
      )}

      <section className="card" aria-labelledby="log-h">
        <h2 id="log-h">{tr('Today\'s log')}</h2>
        <LogList rows={log} empty="Nothing recorded yet." />
      </section>
    </>
  );
}

function AdminView({ me }: { me: Profile }) {
  const tr = useT();
  const now = useNow();
  const [passes, setPasses] = useState<Pass[] | null>(null);
  const [log, setLog] = useState<LogRow[] | null>(null);
  useEffect(() => {
    const a = watchPasses(me, setPasses, () => setPasses([]));
    const b = watchLog(me, setLog, () => setLog([]));
    return () => { a(); b(); };
  }, [me.uid]);
  const active = passes?.filter((p) => ['valid', 'upcoming'].includes(passStatus(p, now))) ?? [];
  return (
    <>
      <h1>{tr('Visitor log')}</h1>
      <section className="card" aria-labelledby="act-h">
        <h2 id="act-h">{tr('Active passes (')}{active.length})</h2>
        {passes === null && <p className="muted">{tr('Loading…')}</p>}
        {passes && active.length === 0 && <p className="muted">{tr('No active passes.')}</p>}
        <ul className="plain-list">{active.map((p) => <li key={p.id}><strong>{p.visitorName}</strong> {tr('· Flat')} {p.flat}<br /><span className="muted small">{when(p.validFrom)} {tr('to')} {when(p.validUntil)} · {p.entries} {tr('of')} {p.maxEntries} {tr('used')}</span></li>)}</ul>
      </section>
      <section className="card" aria-labelledby="alog-h">
        <h2 id="alog-h">{tr('Recent visits')}</h2>
        <LogList rows={log} empty="No visits recorded yet." />
      </section>
    </>
  );
}

export function VisitorsScreen() {
  const tr = useT();
  const me = useMe();
  if (!me) return null;
  if (me.role === 'resident') return <ResidentPasses me={me} />;
  if (me.role === 'guard') return <GuardDesk me={me} />;
  if (me.role === 'societyAdmin') return <AdminView me={me} />;
  return <><h1>{tr('Visitors')}</h1><p className="muted">{tr('Visitor passes are for residents, the guard and the society admin.')}</p></>;
}
