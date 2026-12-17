import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type { Profile } from '../../auth/types';
import { addSlot, assignPassToBay, assignSlot, filterSlots, markSlot, removeSlot, summarise, watchParking, type ParkingFilter, type ParkingSlot } from '../../parking/service';
import { watchPasses } from '../../visitors/service';
import { passStatus, type Pass } from '../../visitors/types';
import { useMe } from '../complaints/shared';

export function ParkingScreen() {
  const me = useMe();
  if (!me) return null;
  return <Inner me={me} />;
}

function Inner({ me }: { me: Profile }) {
  const [slots, setSlots] = useState<ParkingSlot[] | null>(null);
  const [passes, setPasses] = useState<Pass[]>([]);
  const [label, setLabel] = useState('');
  const [kind, setKind] = useState<'resident' | 'visitor'>('resident');
  const [flat, setFlat] = useState('');
  const [typeF, setTypeF] = useState<'all' | 'resident' | 'visitor'>('all');
  const [statusF, setStatusF] = useState<ParkingFilter>('all');
  const [q, setQ] = useState('');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [pick, setPick] = useState<Record<string, string>>({});
  const [err, setErr] = useState('');
  const isAdmin = me.role === 'societyAdmin';
  const isGuard = me.role === 'guard';
  useEffect(() => watchParking(me, setSlots, () => setSlots([])), [me.uid]);
  useEffect(() => (isGuard ? watchPasses(me, setPasses, () => setPasses([])) : undefined), [me.uid, isGuard]);

  const run = async (fn: () => Promise<void>) => { setErr(''); try { await fn(); } catch { setErr('Could not save. Try again.'); } };
  const add = (e: FormEvent) => { e.preventDefault(); if (!label.trim()) return setErr('Give the slot a label like A-12.'); if (kind === 'resident' && !flat.trim()) return setErr('Enter the flat this slot belongs to.'); void run(async () => { await addSlot(me, label, kind, flat); setLabel(''); setFlat(''); }); };

  const all = slots ?? [];
  const sum = summarise(all);
  const shown = filterSlots(all, typeF, statusF, q);
  const mineFlat = all.filter((s) => s.kind === 'resident' && s.flat.toLowerCase() === me.flat.toLowerCase());
  // Passes the guard can put on a bay: valid right now and not already on a bay.
  const now = Date.now();
  const onBay = useMemo(() => new Set(all.map((s) => s.passId).filter(Boolean)), [all]);
  const usable = passes.filter((p) => passStatus(p, now) === 'valid' && !onBay.has(p.id));

  return (
    <>
      <h1>Parking</h1>
      {err && <p role="alert" className="form-error">{err}</p>}
      <p className="muted small">Marked by hand (manual). Parking sensors can be added later; until then this is not live data.</p>
      {slots === null && <p className="muted">Loading…</p>}

      {slots && (
        <div className="counts" aria-label="Parking summary">
          <div className="count-box"><b>{sum.total}</b><span>Total slots</span></div>
          <div className="count-box"><b>{sum.free}</b><span>Free</span></div>
          <div className="count-box"><b>{sum.inUse}</b><span>In use</span></div>
          <div className="count-box"><b>{sum.visitorFree}/{sum.visitorTotal}</b><span>Visitor slots free</span></div>
        </div>
      )}

      {!isAdmin && !isGuard && slots && (
        <section className="card" aria-labelledby="myslot-h">
          <h2 id="myslot-h">My parking</h2>
          {mineFlat.length === 0 ? <p className="muted">No parking slot is assigned to your flat yet. Ask the society admin.</p>
            : <ul className="plain-list">{mineFlat.map((s) => <li key={s.id}><strong>{s.label}</strong> · Flat {s.flat}</li>)}</ul>}
        </section>
      )}

      {slots && slots.length > 0 && (
        <section className="card" aria-labelledby="bays-h">
          <h2 id="bays-h">Bays</h2>
          <div className="pills" role="group" aria-label="Slot type">
            {(['all', 'visitor', 'resident'] as const).map((t) => <button key={t} type="button" className="pill" aria-pressed={typeF === t} onClick={() => setTypeF(t)}>{t === 'all' ? 'All types' : t === 'visitor' ? 'Visitor' : 'Resident'}</button>)}
          </div>
          <div className="pills" role="group" aria-label="Slot status">
            {(['all', 'free', 'inuse'] as const).map((t) => <button key={t} type="button" className="pill" aria-pressed={statusF === t} onClick={() => setStatusF(t)}>{t === 'all' ? 'Any status' : t === 'free' ? 'Free' : 'In use'}</button>)}
          </div>
          <label className="field"><span>Search slot, flat or visitor</span><input type="search" value={q} onChange={(e) => setQ(e.target.value)} /></label>
          {shown.length === 0 && <p className="muted">No slot matches.</p>}
          <div className="grid-cards">
            {shown.map((s) => (
              <div key={s.id} className={`bay${s.occupied ? ' inuse' : ''}`} role="group" aria-label={`${s.kind === 'visitor' ? 'Visitor' : 'Resident'} slot ${s.label}`}>
                <div className="row"><strong>{s.label}</strong><span className={`chip ${s.occupied ? 'warn' : 'ok'}`}>{s.occupied ? 'In use' : 'Free'}</span></div>
                <span className="muted small">{s.kind === 'visitor' ? 'Visitor bay' : `Flat ${s.flat || '--'}`}</span>
                {s.occupied && (s.visitorName || s.note) && <span className="small">{s.visitorName}{s.visitorName && s.note ? ' · ' : ''}{s.note}</span>}

                {isGuard && s.kind === 'visitor' && (s.occupied
                  ? <button type="button" className="btn ghost" onClick={() => void run(() => markSlot(me, s, false, ''))}>Mark {s.label} free</button>
                  : <div className="stack">
                      {usable.length > 0 && (
                        <label className="field"><span>Visitor pass for {s.label}</span>
                          <select value={pick[s.id] ?? ''} onChange={(e) => setPick({ ...pick, [s.id]: e.target.value })}>
                            <option value="">No pass (walk-in)</option>
                            {usable.map((p) => <option key={p.id} value={p.id}>{p.visitorName} · Flat {p.flat}</option>)}
                          </select>
                        </label>)}
                      <label className="field"><span>Vehicle note for {s.label}</span><input maxLength={40} value={notes[s.id] ?? ''} onChange={(e) => setNotes({ ...notes, [s.id]: e.target.value })} placeholder="Plate or flat visited" /></label>
                      <button type="button" className="btn ghost" onClick={() => void run(async () => {
                        const p = usable.find((x) => x.id === pick[s.id]);
                        if (p) await assignPassToBay(me, s, p, notes[s.id] ?? ''); else await markSlot(me, s, true, notes[s.id] ?? '');
                        setNotes({ ...notes, [s.id]: '' }); setPick({ ...pick, [s.id]: '' });
                      })}>Mark {s.label} in use</button>
                    </div>)}

                {isAdmin && s.kind === 'resident' && (
                  <label className="field"><span>Flat for {s.label}</span><input defaultValue={s.flat} onBlur={(e) => { const v = e.target.value.trim(); if (v !== s.flat) void run(() => assignSlot(me, s, v)); }} /></label>)}
                {isAdmin && <button type="button" className="btn ghost" onClick={() => void run(() => removeSlot(me, s))}>Remove {s.label}</button>}
              </div>
            ))}
          </div>
        </section>
      )}

      {isAdmin && slots && (
        <form className="card" onSubmit={add} aria-label="Add parking slot">
          <h2>Add a slot</h2>
          <label className="field"><span>Slot label</span><input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={20} /></label>
          <label className="field"><span>Slot type</span>
            <select value={kind} onChange={(e) => setKind(e.target.value as 'resident' | 'visitor')}><option value="resident">Resident</option><option value="visitor">Visitor</option></select>
          </label>
          {kind === 'resident' && <label className="field"><span>Flat</span><input value={flat} onChange={(e) => setFlat(e.target.value)} maxLength={20} /></label>}
          <button type="submit" className="btn">Add slot</button>
        </form>
      )}
    </>
  );
}
