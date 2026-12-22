import { useEffect, useMemo, useState } from 'react';
import type { Profile } from '../../auth/types';
import { useI18n } from '../../i18n/I18nProvider';
import { addVehicle, lookupPlate, removeVehicle, updateVehicle, watchVehicles } from '../../vehicles/service';
import { checkVehicle, filterVehicles, flatKeyOf, freeSlot, plateKey, type Vehicle, type VehicleInput, type VehicleKind } from '../../vehicles/types';
import { useMe } from '../complaints/shared';

const EMPTY: VehicleInput = { plate: '', kind: 'car', make: '', colour: '', parking: '', sticker: '' };

export function VehiclesScreen() {
  const me = useMe();
  if (!me) return null;
  return me.role === 'guard' ? <GateCheck me={me} /> : <Registry me={me} />;
}

function kindName(t: (s: string) => string, k: VehicleKind) { return k === 'car' ? t('Car') : k === 'bike' ? t('Bike') : t('Other vehicle'); }

/** The guard types one plate and sees the flat, owner and vehicle. There is no list: the guard cannot browse everyone's vehicles. */
function GateCheck({ me }: { me: Profile }) {
  const { t } = useI18n();
  const [plate, setPlate] = useState('');
  const [found, setFound] = useState<Vehicle | null | undefined>(undefined);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const check = async () => {
    setErr(''); setFound(undefined);
    if (plateKey(plate).length < 4) { setErr(t('Enter the number plate.')); return; }
    setBusy(true);
    try { setFound(await lookupPlate(me, plate)); } catch { setErr(t('Could not check. Try again.')); } finally { setBusy(false); }
  };
  return (
    <div className="stack">
      <h1>{t('Vehicles')}</h1>
      <section className="card" aria-labelledby="vg-h">
        <h2 id="vg-h">{t('Check a number plate')}</h2>
        <p className="muted small">{t('Spaces and dashes do not matter. You see one vehicle at a time.')}</p>
        <label className="field"><span>{t('Number plate')}</span><input value={plate} maxLength={20} autoCapitalize="characters" autoComplete="off" onChange={(e) => { setPlate(e.target.value); setFound(undefined); }} onKeyDown={(e) => { if (e.key === 'Enter') void check(); }} /></label>
        <button type="button" className="btn" disabled={busy} onClick={() => void check()}>{t('Check')}</button>
        {err && <p role="alert" className="error">{err}</p>}
        {found === null && <p role="status" className="chip warn">{t('Not registered')}</p>}
        {found && (
          <div className="parcel-card" role="status">
            <div className="row"><strong>{found.plate}</strong><span className="chip">{t('Registered')}</span></div>
            <p>{t('Flat')} {found.flat} · {found.ownerName}</p>
            <p>{[kindName(t, found.kind), found.make, found.colour].filter(Boolean).join(' · ')}</p>
            {(found.parking || found.sticker) && <p className="muted small">{[found.parking && `${t('Parking slot')}: ${found.parking}`, found.sticker && `${t('Sticker')}: ${found.sticker}`].filter(Boolean).join(' · ')}</p>}
          </div>
        )}
      </section>
    </div>
  );
}

function Registry({ me }: { me: Profile }) {
  const { t } = useI18n();
  const admin = me.role === 'societyAdmin';
  const [list, setList] = useState<Vehicle[] | null>(null);
  const [q, setQ] = useState('');
  useEffect(() => watchVehicles(me, setList, () => setList([])), [me.uid, me.societyId]);
  const shown = useMemo(() => filterVehicles(list ?? [], q), [list, q]);
  const room = freeSlot(list ?? [], flatKeyOf(me.flat)) > 0;
  return (
    <div className="stack">
      <h1>{t('Vehicles')}</h1>
      {me.role === 'resident' && <AddForm me={me} mine={list ?? []} room={room} />}
      <section className="card" aria-labelledby="vl-h">
        <h2 id="vl-h">{admin ? t('All vehicles') : t('My vehicles')}</h2>
        {admin && <label className="field"><span>{t('Search plate, flat or owner')}</span><input type="search" value={q} onChange={(e) => setQ(e.target.value)} /></label>}
        {list === null && <p className="muted">{t('Loading…')}</p>}
        {list !== null && shown.length === 0 && <p className="muted">{t('No vehicles registered.')}</p>}
        <ul className="plain-list parcel-list">{shown.map((v) => <VehicleCard key={v.id} me={me} v={v} />)}</ul>
      </section>
    </div>
  );
}

