import { useEffect, useMemo, useState } from 'react';
import type { Profile } from '../../auth/types';
import { useT } from '../../i18n/I18nProvider';
import { canRunChecklists, deleteChecklist, endChecklist, reopenChecklist, setStep, startChecklist, watchChecklists } from '../../move/service';
import { canComplete, checkNew, progress, stepState, stepsOf, type AutoFacts, type Checklist, type MoveKind } from '../../move/types';
import { watchInvoices } from '../../payments/service';
import type { Invoice } from '../../payments/types';
import { watchDirectory } from '../../society/service';
import type { DirEntry } from '../../society/types';
import { formatWhen } from '../../data/types';
import { useMe } from '../complaints/shared';

export function MoveScreen() {
  const me = useMe();
  return me ? <Inner me={me} /> : null;
}

export function useChecklists(me: Profile | null) {
  const [list, setList] = useState<Checklist[] | null>(null);
  useEffect(() => { if (!me) return; return watchChecklists(me, setList, () => setList([])); }, [me?.uid, me?.societyId, me?.role]);
  return list;
}

/** What the app can see for one checklist. A resident reads their own flat's bills; the admin reads all. */
export function factsFor(c: Checklist, dir: DirEntry[] | null, inv: Invoice[] | null): AutoFacts {
  return {
    approved: dir === null ? null : !!c.personUid && dir.some((d) => d.uid === c.personUid),
    unpaid: inv === null ? null : inv.filter((i) => i.flat === c.flat && i.status === 'due').length,
  };
}

function Inner({ me }: { me: Profile }) {
  const t = useT();
  const list = useChecklists(me);
  const [dir, setDir] = useState<DirEntry[] | null>(null);
  const [inv, setInv] = useState<Invoice[] | null>(null);
  useEffect(() => watchDirectory(me, setDir, () => setDir([])), [me.uid, me.societyId]);
  useEffect(() => watchInvoices(me, setInv, () => setInv([])), [me.uid, me.societyId, me.role]);
  const admin = canRunChecklists(me);
  const open = (list ?? []).filter((c) => c.status === 'open');
  const done = (list ?? []).filter((c) => c.status === 'complete');
  return (
    <div className="stack">
      <h1>{t('Move in / move out')}</h1>
      {!admin && <p className="muted small">{t('Your society\'s admin ticks each step. This page shows how far you have got.')}</p>}
      <section className="card" aria-labelledby="mv-h">
        <h2 id="mv-h">{admin ? t('Open checklists') : t('Your checklist')}</h2>
        {list === null && <p className="muted">{t('Loading…')}</p>}
        {list && open.length === 0 && <p className="muted">{admin ? t('No open checklists. Start one below.') : t('You have no move-in or move-out checklist.')}</p>}
        <ul className="plain-list board-list">{open.map((c) => <Card key={c.id} me={me} c={c} facts={factsFor(c, dir, inv)} />)}</ul>
      </section>
      {admin && <Start me={me} dir={dir} />}
      {done.length > 0 && (
        <section className="card" aria-labelledby="mv-d">
          <h2 id="mv-d">{t('Finished')}</h2>
          <ul className="plain-list board-list">{done.map((c) => <Card key={c.id} me={me} c={c} facts={factsFor(c, dir, inv)} />)}</ul>
        </section>
      )}
    </div>
  );
}

const STATE_TEXT = { done: 'Done', auto: 'Done (by the app)', skipped: 'Skipped', todo: 'To do' } as const;

