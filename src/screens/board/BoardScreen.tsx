import { useEffect, useMemo, useState } from 'react';
import type { Profile } from '../../auth/types';
import { useT } from '../../i18n/I18nProvider';
import { AUDIENCES, AUDIENCE_LABEL, checkNotice, dayStr, isLive, isPast, isUpcoming, seenBy, sortBoard, type Audience, type BoardNotice } from '../../board/types';
import { canPost, deleteNotice, postNotice, updateNotice, watchBoard, type NoticeForm } from '../../board/service';
import { useMe } from '../complaints/shared';

export function BoardScreen() {
  const me = useMe();
  return me ? <Inner me={me} /> : null;
}

export function useBoard(me: Profile | null) {
  const [list, setList] = useState<BoardNotice[] | null>(null);
  useEffect(() => { if (!me) return; return watchBoard(me, setList, () => setList([])); }, [me?.uid, me?.societyId, me?.role]);
  return list;
}

export function NoticeItem({ n }: { n: BoardNotice }) {
  const t = useT();
  return (
    <>
      <div className="row">
        <strong>{n.title}</strong>
        <span className="chips">{n.urgent && <span className="chip bad">{t('Urgent')}</span>}{n.pinned && <span className="chip">{t('Pinned')}</span>}</span>
      </div>
      <p className="board-body">{n.body}</p>
    </>
  );
}