function Fields({ v, set, plate }: { v: VehicleInput; set: (k: keyof VehicleInput, x: string) => void; plate: boolean }) {
  const { t } = useI18n();
  return (
    <>
      {plate && <label className="field"><span>{t('Number plate')}</span><input value={v.plate} maxLength={20} autoCapitalize="characters" autoComplete="off" onChange={(e) => set('plate', e.target.value)} /></label>}
      <label className="field"><span>{t('Vehicle type')}</span>
        <select value={v.kind} onChange={(e) => set('kind', e.target.value)}><option value="car">{t('Car')}</option><option value="bike">{t('Bike')}</option><option value="other">{t('Other vehicle')}</option></select></label>
      <label className="field"><span>{t('Make and model (optional)')}</span><input value={v.make} maxLength={40} onChange={(e) => set('make', e.target.value)} /></label>
      <label className="field"><span>{t('Colour (optional)')}</span><input value={v.colour} maxLength={30} onChange={(e) => set('colour', e.target.value)} /></label>
      <label className="field"><span>{t('Parking slot (optional)')}</span><input value={v.parking} maxLength={20} onChange={(e) => set('parking', e.target.value)} /></label>
      <label className="field"><span>{t('Sticker or pass number (optional)')}</span><input value={v.sticker} maxLength={20} onChange={(e) => set('sticker', e.target.value)} /></label>
    </>
  );
}

function AddForm({ me, mine, room }: { me: Profile; mine: Vehicle[]; room: boolean }) {
  const { t } = useI18n();
  const [v, setV] = useState<VehicleInput>(EMPTY);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: keyof VehicleInput, x: string) => setV((o) => ({ ...o, [k]: x }));
  const save = async () => {
    setMsg(''); setErr('');
    if (!room) { setErr(t('A flat can register at most 3 vehicles. Remove one first.')); return; }
    const bad = checkVehicle(v);
    if (bad) { setErr(t(bad)); return; }
    const input = v;
    setV(EMPTY);
    setBusy(true);
    try { await addVehicle(me, input, mine); setMsg(t('Vehicle registered.')); } catch (e) { setErr(/at most/.test((e as Error).message) ? t('A flat can register at most 3 vehicles. Remove one first.') : t('Could not register. Is this plate already registered?')); } finally { setBusy(false); }
  };
  return (
    <section className="card" aria-labelledby="va-h">
      <h2 id="va-h">{t('Register a vehicle')}</h2>
      <p className="muted small">{t('Each flat can register up to 3 vehicles. The guard can check a plate at the gate and sees your flat, name and vehicle.')}</p>
      <Fields v={v} set={set} plate />
      <button type="button" className="btn" disabled={busy} onClick={() => void save()}>{t('Register vehicle')}</button>
      {msg && <p role="status" className="muted">{msg}</p>}
      {err && <p role="alert" className="error">{err}</p>}
    </section>
  );
}

function VehicleCard({ me, v }: { me: Profile; v: Vehicle }) {
  const { t } = useI18n();
  const [edit, setEdit] = useState(false);
  const [f, setF] = useState<VehicleInput>({ plate: v.plate, kind: v.kind, make: v.make, colour: v.colour, parking: v.parking, sticker: v.sticker });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: keyof VehicleInput, x: string) => setF((o) => ({ ...o, [k]: x }));
  const run = async (fn: () => Promise<void>) => { setErr(''); setBusy(true); try { await fn(); } catch (e) { setErr(t((e as Error).message || 'Could not save. Try again.')); } finally { setBusy(false); } };
  return (
    <li className="parcel-card">
      <div className="row"><strong>{v.plate}</strong><span className="chip">{kindName(t, v.kind)}</span></div>
      <p>{t('Flat')} {v.flat} · {v.ownerName}</p>
      {(v.make || v.colour) && <p>{[v.make, v.colour].filter(Boolean).join(' · ')}</p>}
      {(v.parking || v.sticker) && <p className="muted small">{[v.parking && `${t('Parking slot')}: ${v.parking}`, v.sticker && `${t('Sticker')}: ${v.sticker}`].filter(Boolean).join(' · ')}</p>}
      {!edit && (
        <div className="chips">
          <button type="button" className="btn ghost" aria-label={`${t('Edit')} ${v.plate}`} onClick={() => setEdit(true)}>{t('Edit')}</button>
          <button type="button" className="btn ghost" disabled={busy} aria-label={`${t('Remove vehicle')} ${v.plate}`} onClick={() => void run(() => removeVehicle(me, v))}>{t('Remove vehicle')}</button>
        </div>
      )}
      {edit && (
        <div className="stack">
          <Fields v={f} set={set} plate={false} />
          <div className="chips">
            <button type="button" className="btn" disabled={busy} onClick={() => void run(async () => { await updateVehicle(me, v, f); setEdit(false); })}>{t('Save changes')}</button>
            <button type="button" className="btn ghost" onClick={() => setEdit(false)}>{t('Close')}</button>
          </div>
        </div>
      )}
      {err && <p role="alert" className="error">{err}</p>}
    </li>
  );
}
