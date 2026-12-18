import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { defaultCoverFor } from '../../amenities/defaultCover';
import { photoToCover } from '../../amenities/image';
import type { Profile } from '../../auth/types';
import { calendarUrl } from '../../google/calendar';
import { bookingProblem, bookSlot, cancelBooking, saveAmenity, watchAmenities, watchBookings, watchCounts } from '../../amenities/service';
import { checkAmenity, localDate, monthGrid, nextDays, slotId, slotTone, slotViews, type Amenity, type Booking } from '../../amenities/types';
import { useMe } from '../complaints/shared';

const dayLabel = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });

/** The admin's photo, else an AI-generated sample image, else a plain cream-and-brown placeholder. */
function Cover({ a, big }: { a: Amenity; big?: boolean }) {
  const sample = a.cover ? null : defaultCoverFor(a.name);
  const src = a.cover || sample;
  return (
    <div className={`cover${big ? ' big' : ''}${src ? '' : ' empty'}`}>
      {src && <img src={src} alt={a.cover ? `${a.name} cover photo` : `${a.name} sample image`} loading="lazy" />}
      <span className="cover-name">{a.name}</span>
      <span className="chip cover-cap">Up to {a.capacity} per slot</span>
      {sample && <span className="cover-ai">AI-generated sample · admin can upload a real photo</span>}
    </div>
  );
}

