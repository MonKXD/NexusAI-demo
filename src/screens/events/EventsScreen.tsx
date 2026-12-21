import { useEffect, useMemo, useState } from 'react';
import type { Profile } from '../../auth/types';
import { useT } from '../../i18n/I18nProvider';
import { downloadFile } from '../../export/csv';
import { EVENT_TYPES, EVENT_TYPE_LABEL, byStart, checkEvent, dayStr, icsFor, isFull, isOver, monthGrid, placesLeft, type EventType, type SocietyEvent } from '../../events/types';
import { canManageEvents, canRsvp, deleteEvent, postEvent, setGoing, updateEvent, watchEvents, watchGoing, watchMyRsvps, type EventForm } from '../../events/service';
import { useMe } from '../complaints/shared';

export function EventsScreen() {
  const me = useMe();
  return me ? <Inner me={me} /> : null;
}

export function useEvents(me: Profile | null) {
  const [list, setList] = useState<SocietyEvent[] | null>(null);
  useEffect(() => { if (!me) return; return watchEvents(me, setList, () => setList([])); }, [me?.uid, me?.societyId]);
  return list;
}

const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function Inner({ me }: { me: Profile }) {
  const t = useT();
  const list = useEvents(me);
  const [mine, setMine] = useState<Set<string>>(new Set());
  const [view, setView] = useState<'list' | 'month'>('list');
  const [pick, setPick] = useState<string | null>(null);
  const [edit, setEdit] = useState<SocietyEvent | null>(null);
  const [ym, setYm] = useState(() => { const d = new Date(); return { y: d.getFullYear(), m: d.getMonth() }; });
  const [err, setErr] = useState('');
  useEffect(() => (canRsvp(me) ? watchMyRsvps(me, setMine, () => {}) : undefined), [me.uid, me.societyId, me.role]);
  const now = Date.now();
  const manager = canManageEvents(me);
  const all = useMemo(() => [...(list ?? [])].sort(byStart), [list]);
  const upcoming = all.filter((e) => !isOver(e, now));
  const past = all.filter((e) => isOver(e, now)).reverse();
  const shown = pick ? all.filter((e) => e.day === pick) : upcoming;
  const grid = monthGrid(ym.y, ym.m, all);
  const title = new Date(ym.y, ym.m, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  const move = (d: number) => { const x = new Date(ym.y, ym.m + d, 1); setYm({ y: x.getFullYear(), m: x.getMonth() }); setPick(null); };
  const go = async (e: SocietyEvent, going: boolean) => { setErr(''); try { await setGoing(me, e, going); } catch { setErr(t('Your reply could not be saved. Try again.')); } };
  return (
    <div className="stack">
      <h1>{t('Events')}</h1>
      <div className="chips" role="group" aria-label={t('View')}>
        <button type="button" className={`btn ${view === 'list' ? '' : 'ghost'}`} aria-pressed={view === 'list'} onClick={() => { setView('list'); setPick(null); }}>{t('List')}</button>
        <button type="button" className={`btn ${view === 'month' ? '' : 'ghost'}`} aria-pressed={view === 'month'} onClick={() => setView('month')}>{t('Month')}</button>
      </div>
      {view === 'month' && (
        <section className="card" aria-labelledby="ev-m">
          <div className="row"><button type="button" className="btn ghost" aria-label={t('Previous month')} onClick={() => move(-1)}>‹</button><h2 id="ev-m">{title}</h2><button type="button" className="btn ghost" aria-label={t('Next month')} onClick={() => move(1)}>›</button></div>
          <table className="ev-grid"><thead><tr>{WEEK.map((d) => <th key={d} scope="col">{t(d)}</th>)}</tr></thead>
            <tbody>{grid.map((w, i) => <tr key={i}>{w.map((c, j) => <td key={j}>{c && (
              <button type="button" className={`ev-day${c.day === dayStr(now) ? ' today' : ''}${pick === c.day ? ' picked' : ''}`} aria-pressed={pick === c.day} aria-label={`${c.day}${c.count ? `, ${c.count} ${c.count === 1 ? t('event') : t('events')}` : ''}`} onClick={() => setPick(pick === c.day ? null : c.day)}>
                <span>{c.n}</span>{c.count > 0 && <span className="ev-dot" aria-hidden="true">{c.count}</span>}
              </button>)}</td>)}</tr>)}</tbody></table>
          {pick && <p className="muted small">{t('Showing')} {pick}. <button type="button" className="linklike" onClick={() => setPick(null)}>{t('Show all upcoming')}</button></p>}
        </section>
      )}
      <section className="card" aria-labelledby="ev-h">
        <h2 id="ev-h">{pick ? `${t('Events on')} ${pick}` : t('Upcoming events')}</h2>
        {list === null && <p className="muted">{t('Loading…')}</p>}
        {list && shown.length === 0 && <p className="muted">{pick ? t('Nothing on this day.') : t('No upcoming events.')}</p>}
        <ul className="plain-list board-list">{shown.map((e) => <EventCard key={e.id} me={me} e={e} going={mine.has(e.id)} over={isOver(e, now)} onGo={go} onEdit={setEdit} />)}</ul>
        {err && <p role="alert" className="error">{err}</p>}
      </section>
      {manager && <Form key={edit?.id ?? 'new'} me={me} edit={edit} done={() => setEdit(null)} />}
      {manager && past.length > 0 && (
        <section className="card" aria-labelledby="ev-p">
          <h2 id="ev-p">{t('Past events')}</h2>
          <ul className="plain-list board-list">{past.slice(0, 20).map((e) => <EventCard key={e.id} me={me} e={e} going={false} over onGo={go} onEdit={setEdit} />)}</ul>
        </section>
      )}
    </div>
  );
}

function EventCard({ me, e, going, over, onGo, onEdit }: { me: Profile; e: SocietyEvent; going: boolean; over: boolean; onGo: (e: SocietyEvent, going: boolean) => void; onEdit: (e: SocietyEvent) => void }) {
  const t = useT();
  const left = placesLeft(e);
  const [who, setWho] = useState<{ name: string; flat: string }[] | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => (open && canManageEvents(me) ? watchGoing(me, e.id, setWho, () => setWho([])) : undefined), [open, e.id]);
  return (
    <li className="board-item">
      <div className="row"><strong>{e.title}</strong><span className="chip">{t(EVENT_TYPE_LABEL[e.type])}</span></div>
      <p>{e.day} · {e.start}–{e.end}{e.place ? ` · ${e.place}` : ''}</p>
      {e.description && <p className="board-body">{e.description}</p>}
      <p className="muted small" role="status">{e.goingCount} {t('going')}{left !== null ? ` · ${isFull(e) ? t('Full') : `${left} ${left === 1 ? t('place left') : t('places left')}`}` : ''}{going ? ` · ${t('You are going')}` : ''}</p>
      <div className="chips">
        {canRsvp(me) && !over && (going
          ? <button type="button" className="btn ghost" aria-label={`${t('Not going')}: ${e.title}`} onClick={() => onGo(e, false)}>{t('Not going')}</button>
          : <button type="button" className="btn" disabled={isFull(e)} aria-label={`${t('Going')}: ${e.title}`} onClick={() => onGo(e, true)}>{isFull(e) ? t('Full') : t('Going')}</button>)}
        <button type="button" className="btn ghost" aria-label={`${t('Add to calendar')}: ${e.title}`} onClick={() => downloadFile(`nexus-event-${e.day}.ics`, icsFor(e), 'text/calendar;charset=utf-8')}>{t('Add to calendar')}</button>
        {canManageEvents(me) && <button type="button" className="btn ghost" aria-label={`${t('Who is coming')}: ${e.title}`} aria-expanded={open} onClick={() => setOpen(!open)}>{t('Who is coming')}</button>}
        {canManageEvents(me) && <button type="button" className="btn ghost" aria-label={`${t('Edit')} ${e.title}`} onClick={() => onEdit(e)}>{t('Edit')}</button>}
        {me.role === 'societyAdmin' && <button type="button" className="btn ghost" aria-label={`${t('Delete')} ${e.title}`} onClick={() => { if (window.confirm(`${t('Delete')} "${e.title}"?`)) void deleteEvent(me, e.id); }}>{t('Delete')}</button>}
      </div>
      {open && <ul className="plain-list">{who === null ? <li className="muted">{t('Loading…')}</li> : who.length === 0 ? <li className="muted">{t('Nobody yet.')}</li> : who.map((w, i) => <li key={i}>{w.name} · {t('Flat')} {w.flat}</li>)}</ul>}
    </li>
  );
}