function Card({ me, c, facts }: { me: Profile; c: Checklist; facts: AutoFacts }) {
  const t = useT();
  const admin = canRunChecklists(me);
  const p = progress(c, facts);
  const [err, setErr] = useState('');
  const act = async (fn: () => Promise<void>) => { setErr(''); try { await fn(); } catch { setErr(t('Could not save. Try again.')); } };
  return (
    <li className="board-item">
      <div className="row"><strong>{c.personName}</strong><span className="chip">{c.kind === 'in' ? t('Move in') : t('Move out')} · {t('Flat')} {c.flat}</span></div>
      <p className="muted small" role="status">{p.done} {t('of')} {p.total} {t('steps done')}{c.status === 'complete' && c.completedAtMs ? ` · ${t('Finished')} ${formatWhen(new Date(c.completedAtMs))}` : ''}</p>
      <ol className="move-steps">
        {stepsOf(c).map((d) => {
          const s = stepState(c, d, facts);
          return (
            <li key={d.key} className={`move-step ${s}`}>
              <span className="move-mark" aria-hidden="true">{s === 'todo' ? '○' : s === 'skipped' ? '–' : '✓'}</span>
              <span className="move-text"><strong>{t(d.label)}</strong><span className="muted small"> · {t(STATE_TEXT[s])}</span>
                {s === 'todo' && <span className="muted small"><br />{t(d.hint)}{d.key === 'dues' && facts.unpaid ? ` ${facts.unpaid} ${t('unpaid bills')}.` : ''}</span>}</span>
              {admin && c.status === 'open' && (
                <span className="chips">
                  {s === 'todo' && <button type="button" className="btn ghost" aria-label={`${t('Tick')}: ${t(d.label)}`} onClick={() => act(() => setStep(me, c, d.key, 'tick'))}>{t('Tick')}</button>}
                  {s === 'todo' && <button type="button" className="btn ghost" aria-label={`${t('Skip')}: ${t(d.label)}`} onClick={() => act(() => setStep(me, c, d.key, 'skip'))}>{t('Skip')}</button>}
                  {(s === 'done' || s === 'skipped') && <button type="button" className="btn ghost" aria-label={`${t('Undo')}: ${t(d.label)}`} onClick={() => act(() => setStep(me, c, d.key, 'undo'))}>{t('Undo')}</button>}
                </span>
              )}
            </li>
          );
        })}
      </ol>
      {admin && (
        <div className="chips">
          {c.status === 'open' && <button type="button" className="btn" disabled={!canComplete(c, facts)} aria-label={`${t('End checklist')}: ${c.personName}`} onClick={() => act(() => endChecklist(me, c))}>{t('End checklist')}</button>}
          {c.status === 'complete' && <button type="button" className="btn ghost" aria-label={`${t('Reopen')}: ${c.personName}`} onClick={() => act(() => reopenChecklist(me, c))}>{t('Reopen')}</button>}
          <button type="button" className="btn ghost" aria-label={`${t('Delete')}: ${c.personName}`} onClick={() => { if (window.confirm(`${t('Delete')} ${c.personName}?`)) void act(() => deleteChecklist(me, c)); }}>{t('Delete')}</button>
        </div>
      )}
      {admin && c.status === 'open' && !canComplete(c, facts) && <p className="muted small">{t('Finish or skip every step above the last one to end the checklist.')}</p>}
      {err && <p role="alert" className="error">{err}</p>}
    </li>
  );
}

function Start({ me, dir }: { me: Profile; dir: DirEntry[] | null }) {
  const t = useT();
  const people = useMemo(() => (dir ?? []).filter((d) => d.role === 'resident').sort((a, b) => a.name.localeCompare(b.name)), [dir]);
  const [kind, setKind] = useState<MoveKind>('in');
  const [pick, setPick] = useState('');
  const [name, setName] = useState('');
  const [flat, setFlat] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const chosen = people.find((p) => p.uid === pick);
  const choose = (uid: string) => { setPick(uid); const p = people.find((x) => x.uid === uid); if (p) { setName(p.name); setFlat(p.flat); } };
  const save = async () => {
    const f = { kind, flat, personName: name, personUid: chosen?.uid ?? '' };
    const bad = checkNew(f);
    if (bad) { setErr(t(bad)); return; }
    setBusy(true); setErr('');
    setPick(''); setName(''); setFlat('');
    try { await startChecklist(me, f); } catch { setErr(t('Could not save. Try again.')); } finally { setBusy(false); }
  };
  return (
    <section className="card" aria-labelledby="mvs-h">
      <h2 id="mvs-h">{t('Start a checklist')}</h2>
      <label className="field"><span>{t('Type')}</span>
        <select value={kind} onChange={(e) => setKind(e.target.value as MoveKind)}><option value="in">{t('Move in')}</option><option value="out">{t('Move out')}</option></select></label>
      <label className="field"><span>{t('Person in the app')}</span>
        <select value={pick} onChange={(e) => choose(e.target.value)}>
          <option value="">{t('Someone not in the app yet')}</option>
          {people.map((p) => <option key={p.uid} value={p.uid}>{p.name} · {p.flat}</option>)}
        </select></label>
      <label className="field"><span>{t('Name')}</span><input value={name} maxLength={60} readOnly={!!chosen} onChange={(e) => setName(e.target.value)} /></label>
      <label className="field"><span>{t('Flat')}</span><input value={flat} maxLength={20} onChange={(e) => setFlat(e.target.value)} /></label>
      <button type="button" className="btn" disabled={busy} onClick={save}>{t('Start checklist')}</button>
      {err && <p role="alert" className="error">{err}</p>}
    </section>
  );
}