function BookingList({ items, onCancel, showPerson }: { items: Booking[] | null; onCancel?: (b: Booking) => void; showPerson?: boolean }) {
  const today = localDate(new Date());
  const live = (items ?? []).filter((b) => b.status === 'booked' && b.date >= today);
  return (
    <>
      {items === null && <p className="muted">Loading…</p>}
      {items && live.length === 0 && <p className="muted">No upcoming bookings.</p>}
      <ul className="plain-list">
        {live.map((b) => (
          <li key={b.id} aria-label={`Booking ${b.amenityName} ${b.date} ${b.start}`}>
            <strong>{b.amenityName}</strong> · {dayLabel(b.date)} {b.start}–{b.end}
            {showPerson && <span className="muted small"> · {b.name}, flat {b.flat}</span>}
            {onCancel && (
              <div className="chips">
                {calendarUrl({ title: b.amenityName, date: b.date, start: b.start, end: b.end, details: `Booked in the Nexus AI app for flat ${b.flat}.` }) && (
                  <a className="btn ghost" href={calendarUrl({ title: b.amenityName, date: b.date, start: b.start, end: b.end, details: `Booked in the Nexus AI app for flat ${b.flat}.` }) ?? undefined} target="_blank" rel="noopener noreferrer" aria-label={`Add ${b.amenityName} ${b.date} to Google Calendar`}>Add to Google Calendar</a>
                )}
                <button type="button" className="btn ghost" onClick={() => onCancel(b)}>Cancel booking</button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

function AmenityForm({ me, existing, onDone }: { me: Profile; existing: Amenity | null; onDone: () => void }) {
  const [name, setName] = useState(existing?.name ?? '');
  const [open, setOpen] = useState(existing?.openTime ?? '06:00');
  const [close, setClose] = useState(existing?.closeTime ?? '22:00');
  const [mins, setMins] = useState(String(existing?.slotMinutes ?? 60));
  const [cap, setCap] = useState(String(existing?.capacity ?? 1));
  const [active, setActive] = useState(existing?.active ?? true);
  const [cover, setCover] = useState(existing?.cover ?? '');
  const [err, setErr] = useState('');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const a = { name, openTime: open, closeTime: close, slotMinutes: Number(mins), capacity: Number(cap), active, cover };
    const problem = checkAmenity(a);
    if (problem) return setErr(problem);
    try { await saveAmenity(me, existing?.id ?? null, a); onDone(); } catch { setErr('Could not save. Try again.'); }
  };
  return (
    <form className="card" onSubmit={submit} aria-label={existing ? `Edit ${existing.name}` : 'Add amenity'}>
      <h2>{existing ? `Edit ${existing.name}` : 'Add an amenity'}</h2>
      {err && <p role="alert" className="form-error">{err}</p>}
      <label className="field"><span>Name</span><input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="Clubhouse, tennis court…" /></label>
      <label className="field"><span>Opens</span><input type="time" value={open} onChange={(e) => setOpen(e.target.value)} /></label>
      <label className="field"><span>Closes</span><input type="time" value={close} onChange={(e) => setClose(e.target.value)} /></label>
      <label className="field"><span>Slot length (minutes)</span><input value={mins} onChange={(e) => setMins(e.target.value)} inputMode="numeric" /></label>
      <label className="field"><span>People per slot</span><input value={cap} onChange={(e) => setCap(e.target.value)} inputMode="numeric" /></label>
      <div className="field">
        <span>Cover photo (optional)</span>
        {cover && <div className="cover"><img src={cover} alt="Cover photo preview" /></div>}
        <input type="file" accept="image/*" aria-label="Cover photo file" onChange={(e) => { const f = e.target.files?.[0]; if (!f) return; setErr(''); photoToCover(f).then(setCover).catch((x: Error) => setErr(x.message)); }} />
        {cover && <button type="button" className="btn ghost" onClick={() => setCover('')}>Remove cover photo</button>}
        <span className="muted small">The photo is shrunk on this device to about 100 KB before saving.</span>
      </div>
      <label className="check"><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> Open for booking</label>
      <div className="chips"><button type="submit" className="btn">Save amenity</button><button type="button" className="btn ghost" onClick={onDone}>Close</button></div>
    </form>
  );
}

export function AmenitiesScreen() {
  const me = useMe();
  if (!me) return null;
  return <Inner me={me} />;
}

function Inner({ me }: { me: Profile }) {
  const isAdmin = me.role === 'societyAdmin';
  const isResident = me.role === 'resident';
  const days = useMemo(() => nextDays(new Date(), 15), []);
  const [amenities, setAmenities] = useState<Amenity[] | null>(null);
  const [bookings, setBookings] = useState<Booking[] | null>(null);
  const [counts, setCounts] = useState<Map<string, number>>(new Map());
  const [pick, setPick] = useState('');
  const [date, setDate] = useState(days[0]);
  const [confirmFor, setConfirmFor] = useState<{ start: string; end: string } | null>(null);
  const [done, setDone] = useState<{ name: string; date: string; start: string; end: string; ref: string } | null>(null);
  const [month, setMonth] = useState(() => { const n = new Date(); return { y: n.getFullYear(), m: n.getMonth() }; });
  const [editing, setEditing] = useState<Amenity | 'new' | null>(null);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const cells = useMemo(() => monthGrid(month.y, month.m, new Date(), 14), [month]);
  const shift = (mo: { y: number; m: number }, d: number) => { const x = new Date(mo.y, mo.m + d, 1); return { y: x.getFullYear(), m: x.getMonth() }; };
  const idx = (y: number, m: number) => y * 12 + m;
  const nowD = new Date(); const horizon = new Date(nowD.getFullYear(), nowD.getMonth(), nowD.getDate() + 14);
  const canPrev = idx(month.y, month.m) > idx(nowD.getFullYear(), nowD.getMonth());
  const canNext = idx(month.y, month.m) < idx(horizon.getFullYear(), horizon.getMonth());

  useEffect(() => {
    const a = watchAmenities(me, setAmenities, () => setAmenities([]));
    const b = watchBookings(me, setBookings, () => setBookings([]));
    return () => { a(); b(); };
  }, [me.uid]);
  useEffect(() => watchCounts(me, date, setCounts, () => setCounts(new Map())), [me.uid, date]);

  const bookable = (amenities ?? []).filter((a) => a.active);
  const current = bookable.find((a) => a.id === pick) ?? bookable[0];
  const mine = useMemo(() => new Set((bookings ?? []).filter((b) => b.status === 'booked' && b.uid === me.uid).map((b) => slotId(b.amenityId, b.date, b.start))), [bookings, me.uid]);
  const views = current ? slotViews(current, date, counts, mine, new Date()) : [];

  const book = async (start: string, end: string) => {
    if (!current) return; setErr(''); setMsg('');
    try { await bookSlot(me, current, date, start, end); setConfirmFor(null); setMsg(`Booked ${current.name} on ${dayLabel(date)}, ${start}–${end}.`); setDone({ name: current.name, date, start, end, ref: `${slotId(current.id, date, start)}_${me.uid}`.slice(0, 80) }); } catch (e) { setErr(bookingProblem(e)); }
  };
  const cancel = async (b: Booking) => { setErr(''); setMsg(''); try { await cancelBooking(me, b); setMsg('Booking cancelled.'); } catch (e) { setErr(bookingProblem(e)); } };

  return (
    <>
      <h1>Amenities</h1>
      {err && <p role="alert" className="form-error">{err}</p>}
      {msg && <p role="status" className="muted">{msg}</p>}
      {amenities === null && <p className="muted">Loading…</p>}
      {amenities && bookable.length === 0 && <p className="muted">{isAdmin ? 'No amenities yet. Add the first one below.' : 'Your society has not set up any amenities yet.'}</p>}

      {isResident && bookable.length > 0 && (
        <section aria-labelledby="fac-h" className="stack">
          <h2 id="fac-h">Choose a facility</h2>
          <div className="grid-cards">
            {bookable.map((a) => (
              <button key={a.id} type="button" className="tile-card" aria-pressed={current?.id === a.id} onClick={() => setPick(a.id)}>
                <Cover a={a} />
                <span className="muted small">{a.openTime}–{a.closeTime} · {a.slotMinutes} min slots</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {isResident && current && (
        <section className="card" aria-labelledby="book-h">
          <h2 id="book-h">Book {current.name}</h2>
          <Cover a={current} big />
          <div className="book-cols">
          <div className="stack">
          <div className="cal-head">
            <strong>{new Date(month.y, month.m, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</strong>
            <span className="chips">
              <button type="button" className="btn ghost" onClick={() => setMonth(shift(month, -1))} disabled={!canPrev}>Previous month</button>
              <button type="button" className="btn ghost" onClick={() => setMonth(shift(month, 1))} disabled={!canNext}>Next month</button>
            </span>
          </div>
          <div className="cal" role="group" aria-label="Pick a day">
            {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((d) => <span key={d} className="cal-dow">{d}</span>)}
            {cells.map((c) => c.inMonth
              ? <button key={c.date} type="button" className="cal-day" disabled={!c.selectable} aria-pressed={c.date === date} aria-label={dayLabel(c.date)} onClick={() => setDate(c.date)}>{c.day}</button>
              : <span key={c.date} className="cal-day out" aria-hidden="true" />)}
          </div>
          <p className="muted small">You can book up to {days.length - 1} days ahead. Booking needs an internet connection.</p>
          </div>
          <div className="stack">
          <h3>Pick a time on {dayLabel(date)}</h3>
          <div className="legend" aria-hidden="true">
            <span><i className="dot free" />Free</span><span><i className="dot busy" />Filling up</span><span><i className="dot full" />Full</span><span><i className="dot mine" />Yours</span>
          </div>
          <div className="slot-grid">
            {views.map((v) => {
              const tone = slotTone(v, current.capacity);
              const free = current.capacity - v.taken;
              return (
                <button key={v.slot.start} type="button" className={`slot tone-${tone}`} aria-label={`Slot ${v.slot.start}`}
                  disabled={tone === 'full' || tone === 'past' || tone === 'mine'} onClick={() => setConfirmFor({ start: v.slot.start, end: v.slot.end })}>
                  <strong>{v.slot.start}–{v.slot.end}</strong>
                  <small>{tone === 'mine' ? 'You booked this' : tone === 'past' ? 'Past' : tone === 'full' ? 'Full' : `${free} of ${current.capacity} free`}</small>
                </button>
              );
            })}
          </div>
          {confirmFor && (
            <div className="pass-card" role="group" aria-label="Confirm booking">
              <strong>{current.name} · {dayLabel(date)}, {confirmFor.start}–{confirmFor.end}</strong>
              <div className="chips">
                <button type="button" className="btn" onClick={() => void book(confirmFor.start, confirmFor.end)}>Book {confirmFor.start}</button>
                <button type="button" className="btn ghost" onClick={() => setConfirmFor(null)}>Not now</button>
              </div>
            </div>
          )}
          {done && (
            <div className="pass-card confirm" role="status" aria-label="Booking confirmed">
              <strong>Booking confirmed</strong>
              <dl className="pass-facts">
                <div><dt>Facility</dt><dd>{done.name}</dd></div>
                <div><dt>Date</dt><dd>{dayLabel(done.date)}</dd></div>
                <div><dt>Time</dt><dd>{done.start}–{done.end}</dd></div>
                <div><dt>Booked for</dt><dd>{me.name}, flat {me.flat}</dd></div>
              </dl>
              <div className="chips"><button type="button" className="btn ghost" onClick={() => void navigator.clipboard?.writeText(done.ref).catch(() => undefined)}>Copy booking id</button><code className="pass-code">{done.ref}</code></div>
            </div>
          )}
          </div>
          </div>
        </section>
      )}

      {(isResident || isAdmin) && (
        <section className="card" aria-labelledby="mybk-h">
          <h2 id="mybk-h">{isAdmin ? 'All bookings' : 'My bookings'}</h2>
          <BookingList items={bookings} showPerson={isAdmin} onCancel={isResident ? (b) => void cancel(b) : undefined} />
        </section>
      )}

      {isAdmin && (
        <>
          <section className="card" aria-labelledby="mng-h">
            <h2 id="mng-h">Manage amenities</h2>
            <ul className="plain-list">
              {(amenities ?? []).map((a) => (
                <li key={a.id}>
                  <strong>{a.name}</strong> {!a.active && <span className="chip warn">Closed</span>}<br />
                  <span className="muted small">{a.openTime}–{a.closeTime} · {a.slotMinutes} min · {a.capacity} per slot</span>
                  <div className="chips"><button type="button" className="btn ghost" onClick={() => setEditing(a)}>Edit {a.name}</button></div>
                </li>
              ))}
            </ul>
            {!editing && <button type="button" className="btn" onClick={() => setEditing('new')}>Add amenity</button>}
          </section>
          {editing && <AmenityForm key={editing === 'new' ? 'new' : editing.id} me={me} existing={editing === 'new' ? null : editing} onDone={() => setEditing(null)} />}
        </>
      )}
      {!isResident && !isAdmin && <p className="muted">Amenity booking is for residents. The society admin manages the list.</p>}
    </>
  );
}
