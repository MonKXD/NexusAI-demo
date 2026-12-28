import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ROLE_LABEL, type Profile } from '../../auth/types';
import { useT } from '../../i18n/I18nProvider';
import { ClockHint } from './ClockHint';
import { raiseSosSlot, saveEmergency, watchEmergency } from '../../sos/service';
import { MAX_NUMBERS, NATIONAL, SOS_ROLES, checkNumber, sosSlot, telHref, timings, type EmergencyNumber, type SosRole } from '../../sos/types';
import { useMe } from '../complaints/shared';
import { WhoIsComing, useSosReplies } from './SosReplies';
import { ShareLocation } from './SosLocation';

export function SosScreen() {
  const me = useMe();
  if (!me) return null;
  return <Inner me={me} />;
}

type Phase = 'idle' | 'holding' | 'countdown' | 'sending' | 'sent' | 'failed';

function Inner({ me }: { me: Profile }) {
  const t = useT();
  const tm = timings();
  const [phase, setPhase] = useState<Phase>('idle');
  const [left, setLeft] = useState(tm.cancel);
  const [mine, setMine] = useState<EmergencyNumber[] | null>(null);
  const all = useSosReplies(me.role === 'visitor' ? null : me);
  const replies = all && all.filter((r) => r.senderUid === me.uid);
  const [sentSlot, setSentSlot] = useState(0);
  const [told, setTold] = useState<SosRole[]>([]);
  const [trying, setTrying] = useState(false);
  const attempt = useRef(0); // an answer that belongs to an SOS the person has already closed is ignored
  const close = () => { attempt.current++; setPhase('idle'); };
  const names = (sent: boolean) => SOS_ROLES.filter((r) => told.includes(r) === sent).map((r) => t(ROLE_LABEL[r])).join(', ');
  const holdTimer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => watchEmergency(me, setMine, () => setMine([])), [me.uid, me.societyId]);
  useEffect(() => () => clearTimeout(holdTimer.current), []);

  const startHold = () => {
    if (phase !== 'idle') return;
    setPhase('holding');
    holdTimer.current = setTimeout(() => { setLeft(tm.cancel); setPhase('countdown'); }, tm.hold);
  };
  const endHold = () => { if (phase === 'holding') { clearTimeout(holdTimer.current); setPhase('idle'); } };

  useEffect(() => {
    if (phase !== 'countdown') return;
    if (left <= 0) {
      setPhase('sending');
      const now = Date.now();
      setSentSlot(sosSlot(now));
      setTold([]); setTrying(true);
      const mineNow = ++attempt.current, current = () => attempt.current === mineNow;
      // "Sent" as soon as the first of them has been told; the others are still being tried.
      void raiseSosSlot(me, now, undefined, (roles, slot) => { if (current()) { setTold(roles); setSentSlot(slot); setPhase('sent'); } })
        .then((r) => { if (current()) { setTrying(false); if (!r.count) setPhase('failed'); } })
        .catch(() => { if (current()) { setTrying(false); setPhase((p) => (p === 'sent' ? p : 'failed')); } });
      return;
    }
    const id = setTimeout(() => setLeft((l) => l - 1), 1000);
    return () => clearTimeout(id);
  }, [phase, left, me]);

  return (
    <div className="stack">
      <h1>{t('SOS')}</h1>
      <p className="sos-warn" role="note"><strong>{t('This does not replace calling the emergency services.')}</strong> {t('In danger, call 100, 101 or 102 first. SOS tells your society\'s admin, facility manager and guard, and only works with an internet connection.')}</p>

      <section className="card" aria-labelledby="sos-call-h">
        <h2 id="sos-call-h">{t('Call now')}</h2>
        <ul className="plain-list sos-numbers">
          {NATIONAL.map((n) => <Num key={n.phone} n={n} />)}
          {mine?.map((n) => <Num key={n.label + n.phone} n={n} />)}
        </ul>
        <p className="muted small"><Link to="/contacts">{t('More contacts: doctors, plumbers…')}</Link></p>
        {mine === null && <p className="muted small">{t('Loading your society\'s numbers…')}</p>}
      </section>

      <WhoIsComing replies={replies} />

      <section className="card" aria-labelledby="sos-btn-h">
        <h2 id="sos-btn-h">{t('Alert my society')}</h2>
        {phase === 'idle' || phase === 'holding' ? (
          <>
            <button type="button" className={`sos-btn ${phase === 'holding' ? 'holding' : ''}`} style={{ ['--hold' as string]: `${tm.hold}ms` }}
              aria-describedby="sos-how"
              onPointerDown={(e) => { e.preventDefault(); startHold(); }} onPointerUp={endHold} onPointerLeave={endHold} onPointerCancel={endHold} onContextMenu={(e) => e.preventDefault()}
              onKeyDown={(e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); startHold(); } }}
              onKeyUp={(e) => { if (e.key === ' ' || e.key === 'Enter') endHold(); }}>
              {phase === 'holding' ? t('Keep holding…') : t('Hold to send SOS')}
            </button>
            <p id="sos-how" className="muted small">{t('Press and hold for 2 seconds. You will then have {n} seconds to cancel before anything is sent.', { n: tm.cancel })}</p>
          </>
        ) : null}
        {phase === 'countdown' && (
          <div role="alert" className="sos-count">
            <p><strong>{t('Sending SOS in {n} seconds', { n: left })}</strong></p>
            <button type="button" className="btn" onClick={() => setPhase('idle')}>{t('Cancel. I do not need help')}</button>
          </div>
        )}
        {phase === 'sending' && <p role="status">{t('Sending…')}</p>}
        {phase === 'sent' && (
          <div role="status" className="sos-done">
            <p><strong>{told.length === SOS_ROLES.length ? t('SOS sent to your society\'s admin, facility manager and guard.') : t('SOS sent to your society. Told so far: {who}.', { who: names(true) })}</strong>{' '}
              {told.length < SOS_ROLES.length && <>{trying ? t('Still trying to tell: {who}.', { who: names(false) }) : t('Could not confirm: {who}. Call them if you can.', { who: names(false) })}{' '}</>}
              {!replies?.length && t('Nobody has confirmed they saw it yet. Keep calling the numbers above if you are in danger.')}</p>
            <button type="button" className="btn ghost" onClick={close}>{t('Done')}</button>
          </div>
        )}
        {phase === 'failed' && (
          <div role="alert" className="sos-fail">
            <p><strong>{t('SOS was NOT sent.')}</strong> {t('Check your internet connection, or you may have already sent one in the last 2 minutes. Call the numbers above now.')}</p>
            <ClockHint />
            <button type="button" className="btn ghost" onClick={close}>{t('Back')}</button>
          </div>
        )}
      </section>

      {phase === 'sent' && <ShareLocation key={sentSlot} me={me} slot={sentSlot} />}

      {me.role === 'societyAdmin' && mine && <Editor me={me} initial={mine} />}
    </div>
  );
}

