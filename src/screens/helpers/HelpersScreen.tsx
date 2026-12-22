import { useEffect, useMemo, useState } from 'react';
import type { Profile } from '../../auth/types';
import { useT } from '../../i18n/I18nProvider';
import { createHelper, findHelper, logMove, setHelperActive, watchHelperLog, watchHelpers } from '../../helpers/service';
import { KINDS, KIND_LABEL, checkHelper, cleanCode, daysThisMonth, entryDecision, isCode, lastMove, spaced, type Helper, type HelperRow, type Kind } from '../../helpers/types';
import { formatWhen } from '../../data/types';
import { useMe } from '../complaints/shared';
import { AttendanceCard } from './AttendanceCard';
import { GuardPhoto, PhotoEditor, useHelperPhotos } from './HelperPhoto';

export function HelpersScreen() {
  const me = useMe();
  if (!me) return null;
  return <Inner me={me} />;
}

const when = (ms: number) => formatWhen(new Date(ms));

function Inner({ me }: { me: Profile }) {
  const t = useT();
  const [helpers, setHelpers] = useState<Helper[] | null>(null);
  const [log, setLog] = useState<HelperRow[]>([]);
  useEffect(() => watchHelpers(me, setHelpers, () => setHelpers([])), [me.uid, me.societyId]);
  useEffect(() => watchHelperLog(me, setLog, () => setLog([])), [me.uid, me.societyId]);
  return (
    <div className="stack">
      <h1>{t('Helpers')}</h1>
      {me.role === 'guard' && <GuardDesk me={me} log={log} />}
      {me.role === 'resident' && <Mine me={me} helpers={helpers} log={log} />}
      {me.role === 'societyAdmin' && <All helpers={helpers} />}
      <Recent log={log} title={me.role === 'resident' ? t('Recent visits') : t('Recent gate entries')} showFlat={me.role !== 'resident'} />
    </div>
  );
}

function GuardDesk({ me, log }: { me: Profile; log: HelperRow[] }) {
  const t = useT();
  const [text, setText] = useState('');
  const [found, setFound] = useState<{ h: Helper | null; code: string } | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const last = found?.h ? lastMove(log, found.h.id) : null;
  const look = async () => {
    setMsg('');
    const code = cleanCode(text);
    if (!isCode(code)) { setFound(null); setMsg(t('Enter the 6-digit pass code.')); return; }
    setBusy(true);
    setFound({ h: await findHelper(me.societyId, code), code });
    setBusy(false);
  };
  const act = async (result: 'in' | 'out' | 'denied', reason = '') => {
    if (!found) return;
    setBusy(true); setMsg('');
    try {
      await logMove(me, found.h, found.code, result, reason);
      setMsg(result === 'in' ? t('Logged IN') : result === 'out' ? t('Logged OUT') : t('Refusal recorded'));
      setFound(null); setText('');
    } catch { setMsg(t('Could not save. Try again.')); } finally { setBusy(false); }
  };
  const d = found ? entryDecision(found.h) : null;
  return (
    <section className="card" aria-labelledby="hg-h">
      <h2 id="hg-h">{t('Helper at the gate')}</h2>
      <label className="field"><span>{t('Pass code')}</span>
        <input value={text} inputMode="numeric" autoComplete="off" maxLength={8} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void look(); }} placeholder="123 456" /></label>
      <button type="button" className="btn" disabled={busy} onClick={look}>{t('Check code')}</button>
      {found && d && (
        <div role="status" className="helper-result">
          {found.h && <GuardPhoto societyId={me.societyId} code={found.code} name={found.h.name} />}
          {found.h ? <p><strong>{found.h.name}</strong> · {t(KIND_LABEL[found.h.kind])} · {t('Flat')} {found.h.flat}</p> : <p><strong>{t('No helper has this code.')}</strong></p>}
          {last && <p className="muted small">{t('Last')}: {last.result === 'in' ? t('IN') : t('OUT')} {when(last.at)}</p>}
          {d.ok ? (
            <div className="chips">
              <button type="button" className="btn" disabled={busy} onClick={() => act('in')}>{t('Log IN')}</button>
              <button type="button" className="btn ghost" disabled={busy} onClick={() => act('out')}>{t('Log OUT')}</button>
            </div>
          ) : (
            <>
              <p className="error"><strong>{t('Do not let in')}: {t(d.reason)}</strong></p>
              <button type="button" className="btn ghost" disabled={busy} onClick={() => act('denied', d.reason)}>{t('Record this refusal')}</button>
            </>
          )}
        </div>
      )}
      {msg && <p role="status" className="muted">{msg}</p>}
      <p className="muted small">{t('Check the face and name against the helper before logging them in. A pass code alone is not proof of who is at the gate.')}</p>
    </section>
  );
}