function Form({ me, edit, done }: { me: Profile; edit: SocietyEvent | null; done: () => void }) {
  const t = useT();
  const blank = (): EventForm => ({ title: '', description: '', place: '', type: 'festival', day: dayStr(Date.now() + 86_400_000), start: '18:00', end: '20:00', limit: 0 });
  const [f, setF] = useState<EventForm>(() => edit ? { title: edit.title, description: edit.description, place: edit.place, type: edit.type, day: edit.day, start: edit.start, end: edit.end, limit: edit.limit } : blank());
  const [alert, setAlert] = useState(true);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof EventForm>(k: K, v: EventForm[K]) => setF((x) => ({ ...x, [k]: v }));
  const save = async () => {
    const bad = checkEvent(f);
    if (bad) { setErr(t(bad)); return; }
    if (edit && f.limit > 0 && f.limit < edit.goingCount) { setErr(t('Places cannot be fewer than the people already going.')); return; }
    setBusy(true); setErr('');
    const entry = f;
    if (!edit) setF(blank());
    try { if (edit) await updateEvent(me, edit.id, entry); else await postEvent(me, entry, alert); done(); } catch { setF(entry); setErr(t('Could not save. Try again.')); } finally { setBusy(false); }
  };
  return (
    <section className="card" aria-labelledby="evf-h">
      <h2 id="evf-h">{edit ? t('Change event') : t('Add an event')}</h2>
      <label className="field"><span>{t('Title')}</span><input value={f.title} maxLength={80} onChange={(e) => set('title', e.target.value)} /></label>
      <label className="field"><span>{t('Type')}</span><select value={f.type} onChange={(e) => set('type', e.target.value as EventType)}>{EVENT_TYPES.map((x) => <option key={x} value={x}>{t(EVENT_TYPE_LABEL[x])}</option>)}</select></label>
      <label className="field"><span>{t('Date')}</span><input type="date" value={f.day} onChange={(e) => set('day', e.target.value)} /></label>
      <label className="field"><span>{t('Starts')}</span><input type="time" value={f.start} onChange={(e) => set('start', e.target.value)} /></label>
      <label className="field"><span>{t('Ends')}</span><input type="time" value={f.end} onChange={(e) => set('end', e.target.value)} /></label>
      <label className="field"><span>{t('Place (optional)')}</span><input value={f.place} maxLength={80} onChange={(e) => set('place', e.target.value)} /></label>
      <label className="field"><span>{t('Details (optional)')}</span><textarea value={f.description} maxLength={600} rows={3} onChange={(e) => set('description', e.target.value)} /></label>
      <label className="field"><span>{t('Places (0 = no limit)')}</span><input type="number" min={0} max={1000} value={f.limit} onChange={(e) => set('limit', Number(e.target.value))} /></label>
      {!edit && <label className="check"><input type="checkbox" checked={alert} onChange={(e) => setAlert(e.target.checked)} /> {t('Send a phone alert now')}</label>}
      <div className="chips">
        <button type="button" className="btn" disabled={busy} onClick={save}>{edit ? t('Save changes') : t('Add event')}</button>
        {edit && <button type="button" className="btn ghost" onClick={done}>{t('Cancel')}</button>}
      </div>
      {err && <p role="alert" className="error">{err}</p>}
    </section>
  );
}
