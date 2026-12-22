import { useEffect, useMemo, useState } from 'react';
import type { Profile } from '../../auth/types';
import { useI18n } from '../../i18n/I18nProvider';
import { photoToHelper } from '../../helpers/photo';
import { cancelExpected, expectParcel, logParcel, markCollected, receiveExpected, watchParcels } from '../../parcels/service';
import { checkParcel, residentsOfFlat, sortParcels, visibleParcels, type Parcel } from '../../parcels/types';
import { watchDirectory } from '../../society/service';
import type { DirEntry } from '../../society/types';
import { formatWhen } from '../../data/types';
import { useMe } from '../complaints/shared';

const when = (ms: number) => formatWhen(new Date(ms));

export function ParcelsScreen() {
  const me = useMe();
  if (!me) return null;
  return <Inner me={me} />;
}

function Inner({ me }: { me: Profile }) {
  const { t } = useI18n();
  const [list, setList] = useState<Parcel[] | null>(null);
  useEffect(() => watchParcels(me, setList, () => setList([])), [me.uid, me.societyId]);
  const shown = useMemo(() => sortParcels(visibleParcels(list ?? [], Date.now())), [list]);
  const waiting = shown.filter((p) => p.status === 'waiting');
  const expected = shown.filter((p) => p.status === 'expected');
  const done = shown.filter((p) => p.status === 'collected');
  return (
    <div className="stack">
      <h1>{t('Parcels')}</h1>
      {me.role === 'guard' && <LogForm me={me} />}
      {me.role === 'resident' && <ExpectForm me={me} />}
      <section className="card" aria-labelledby="pw-h">
        <h2 id="pw-h">{t('Waiting at the gate')}</h2>
        {list === null && <p className="muted">{t('Loading…')}</p>}
        {list !== null && waiting.length === 0 && <p className="muted">{t('No parcels are waiting.')}</p>}
        <ul className="plain-list parcel-list">{waiting.map((p) => <ParcelCard key={p.id} me={me} p={p} />)}</ul>
      </section>
      {(expected.length > 0 || me.role === 'resident') && (
        <section className="card" aria-labelledby="pe-h">
          <h2 id="pe-h">{t('Expected, not arrived yet')}</h2>
          {expected.length === 0 && <p className="muted">{t('Nothing is expected.')}</p>}
          <ul className="plain-list parcel-list">{expected.map((p) => <ParcelCard key={p.id} me={me} p={p} />)}</ul>
        </section>
      )}
      <section className="card" aria-labelledby="pc-h">
        <h2 id="pc-h">{t('Collected in the last 30 days')}</h2>
        {done.length === 0 && <p className="muted">{t('Nothing collected yet.')}</p>}
        <ul className="plain-list parcel-list">{done.map((p) => <ParcelCard key={p.id} me={me} p={p} />)}</ul>
        <p className="muted small">{t('Older collected parcels are hidden here. The admin can save every parcel from Export data.')}</p>
      </section>
    </div>
  );
}

/** A small photo picker used by the guard (taken with the camera or chosen from the gallery). */
function PhotoField({ photo, onPhoto, onError, busy }: { photo: string; onPhoto: (p: string) => void; onError: (m: string) => void; busy: boolean }) {
  const { t } = useI18n();
  const pick = async (f: File | undefined) => {
    if (!f) return;
    try { onPhoto(await photoToHelper(f)); onError(''); } catch (e) { onError(t((e as Error).message || 'Could not save the photo. Try again.')); }
  };
  return (
    <div className="parcel-photo">
      {photo && <img src={photo} width={72} height={72} alt={t('Photo of the parcel')} className="helper-face" />}
      <div className="helper-photo-actions">
        <label className="btn ghost">
          {photo ? t('Change photo') : t('Add photo')}
          <input type="file" accept="image/*" hidden disabled={busy} aria-label={photo ? t('Change photo') : t('Add photo')} onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ''; }} />
        </label>
        {photo && <button type="button" className="btn ghost" disabled={busy} onClick={() => onPhoto('')}>{t('Remove photo')}</button>}
      </div>
    </div>
  );
}

function LogForm({ me }: { me: Profile }) {
  const { t } = useI18n();
  const [dir, setDir] = useState<DirEntry[]>([]);
  useEffect(() => watchDirectory(me, setDir, () => setDir([])), [me.uid, me.societyId]);
  const [flat, setFlat] = useState('');
  const [pick, setPick] = useState('');
  const [courier, setCourier] = useState('');
  const [note, setNote] = useState('');
  const [shelf, setShelf] = useState('');
  const [photo, setPhoto] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const found = residentsOfFlat(dir, flat);
  const owner = found.find((r) => r.uid === pick) ?? (found.length === 1 ? found[0] : null);
  const save = async () => {
    setMsg(''); setErr('');
    if (!owner) { setErr(t('Type the flat and choose the resident.')); return; }
    const bad = checkParcel(courier, note, shelf);
    if (bad) { setErr(t(bad)); return; }
    const input = { courier, note, shelf, photo };
    setCourier(''); setNote(''); setShelf(''); setPhoto(''); setFlat(''); setPick('');
    setBusy(true);
    try { await logParcel(me, { uid: owner.uid, name: owner.name, flat: owner.flat }, input); setMsg(t('Parcel logged. The resident has been told.')); } catch { setErr(t('Could not save the parcel. Try again.')); } finally { setBusy(false); }
  };
  return (
    <section className="card" aria-labelledby="pl-h">
      <h2 id="pl-h">{t('Log a parcel')}</h2>
      <label className="field"><span>{t('Flat')}</span><input value={flat} maxLength={20} autoComplete="off" onChange={(e) => { setFlat(e.target.value); setPick(''); }} /></label>
      {flat.trim() && found.length === 0 && <p className="muted small">{t('No resident found for that flat.')}</p>}
      {found.length > 1 && (
        <label className="field"><span>{t('Resident')}</span>
          <select value={owner?.uid ?? ''} onChange={(e) => setPick(e.target.value)}><option value="">{t('Choose…')}</option>{found.map((r) => <option key={r.uid} value={r.uid}>{r.name}</option>)}</select></label>
      )}
      {owner && <p className="muted small">{t('For')}: <strong>{owner.name}</strong> · {t('Flat')} {owner.flat}</p>}
      <label className="field"><span>{t('Courier or sender')}</span><input value={courier} maxLength={60} onChange={(e) => setCourier(e.target.value)} /></label>
      <label className="field"><span>{t('Shelf or slot (optional)')}</span><input value={shelf} maxLength={20} onChange={(e) => setShelf(e.target.value)} /></label>
      <label className="field"><span>{t('Note (optional)')}</span><input value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} /></label>
      <PhotoField photo={photo} onPhoto={setPhoto} onError={setErr} busy={busy} />
      <button type="button" className="btn" disabled={busy} onClick={() => void save()}>{t('Log parcel')}</button>
      {msg && <p role="status" className="muted">{msg}</p>}
      {err && <p role="alert" className="error">{err}</p>}
    </section>
  );
}

