import { useEffect, useState } from 'react';
import type { Profile } from '../../auth/types';
import { useI18n } from '../../i18n/I18nProvider';
import { addShowcase, removeShowcase, watchShowcase } from '../../showcase/service';
import { photoToShowcase } from '../../showcase/image';
import { MAX_CAPTION, MAX_ITEMS, MAX_TITLE, checkShowcase, cleanLink, type ShowcaseItem } from '../../showcase/types';
import { formatWhen } from '../../data/types';
import { useMe } from '../complaints/shared';

export function ShowcaseScreen() {
  const me = useMe();
  if (!me) return null;
  return <Inner me={me} />;
}

function Inner({ me }: { me: Profile }) {
  const { t } = useI18n();
  const [list, setList] = useState<ShowcaseItem[] | null>(null);
  const [loadErr, setLoadErr] = useState(false);
  useEffect(() => watchShowcase(me, setList, () => { setList([]); setLoadErr(true); }), [me.uid, me.societyId]);
  const admin = me.role === 'societyAdmin';
  return (
    <div className="stack">
      <h1>{t('Showcase')}</h1>
      <p className="muted small">{t('Before and after pictures added by the admin. A picture from the 3D view is a model, not a photo of the real buildings.')}</p>
      {admin && <AddForm me={me} count={list?.length ?? 0} />}
      {list === null && <p className="muted">{t('Loading…')}</p>}
      {loadErr && <p role="alert" className="error">{t('The Showcase could not be loaded.')}</p>}
      {list !== null && !loadErr && list.length === 0 && <p className="muted">{t('Nothing in the Showcase yet.')}</p>}
      <ul className="plain-list showcase-list">{(list ?? []).map((i) => <Entry key={i.id} me={me} i={i} admin={admin} />)}</ul>
    </div>
  );
}

function Entry({ me, i, admin }: { me: Profile; i: ShowcaseItem; admin: boolean }) {
  const { t } = useI18n();
  const [pos, setPos] = useState(50);
  const [err, setErr] = useState('');
  const link = cleanLink(i.video);
  const host = link ? new URL(link).hostname : '';
  return (
    <li className="card showcase-entry">
      <h2>{i.title}</h2>
      {i.caption && <p>{i.caption}</p>}
      <div className="compare" style={{ ['--pos' as string]: `${pos}%` }}>
        <img className="compare-after" src={i.after} alt={t('{title}: To this', { title: i.title })} />
        <img className="compare-before" src={i.before} alt={t('{title}: From this', { title: i.title })} />
        <span className="compare-tag compare-tag-l" aria-hidden="true">{t('From this')}</span>
        <span className="compare-tag compare-tag-r" aria-hidden="true">{t('To this')}</span>
        <span className="compare-bar" aria-hidden="true" />
      </div>
      <label className="field"><span className="small">{t('Slide to compare: From this on the left, To this on the right')}</span>
        <input type="range" min={0} max={100} value={pos} onChange={(e) => setPos(Number(e.target.value))} aria-valuetext={t('{n} percent From this', { n: String(pos) })} />
      </label>
      {link && <p className="small"><a href={link} target="_blank" rel="noopener noreferrer">{t('Watch the video')}</a> <span className="muted">({t('opens {host} in a new tab', { host })})</span></p>}
      <p className="muted small">{t('Added by {name} on {date}', { name: i.createdByName, date: formatWhen(new Date(i.createdAt)) })}</p>
      {admin && <button type="button" className="btn ghost" aria-label={t('Remove {title}', { title: i.title })} onClick={() => { removeShowcase(me, i.id).catch(() => setErr(t('Could not remove it. Try again.'))); }}>{t('Remove')}</button>}
      {err && <p role="alert" className="error">{err}</p>}
    </li>
  );
}

function AddForm({ me, count }: { me: Profile; count: number }) {
  const { t } = useI18n();
  const [title, setTitle] = useState('');
  const [caption, setCaption] = useState('');
  const [before, setBefore] = useState('');
  const [after, setAfter] = useState('');
  const [video, setVideo] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const pick = async (f: File | undefined, set: (v: string) => void) => {
    if (!f) return;
    setErr('');
    try { set(await photoToShowcase(f)); } catch (e) { setErr(t((e as Error).message || 'Could not prepare the picture. Try again.')); }
  };
  const save = async () => {
    setMsg(''); setErr('');
    const bad = checkShowcase(title, caption, before, after, video, count);
    if (bad) { setErr(t(bad)); return; }
    const input = { title, caption, before, after, video };
    setTitle(''); setCaption(''); setBefore(''); setAfter(''); setVideo('');
    setBusy(true);
    try { await addShowcase(me, input, count); setMsg(t('Added to the Showcase.')); } catch { setErr(t('Could not add it. Try again.')); } finally { setBusy(false); }
  };
  return (
    <section className="card" aria-labelledby="sc-add-h">
      <h2 id="sc-add-h">{t('Add to the Showcase')}</h2>
      <p className="muted small">{t('Videos are not stored here (the free plan has no file storage). Paste a link to a video instead.')}</p>
      <label className="field"><span>{t('Title')}</span><input value={title} maxLength={MAX_TITLE} onChange={(e) => setTitle(e.target.value)} /></label>
      <label className="field"><span>{t('Caption (optional)')}</span><input value={caption} maxLength={MAX_CAPTION} onChange={(e) => setCaption(e.target.value)} /></label>
      <div className="showcase-pick">
        <div>
          {before && <img src={before} alt={t('From this')} width={96} />}
          <label className="btn ghost">{t('From this')}: {before ? t('Change the picture') : t('Pick a picture')}
            <input type="file" accept="image/*" hidden disabled={busy} aria-label={`${t('From this')}: ${before ? t('Change the picture') : t('Pick a picture')}`} onChange={(e) => { void pick(e.target.files?.[0], setBefore); e.target.value = ''; }} /></label>
        </div>
        <div>
          {after && <img src={after} alt={t('To this')} width={96} />}
          <label className="btn ghost">{t('To this')}: {after ? t('Change the picture') : t('Pick a picture')}
            <input type="file" accept="image/*" hidden disabled={busy} aria-label={`${t('To this')}: ${after ? t('Change the picture') : t('Pick a picture')}`} onChange={(e) => { void pick(e.target.files?.[0], setAfter); e.target.value = ''; }} /></label>
        </div>
      </div>
      <label className="field"><span>{t('Video link (optional, https://)')}</span><input value={video} inputMode="url" maxLength={300} onChange={(e) => setVideo(e.target.value)} /></label>
      <button type="button" className="btn" disabled={busy} onClick={() => void save()}>{t('Add to the Showcase')}</button>
      <p className="muted small">{t('The Showcase holds at most {n} entries.', { n: String(MAX_ITEMS) })}</p>
      {msg && <p role="status" className="muted">{msg}</p>}
      {err && <p role="alert" className="error">{err}</p>}
    </section>
  );
}
