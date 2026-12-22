import { useEffect, useMemo, useState } from 'react';
import type { Profile } from '../../auth/types';
import { useI18n } from '../../i18n/I18nProvider';
import { photoToHelper } from '../../helpers/photo';
import { markReturned, postItem, removePost, watchItems } from '../../lostfound/service';
import { checkItem, sortItems, visibleItems, type LostItem, type LostKind } from '../../lostfound/types';
import { formatWhen } from '../../data/types';
import { useMe } from '../complaints/shared';

const when = (ms: number) => formatWhen(new Date(ms));
const canPost = (me: Profile) => me.role === 'resident' || me.role === 'guard' || me.role === 'societyAdmin';

export function LostFoundScreen() {
  const me = useMe();
  if (!me) return null;
  return <Inner me={me} />;
}

function Inner({ me }: { me: Profile }) {
  const { t } = useI18n();
  const [list, setList] = useState<LostItem[] | null>(null);
  useEffect(() => watchItems(me, setList, () => setList([])), [me.uid, me.societyId]);
  const shown = useMemo(() => sortItems(visibleItems(list ?? [], Date.now())), [list]);
  const open = shown.filter((i) => i.status === 'open');
  const done = shown.filter((i) => i.status === 'returned');
  return (
    <div className="stack">
      <h1>{t('Lost and found')}</h1>
      {canPost(me) && <PostForm me={me} />}
      <section className="card" aria-labelledby="lo-h">
        <h2 id="lo-h">{t('Still open')}</h2>
        {list === null && <p className="muted">{t('Loading…')}</p>}
        {list !== null && open.length === 0 && <p className="muted">{t('Nothing is open.')}</p>}
        <ul className="plain-list parcel-list">{open.map((i) => <ItemCard key={i.id} me={me} i={i} />)}</ul>
      </section>
      <section className="card" aria-labelledby="lr-h">
        <h2 id="lr-h">{t('Returned in the last 30 days')}</h2>
        {done.length === 0 && <p className="muted">{t('Nothing returned yet.')}</p>}
        <ul className="plain-list parcel-list">{done.map((i) => <ItemCard key={i.id} me={me} i={i} />)}</ul>
        <p className="muted small">{t('Older returned items are hidden here.')}</p>
      </section>
    </div>
  );
}

function PostForm({ me }: { me: Profile }) {
  const { t } = useI18n();
  const [kind, setKind] = useState<LostKind>('lost');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [place, setPlace] = useState('');
  const [date, setDate] = useState('');
  const [keptAt, setKeptAt] = useState('');
  const [photo, setPhoto] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const pick = async (f: File | undefined) => {
    if (!f) return;
    try { setPhoto(await photoToHelper(f)); setErr(''); } catch (e) { setErr(t((e as Error).message || 'Could not save the photo. Try again.')); }
  };
  const save = async () => {
    setMsg(''); setErr('');
    const bad = checkItem(kind, title, description, place, date, keptAt);
    if (bad) { setErr(t(bad)); return; }
    const input = { kind, title, description, place, date, keptAt, photo };
    setTitle(''); setDescription(''); setPlace(''); setDate(''); setKeptAt(''); setPhoto('');
    setBusy(true);
    try { await postItem(me, input); setMsg(t('Posted. Everyone has been told.')); } catch { setErr(t('Could not post. Try again.')); } finally { setBusy(false); }
  };
  return (
    <section className="card" aria-labelledby="lp-h">
      <h2 id="lp-h">{t('Post an item')}</h2>
      <div className="pills" role="group" aria-label={t('Lost or found')}>
        <button type="button" className="pill" aria-pressed={kind === 'lost'} onClick={() => setKind('lost')}>{t('I lost something')}</button>
        <button type="button" className="pill" aria-pressed={kind === 'found'} onClick={() => setKind('found')}>{t('I found something')}</button>
      </div>
      <label className="field"><span>{t('What is it?')}</span><input value={title} maxLength={60} onChange={(e) => setTitle(e.target.value)} /></label>
      <label className="field"><span>{t('Description (optional)')}</span><input value={description} maxLength={300} onChange={(e) => setDescription(e.target.value)} /></label>
      <label className="field"><span>{t('Where was it lost or found? (optional)')}</span><input value={place} maxLength={60} onChange={(e) => setPlace(e.target.value)} /></label>
      <label className="field"><span>{t('Date (optional)')}</span><input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
      {kind === 'found' && <label className="field"><span>{t('Where it is kept')}</span><input value={keptAt} maxLength={40} onChange={(e) => setKeptAt(e.target.value)} /></label>}
      <div className="parcel-photo">
        {photo && <img src={photo} width={72} height={72} alt={t('Photo of the item')} className="helper-face" />}
        <div className="helper-photo-actions">
          <label className="btn ghost">
            {photo ? t('Change photo') : t('Add photo')}
            <input type="file" accept="image/*" hidden disabled={busy} aria-label={photo ? t('Change photo') : t('Add photo')} onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ''; }} />
          </label>
          {photo && <button type="button" className="btn ghost" disabled={busy} onClick={() => setPhoto('')}>{t('Remove photo')}</button>}
        </div>
      </div>
      <button type="button" className="btn" disabled={busy} onClick={() => void save()}>{t('Post item')}</button>
      {msg && <p role="status" className="muted">{msg}</p>}
      {err && <p role="alert" className="error">{err}</p>}
    </section>
  );
}

function ItemCard({ me, i }: { me: Profile; i: LostItem }) {
  const { t } = useI18n();
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async (f: () => Promise<void>) => { setErr(''); setBusy(true); try { await f(); } catch { setErr(t('Could not save. Try again.')); } finally { setBusy(false); } };
  const mine = i.createdBy === me.uid;
  const canClose = i.status === 'open' && (mine || me.role === 'guard' || me.role === 'societyAdmin');
  const canRemove = mine || me.role === 'societyAdmin';
  return (
    <li className="parcel-card">
      <div className="row"><strong>{i.title}</strong><span className={`chip ${i.kind === 'lost' ? 'warn' : ''}`}>{i.kind === 'lost' ? t('Lost') : t('Found')}</span></div>
      {i.description && <p>{i.description}</p>}
      {(i.place || i.date) && <p className="muted small">{[i.place, i.date].filter(Boolean).join(' · ')}</p>}
      {i.keptAt && <p>{t('Kept at {shelf}', { shelf: i.keptAt })}</p>}
      {i.photo && <img src={i.photo} width={96} height={96} alt={t('Photo of the item')} className="helper-face" />}
      <p className="muted small">
        {i.status === 'returned' && i.closedAt ? t('Returned by {name} on {when}', { name: i.closedBy, when: when(i.closedAt) }) : t('Posted by {name} on {when}', { name: i.createdByName, when: when(i.createdAt) })}
      </p>
      <div className="chips">
        {canClose && <button type="button" className="btn" disabled={busy} aria-label={`${t('Mark returned')} ${i.title}`} onClick={() => void run(() => markReturned(me, i))}>{t('Mark returned')}</button>}
        {canRemove && <button type="button" className="btn ghost" disabled={busy} aria-label={`${t('Remove post')} ${i.title}`} onClick={() => void run(() => removePost(me, i))}>{t('Remove post')}</button>}
      </div>
      {err && <p role="alert" className="error">{err}</p>}
    </li>
  );
}