function ExpectForm({ me }: { me: Profile }) {
  const { t } = useI18n();
  const [courier, setCourier] = useState('');
  const [note, setNote] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setMsg(''); setErr('');
    const bad = checkParcel(courier, note, '');
    if (bad) { setErr(t(bad)); return; }
    const input = { courier, note };
    setCourier(''); setNote('');
    setBusy(true);
    try { await expectParcel(me, input); setMsg(t('Saved. The guard will see it.')); } catch { setErr(t('Could not save the parcel. Try again.')); } finally { setBusy(false); }
  };
  return (
    <section className="card" aria-labelledby="px-h">
      <h2 id="px-h">{t('Expecting a parcel?')}</h2>
      <p className="muted small">{t('Tell the guard what to expect for your flat. They match it at the gate and you get an alert when it arrives.')}</p>
      <label className="field"><span>{t('Courier or sender')}</span><input value={courier} maxLength={60} onChange={(e) => setCourier(e.target.value)} /></label>
      <label className="field"><span>{t('Note (optional)')}</span><input value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} /></label>
      <button type="button" className="btn" disabled={busy} onClick={() => void save()}>{t('Tell the guard')}</button>
      {msg && <p role="status" className="muted">{msg}</p>}
      {err && <p role="alert" className="error">{err}</p>}
    </section>
  );
}

function ParcelCard({ me, p }: { me: Profile; p: Parcel }) {
  const { t } = useI18n();
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [shelf, setShelf] = useState('');
  const [photo, setPhoto] = useState('');
  const run = async (f: () => Promise<void>) => { setErr(''); setBusy(true); try { await f(); } catch (e) { setErr(t((e as Error).message || 'Could not save the parcel. Try again.')); } finally { setBusy(false); } };
  const mine = p.ownerUid === me.uid;
  return (
    <li className="parcel-card">
      <div className="row"><strong>{t('Flat')} {p.flat} · {p.ownerName}</strong><span className={`chip ${p.status === 'waiting' ? '' : p.status === 'expected' ? 'warn' : ''}`}>{p.status === 'waiting' ? t('Waiting') : p.status === 'expected' ? t('Expected') : t('Collected')}</span></div>
      <p>{t('From {courier}', { courier: p.courier })}{p.shelf ? ` · ${t('Kept at {shelf}', { shelf: p.shelf })}` : ''}</p>
      {p.note && <p className="muted small">{p.note}</p>}
      {p.photo && <img src={p.photo} width={96} height={96} alt={t('Photo of the parcel')} className="helper-face" />}
      <p className="muted small">
        {p.status === 'collected' && p.collectedAt ? t('Collected by {name} on {when}', { name: p.collectedBy, when: when(p.collectedAt) }) : p.receivedAt ? t('Arrived {when}', { when: when(p.receivedAt) }) : t('Told {when}', { when: when(p.createdAt) })}
      </p>
      {p.status === 'waiting' && mine && me.role === 'resident' && <button type="button" className="btn" disabled={busy} aria-label={`${t('Mark collected')} ${p.courier}`} onClick={() => void run(() => markCollected(me, p))}>{t('Mark collected')}</button>}
      {p.status === 'expected' && mine && me.role === 'resident' && <button type="button" className="btn ghost" disabled={busy} aria-label={`${t('Cancel expected parcel')} ${p.courier}`} onClick={() => void run(() => cancelExpected(me, p))}>{t('Cancel expected parcel')}</button>}
      {p.status === 'expected' && me.role === 'guard' && !open && <button type="button" className="btn" onClick={() => setOpen(true)} aria-label={`${t('Receive parcel')} ${p.courier} ${p.flat}`}>{t('Receive parcel')}</button>}
      {p.status === 'expected' && me.role === 'guard' && open && (
        <div className="stack">
          <label className="field"><span>{t('Shelf or slot (optional)')}</span><input value={shelf} maxLength={20} onChange={(e) => setShelf(e.target.value)} /></label>
          <PhotoField photo={photo} onPhoto={setPhoto} onError={setErr} busy={busy} />
          <button type="button" className="btn" disabled={busy} onClick={() => void run(() => receiveExpected(me, p, shelf, photo))}>{t('Log parcel')}</button>
        </div>
      )}
      {err && <p role="alert" className="error">{err}</p>}
    </li>
  );
}