function Inner({ me }: { me: Profile }) {
  const t = useT();
  const list = useBoard(me);
  const [edit, setEdit] = useState<BoardNotice | null>(null);
  const today = dayStr(Date.now());
  const manager = canPost(me);
  const mine = useMemo(() => (list ?? []).filter((n) => seenBy(n, me.role)), [list, me.role]);
  const live = sortBoard((manager ? list ?? [] : mine).filter((n) => isLive(n, today))); // managers see every live notice, to manage the role-only ones too
  const upcoming = sortBoard((list ?? []).filter((n) => isUpcoming(n, today)));
  const past = sortBoard((list ?? []).filter((n) => isPast(n, today)));
  return (
    <div className="stack">
      <h1>{t('Notice board')}</h1>
      <section className="card" aria-labelledby="nb-h">
        <h2 id="nb-h">{t('On the board now')}</h2>
        {list === null && <p className="muted">{t('Loading…')}</p>}
        {list && live.length === 0 && <p className="muted">{t('No notices right now.')}</p>}
        <ul className="plain-list board-list">
          {live.map((n) => (
            <li key={n.id} className={`board-item${n.urgent ? ' urgent' : ''}`}>
              <NoticeItem n={n} />
              <p className="muted small">{t('Until')} {n.endDay}{manager ? ` · ${t(AUDIENCE_LABEL[n.audience])}` : ''}</p>
              {manager && <Actions me={me} n={n} onEdit={setEdit} onEndNow={() => { const y = dayStr(Date.now() - 86_400_000); void updateNotice(me, n.id, { ...n, endDay: y, startDay: n.startDay < y ? n.startDay : y }); }} />}
            </li>
          ))}
        </ul>
      </section>
      {manager && (
        <>
          {upcoming.length > 0 && (
            <section className="card" aria-labelledby="nu-h">
              <h2 id="nu-h">{t('Coming up')}</h2>
              <ul className="plain-list board-list">{upcoming.map((n) => <li key={n.id} className="board-item"><NoticeItem n={n} /><p className="muted small">{n.startDay} → {n.endDay} · {t(AUDIENCE_LABEL[n.audience])}</p><Actions me={me} n={n} onEdit={setEdit} /></li>)}</ul>
            </section>
          )}
          <Form key={edit?.id ?? 'new'} me={me} edit={edit} done={() => setEdit(null)} />
          {past.length > 0 && (
            <section className="card" aria-labelledby="np-h">
              <h2 id="np-h">{t('Ended')}</h2>
              <ul className="plain-list board-list">{past.map((n) => <li key={n.id} className="board-item"><NoticeItem n={n} /><p className="muted small">{n.startDay} → {n.endDay} · {t(AUDIENCE_LABEL[n.audience])}</p><Actions me={me} n={n} onEdit={setEdit} /></li>)}</ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}

function Actions({ me, n, onEdit, onEndNow }: { me: Profile; n: BoardNotice; onEdit: (n: BoardNotice) => void; onEndNow?: () => void }) {
  const t = useT();
  return (
    <div className="chips">
      <button type="button" className="btn ghost" aria-label={`${t('Edit')} ${n.title}`} onClick={() => onEdit(n)}>{t('Edit')}</button>
      {onEndNow && <button type="button" className="btn ghost" aria-label={`${t('End now')} ${n.title}`} onClick={onEndNow}>{t('End now')}</button>}
      {me.role === 'societyAdmin' && <button type="button" className="btn ghost" aria-label={`${t('Delete')} ${n.title}`} onClick={() => { if (window.confirm(`${t('Delete')} "${n.title}"?`)) void deleteNotice(me, n.id); }}>{t('Delete')}</button>}
    </div>
  );
}

function Form({ me, edit, done }: { me: Profile; edit: BoardNotice | null; done: () => void }) {
  const t = useT();
  const [f, setF] = useState<NoticeForm>(() => edit ? { title: edit.title, body: edit.body, audience: edit.audience, startDay: edit.startDay, endDay: edit.endDay, pinned: edit.pinned, urgent: edit.urgent }
    : { title: '', body: '', audience: 'all', startDay: dayStr(Date.now()), endDay: dayStr(Date.now() + 7 * 86_400_000), pinned: false, urgent: false });
  const [alert, setAlert] = useState(true);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof NoticeForm>(k: K, v: NoticeForm[K]) => setF((x) => ({ ...x, [k]: v }));
  const save = async () => {
    const bad = checkNotice(f);
    if (bad) { setErr(t(bad)); return; }
    setBusy(true); setErr('');
    const entry = f;
    if (!edit) setF({ title: '', body: '', audience: 'all', startDay: dayStr(Date.now()), endDay: dayStr(Date.now() + 7 * 86_400_000), pinned: false, urgent: false }); // reset at once: a quick second notice is not wiped, and the last audience does not stick
    try {
      if (edit) await updateNotice(me, edit.id, entry); else await postNotice(me, entry, alert);
      done();
    } catch { setF(entry); setErr(t('Could not save. Try again.')); } finally { setBusy(false); }
  };
  return (
    <section className="card" aria-labelledby="nf-h">
      <h2 id="nf-h">{edit ? t('Change notice') : t('Post a notice')}</h2>
      <label className="field"><span>{t('Title')}</span><input value={f.title} maxLength={80} onChange={(e) => set('title', e.target.value)} /></label>
      <label className="field"><span>{t('Notice')}</span><textarea value={f.body} maxLength={600} rows={4} onChange={(e) => set('body', e.target.value)} /></label>
      <label className="field"><span>{t('Show to')}</span>
        <select value={f.audience} onChange={(e) => set('audience', e.target.value as Audience)}>{AUDIENCES.map((a) => <option key={a} value={a}>{t(AUDIENCE_LABEL[a])}</option>)}</select></label>
      <label className="field"><span>{t('First day')}</span><input type="date" value={f.startDay} onChange={(e) => set('startDay', e.target.value)} /></label>
      <label className="field"><span>{t('Last day')}</span><input type="date" value={f.endDay} onChange={(e) => set('endDay', e.target.value)} /></label>
      <label className="check"><input type="checkbox" checked={f.pinned} onChange={(e) => set('pinned', e.target.checked)} /> {t('Pin to the top')}</label>
      <label className="check"><input type="checkbox" checked={f.urgent} onChange={(e) => set('urgent', e.target.checked)} /> {t('Mark as urgent (red label)')}</label>
      {!edit && <label className="check"><input type="checkbox" checked={alert} onChange={(e) => setAlert(e.target.checked)} /> {t('Send a phone alert now')}</label>}
      <div className="chips">
        <button type="button" className="btn" disabled={busy} onClick={save}>{edit ? t('Save changes') : t('Post notice')}</button>
        {edit && <button type="button" className="btn ghost" onClick={done}>{t('Cancel')}</button>}
      </div>
      {err && <p role="alert" className="error">{err}</p>}
    </section>
  );
}