function Num({ n }: { n: EmergencyNumber }) {
  const t = useT();
  return <li className="row"><span>{t(n.label)}</span><a className="btn ghost" href={telHref(n.phone)} aria-label={`${t('Call')} ${n.label} ${n.phone}`}>{n.phone}</a></li>;
}

function Editor({ me, initial }: { me: Profile; initial: EmergencyNumber[] }) {
  const t = useT();
  const [list, setList] = useState(initial);
  const [label, setLabel] = useState('');
  const [phone, setPhone] = useState('');
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  useEffect(() => setList(initial), [initial]);
  const persist = async (next: EmergencyNumber[]) => {
    setErr(''); setMsg('');
    try { await saveEmergency(me, next); setList(next); setMsg(t('Saved')); } catch { setErr(t('Could not save. Try again.')); }
  };
  const add = async () => {
    const bad = checkNumber(label, phone);
    if (bad) return setErr(t(bad));
    if (list.length >= MAX_NUMBERS) return setErr(t('You can add up to {n} numbers.', { n: MAX_NUMBERS }));
    await persist([...list, { label: label.trim(), phone: phone.trim() }]);
    setLabel(''); setPhone('');
  };
  return (
    <section className="card" aria-labelledby="sos-edit-h">
      <h2 id="sos-edit-h">{t('Society emergency numbers')}</h2>
      <p className="muted small">{t('Police, fire and ambulance are always shown. Add your guard room, nearest doctor or hospital.')}</p>
      <ul className="plain-list">
        {list.map((n, i) => <li key={n.label + n.phone} className="row"><span>{n.label} · {n.phone}</span><button type="button" className="btn ghost" aria-label={`${t('Remove')} ${n.label}`} onClick={() => persist(list.filter((_, j) => j !== i))}>{t('Remove')}</button></li>)}
      </ul>
      <label className="field"><span>{t('Name')}</span><input value={label} maxLength={40} onChange={(e) => setLabel(e.target.value)} placeholder="Guard room" /></label>
      <label className="field"><span>{t('Phone number')}</span><input value={phone} maxLength={20} inputMode="tel" onChange={(e) => setPhone(e.target.value)} placeholder="98765 43210" /></label>
      <button type="button" className="btn" onClick={add}>{t('Add number')}</button>
      {err && <p role="alert" className="error">{err}</p>}
      {msg && <p role="status" className="muted">{msg}</p>}
    </section>
  );
}