function Mine({ me, helpers, log }: { me: Profile; helpers: Helper[] | null; log: HelperRow[] }) {
  const t = useT();
  const [name, setName] = useState('');
  const [kind, setKind] = useState<Kind>('maid');
  const [phone, setPhone] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const now = Date.now();
  const photos = useHelperPhotos(me);
  const add = async () => {
    const bad = checkHelper(name, phone);
    if (bad) { setErr(t(bad)); return; }
    setBusy(true); setErr('');
    try { await createHelper(me, { name, kind, phone }); setName(''); setPhone(''); } catch (e) { setErr(t((e as Error).message || 'Could not make a pass code. Try again.')); } finally { setBusy(false); }
  };
  return (
    <>
      <section className="card" aria-labelledby="hm-h">
        <h2 id="hm-h">{t('My helpers')}</h2>
        {helpers === null && <p className="muted">{t('Loading…')}</p>}
        {helpers?.length === 0 && <p className="muted">{t('No helpers yet. Add one below to get a pass code.')}</p>}
        <ul className="plain-list helper-list">
          {helpers?.map((h) => {
            const last = lastMove(log, h.id);
            return (
              <li key={h.id} className="helper-card">
                <div className="row"><strong>{h.name}</strong><span className={`chip ${h.active ? '' : 'warn'}`}>{h.active ? t('Active') : t('Stopped')}</span></div>
                <p className="muted small">{t(KIND_LABEL[h.kind])}{h.phone ? ` · ${h.phone}` : ''}</p>
                <p>{t('Pass code')}: <strong className="helper-code" aria-label={`${t('Pass code')} ${h.code.split('').join(' ')}`}>{spaced(h.code)}</strong></p>
                <p className="muted small">{t('Days present this month')}: <strong>{daysThisMonth(log, h.id, now)}</strong>{last ? ` · ${t('Last')}: ${last.result === 'in' ? t('IN') : t('OUT')} ${when(last.at)}` : ''}</p>
                <PhotoEditor me={me} helper={h} photo={photos?.[h.id]} />
                <button type="button" className="btn ghost" aria-label={`${h.active ? t('Stop') : t('Resume')} ${h.name}`} onClick={() => void setHelperActive(me, h, !h.active)}>{h.active ? t('Stop this pass') : t('Resume')}</button>
              </li>
            );
          })}
        </ul>
        <p className="muted small">{t('Give the code to your helper. The guard types it at the gate to log them in and out, and you get a notice when they arrive. Stop a pass if the code is lost or the helper leaves.')}</p>
      </section>
      <AttendanceCard me={me} helpers={helpers} />
      <section className="card" aria-labelledby="ha-h">
        <h2 id="ha-h">{t('Add a helper')}</h2>
        <label className="field"><span>{t('Name')}</span><input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} /></label>
        <label className="field"><span>{t('Type')}</span>
          <select value={kind} onChange={(e) => setKind(e.target.value as Kind)}>{KINDS.map((k) => <option key={k} value={k}>{t(KIND_LABEL[k])}</option>)}</select></label>
        <label className="field"><span>{t('Phone (optional)')}</span><input value={phone} maxLength={20} inputMode="tel" onChange={(e) => setPhone(e.target.value)} /></label>
        <button type="button" className="btn" disabled={busy} onClick={add}>{t('Add and get code')}</button>
        {err && <p role="alert" className="error">{err}</p>}
      </section>
    </>
  );
}

function All({ helpers }: { helpers: Helper[] | null }) {
  const t = useT();
  const byFlat = useMemo(() => [...(helpers ?? [])].sort((a, b) => a.flat.localeCompare(b.flat, undefined, { numeric: true }) || a.name.localeCompare(b.name)), [helpers]);
  return (
    <section className="card" aria-labelledby="hall-h">
      <h2 id="hall-h">{t('All registered helpers')}</h2>
      {helpers === null && <p className="muted">{t('Loading…')}</p>}
      {helpers?.length === 0 && <p className="muted">{t('No helpers are registered yet.')}</p>}
      <ul className="plain-list">
        {byFlat.map((h) => <li key={h.id} className="row"><span>{t('Flat')} {h.flat} · {h.name} · {t(KIND_LABEL[h.kind])}</span><span className={`chip ${h.active ? '' : 'warn'}`}>{h.active ? t('Active') : t('Stopped')}</span></li>)}
      </ul>
      <p className="muted small">{t('Pass codes are shown only to the resident who added the helper.')}</p>
    </section>
  );
}

function Recent({ log, title, showFlat }: { log: HelperRow[]; title: string; showFlat: boolean }) {
  const t = useT();
  return (
    <section className="card" aria-labelledby="hr-h">
      <h2 id="hr-h">{title}</h2>
      {log.length === 0 && <p className="muted">{t('Nothing logged yet.')}</p>}
      <ul className="plain-list">
        {log.slice(0, 20).map((r) => (
          <li key={r.id} className="row">
            <span>{r.result === 'denied' ? `${t('REFUSED')}: ${r.helperName}${r.reason ? ` (${r.reason})` : ''}` : `${r.helperName} · ${r.result === 'in' ? t('IN') : t('OUT')}`}{showFlat && r.flat ? ` · ${t('Flat')} ${r.flat}` : ''}</span>
            <span className="muted small">{when(r.at)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
