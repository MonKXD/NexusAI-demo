import { useT } from '../../i18n/I18nProvider';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type { Profile } from '../../auth/types';
import { formatWhen } from '../../data/types';
import { allowVisitorAndOpen, createGate, deleteGate, linkBoard, renameGate, sendCommand, watchGateLog, watchGates } from '../../gates/service';
import { canSend, gateStatus, type Gate, type GateLogRow } from '../../gates/types';
import { findPass, recordDenied } from '../../visitors/service';
import { entryDecision, parsePassCode, passStatus, STATUS_TEXT, type Pass } from '../../visitors/types';
import { useMe } from '../complaints/shared';
import { QrScanner } from '../visitors/QrScanner';

function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 5000); return () => clearInterval(t); }, []);
  return now;
}
const errText = (e: unknown) => {
  const c = (e as { code?: string })?.code;
  if (c === 'permission-denied') return 'You are not allowed to do that, or the gate changed. Try again.';
  if (c === 'unavailable' || c === 'failed-precondition' || /offline/i.test(String((e as Error)?.message))) return 'No connection, so the gate was NOT touched. Try again when you are online.';
  return (e as Error)?.message || 'Could not do that. Try again.';
};

function GateCard({ me, g, now, operate, admin, onDone }: { me: Profile; g: Gate; now: number; operate: boolean; admin: boolean; onDone: (m: string, e: string) => void }) {
  const tr = useT();
  const [name, setName] = useState(g.name);
  const [place, setPlace] = useState(g.location);
  const [board, setBoard] = useState(g.boardId);
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const st = gateStatus(g, now);
  const run = async (fn: () => Promise<void>, ok: string) => { setBusy(true); onDone('', ''); try { await fn(); onDone(ok, ''); } catch (e) { onDone('', errText(e)); } finally { setBusy(false); } };
  const can = operate && canSend(g, now) && !busy;
  return (
    <li className="card" aria-label={tr('Gate {name}', { name: g.name })}>
      <div className="row"><strong>{g.name}</strong><span className="chips">{g.demo && <span className="chip warn">{tr('DEMO gate')}</span>}</span></div>
      {g.location && <p className="small muted">{g.location}</p>}
      <p className={`gate-state tone-${st.tone}`} role="status" aria-label={tr('{name} status', { name: g.name })}>{st.text}</p>
      {g.demo && <p className="muted small">{tr('Nothing physical moves. Link a gate board to control a real gate.')}</p>}
      {operate && (
        <div className="chips">
          <button type="button" className="btn" disabled={!can} onClick={() => void run(() => sendCommand(me, g, 'open'), `Open command sent to ${g.name}.`)}>{tr('Open gate')}</button>
          <button type="button" className="btn ghost" disabled={!can} onClick={() => void run(() => sendCommand(me, g, 'close'), `Close command sent to ${g.name}.`)}>{tr('Close gate')}</button>
        </div>
      )}
      {admin && (
        <details className="stack">
          <summary>{tr('Manage this gate')}</summary>
          <label className="field"><span>{tr('Name')}</span><input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} /></label>
          <label className="field"><span>{tr('Place')}</span><input value={place} maxLength={60} onChange={(e) => setPlace(e.target.value)} /></label>
          <button type="button" className="btn ghost" disabled={!name.trim() || busy} onClick={() => void run(() => renameGate(me, g, name, place), 'Gate details saved.')}>{tr('Save details')}</button>
          <label className="field"><span>{tr('Gate board id (from the Devices screen; empty means DEMO)')}</span><input value={board} maxLength={128} onChange={(e) => setBoard(e.target.value)} autoCapitalize="off" spellCheck={false} /></label>
          <button type="button" className="btn ghost" disabled={busy || board.trim() === g.boardId} onClick={() => void run(() => linkBoard(me, g, board), board.trim() ? 'Board linked. The gate shows "--" until the board reports.' : 'Gate is a DEMO gate again.')}>{board.trim() ? tr('Link board') : tr('Back to DEMO')}</button>
          {!sure ? <button type="button" className="btn ghost" onClick={() => setSure(true)}>{tr('Remove gate')}</button> : <button type="button" className="btn danger" onClick={() => void run(() => deleteGate(me, g), 'Gate removed.')}>{tr('Yes, remove')} {g.name}</button>}
        </details>
      )}
    </li>
  );
}

function PassCheck({ me, gates, now, onDone }: { me: Profile; gates: Gate[]; now: number; onDone: (m: string, e: string) => void }) {
  const tr = useT();
  const [code, setCode] = useState('');
  const [result, setResult] = useState<{ pass: Pass | null; ok: boolean; reason: string } | null>(null);
  const [gateId, setGateId] = useState('');
  const [busy, setBusy] = useState(false);
  const gate = gates.find((g) => g.id === gateId) ?? gates[0] ?? null;
  const check = async (text: string) => {
    onDone('', '');
    const parsed = parsePassCode(text, me.societyId);
    if (!parsed) { setResult({ pass: null, ok: false, reason: 'Not a Nexus AI pass code' }); return; }
    if (parsed.societyId !== me.societyId) { setResult({ pass: null, ok: false, reason: 'This pass is for another society' }); void recordDenied(me, null, parsed.passId, 'Another society').catch(() => undefined); return; }
    const pass = await findPass(me.societyId, parsed.passId);
    const d = entryDecision(pass, Date.now());
    setResult({ pass, ok: d.ok, reason: d.reason });
    if (!d.ok) void recordDenied(me, pass, parsed.passId, d.reason).catch(() => undefined);
  };
  const allow = async () => {
    if (!result?.pass || !gate) return;
    setBusy(true); onDone('', '');
    try { await allowVisitorAndOpen(me, result.pass, gate); onDone(`${result.pass.visitorName} let in and ${gate.name} opened.`, ''); setResult(null); setCode(''); }
    catch (e) { onDone('', errText(e)); } finally { setBusy(false); }
  };
  const p = result?.pass ?? null;
  return (
    <section className="card" aria-labelledby="gp-h">
      <h2 id="gp-h">{tr('Let a visitor in')}</h2>
      <p className="muted small">{tr('Check the visitor\'s pass. If it is valid, one tap counts the entry, logs the visit and opens the gate.')}</p>
      <QrScanner onCode={(t) => void check(t)} />
      <form onSubmit={(e: FormEvent) => { e.preventDefault(); void check(code); }} className="stack">
        <label className="field"><span>{tr('Or type the pass code')}</span><input value={code} onChange={(e) => setCode(e.target.value)} autoCapitalize="off" autoCorrect="off" spellCheck={false} /></label>
        <button type="submit" className="btn ghost">{tr('Check code')}</button>
      </form>
      {result && (
        <div className={`verdict ${result.ok ? 'verdict-ok' : 'verdict-bad'}`} role="status" aria-label={tr('Pass result')}>
          <strong>{result.ok ? tr('Valid pass') : tr('Do not allow')}</strong>
          {p && <p>{p.visitorName} {tr('· Flat')} {p.flat}<br /><span className="muted small">{p.entries} {tr('of')} {p.maxEntries} {tr('used ·')} {STATUS_TEXT[passStatus(p, now)]}</span></p>}
          {!result.ok && <p className="form-error">{result.reason}{tr('. This refusal was logged.')}</p>}
          {result.ok && gates.length > 1 && <label className="field"><span>{tr('Which gate')}</span><select value={gate?.id ?? ''} onChange={(e) => setGateId(e.target.value)}>{gates.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select></label>}
          <div className="chips">
            {result.ok && gate && <button type="button" className="btn" disabled={busy || !canSend(gate, now)} onClick={() => void allow()}>{tr('Let in and open')} {gate.name}</button>}
            <button type="button" className="btn ghost" onClick={() => setResult(null)}>{tr('Clear')}</button>
          </div>
          {result.ok && !gate && <p className="muted small">{tr('No gate has been added yet. The admin adds gates.')}</p>}
        </div>
      )}
    </section>
  );
}

export function GateScreen() {
  const me = useMe();
  if (!me) return null;
  return <Inner me={me} />;
}

function Inner({ me }: { me: Profile }) {
  const tr = useT();
  const now = useNow();
  const admin = me.role === 'societyAdmin';
  const guard = me.role === 'guard';
  const [gates, setGates] = useState<Gate[] | null>(null);
  const [log, setLog] = useState<GateLogRow[] | null>(null);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [name, setName] = useState('');
  const [place, setPlace] = useState('');
  useEffect(() => {
    const a = watchGates(me, setGates, () => { setGates([]); setErr(tr('Could not load the gates.')); });
    const b = watchGateLog(me, setLog, () => setLog([]));
    return () => { a(); b(); };
  }, [me.uid, me.societyId]);
  const done = (m: string, e: string) => { setMsg(m); setErr(e); };
  const add = (e: FormEvent) => {
    e.preventDefault(); done('', '');
    if (!name.trim() || name.trim().length > 60) { done('', 'Give the gate a name of up to 60 letters.'); return; }
    const [n, p] = [name, place]; setName(''); setPlace('');
    createGate(me, n, p).then(() => done('Gate added as a DEMO gate.', ''), () => { setName(n); setPlace(p); done('', 'Could not add the gate. Try again.'); });
  };
  const anyDemo = useMemo(() => !!gates?.some((g) => g.demo), [gates]);
  return (
    <>
      <h1>{tr('Gate')}</h1>
      <p className="muted small">{tr('Open or close a gate and keep a log of who did it. Commands only work while you are online, so one can never run late by surprise. A real gate shows open or closed only after its board reports it.')}</p>
      {anyDemo && <p className="chip warn">{tr('DEMO: a demo gate has no hardware, nothing physical moves.')}</p>}
      {err && <p role="alert" className="form-error">{err}</p>}
      {msg && <p role="status" className="muted">{msg}</p>}
      {gates === null && <p className="muted">{tr('Loading…')}</p>}
      {gates?.length === 0 && !err && <p className="muted">{tr('No gates yet.')}{admin ? tr(' Add one below.') : tr(' The society admin adds them.')}</p>}
      <ul className="plain-list bills">{gates?.map((g) => <GateCard key={g.id} me={me} g={g} now={now} operate={admin || guard} admin={admin} onDone={done} />)}</ul>
      {guard && gates && <PassCheck me={me} gates={gates} now={now} onDone={done} />}
      {admin && (
        <form className="card" onSubmit={add} aria-label={tr('Add a gate')}>
          <h2>{tr('Add a gate')}</h2>
          <label className="field"><span>{tr('Gate name')}</span><input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder={tr('Main gate')} /></label>
          <label className="field"><span>{tr('Place (optional)')}</span><input value={place} maxLength={60} onChange={(e) => setPlace(e.target.value)} /></label>
          <button type="submit" className="btn">{tr('Add gate')}</button>
        </form>
      )}
      <section className="card" aria-labelledby="gl-h">
        <h2 id="gl-h">{tr('Gate log')}</h2>
        {log === null && <p className="muted">{tr('Loading…')}</p>}
        {log?.length === 0 && <p className="muted">{tr('Nothing yet.')}</p>}
        <ul className="plain-list" aria-label={tr('Gate log')}>
          {log?.map((r) => <li key={r.id}><strong>{r.action === 'open' ? tr('Open') : tr('Close')} · {r.gateName}</strong>{r.demo && <span className="chip warn">{tr('DEMO')}</span>}<br /><span className="muted small">{r.byName} · {formatWhen(new Date(r.at))}{r.visitorName ? ` · visitor ${r.visitorName}` : ''}</span></li>)}
        </ul>
      </section>
    </>
  );
}
