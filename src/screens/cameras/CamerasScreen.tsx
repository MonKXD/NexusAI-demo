import { useT } from '../../i18n/I18nProvider';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import type { Profile } from '../../auth/types';
import { createCamera, issuePairing, removeCamera, unpairCamera, watchCameras, watchLive, type Session, type ViewState } from '../../cameras/service';
import { MotionDetector, SAMPLE_H, SAMPLE_MS, SAMPLE_W, SENSITIVITY_TEXT, lumaOf, type Sensitivity } from '../../cameras/motion';
import { saveSnapshot } from '../../cameras/snapshot';
import { raiseAlert } from '../../utilities/service';
import { MAX_TILES, PAIR_MINUTES, cameraOnline, type Camera } from '../../cameras/types';
import { useMe } from '../complaints/shared';

const STATE_TEXT: Record<ViewState, string> = {
  connecting: 'Connecting…',
  live: 'Live',
  'no-answer': 'The camera phone did not answer. Check that its Cameras screen says "Sharing" and that it has a connection.',
  failed: 'The video could not connect. Some networks block direct video, because this app has no relay server. Try both devices on the same Wi-Fi.',
  ended: 'Stopped',
};

function LiveView({ me, cam, onClose, compact = false }: { me: Profile; cam: Camera; onClose: () => void; compact?: boolean }) {
  const tr = useT();
  const box = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<ViewState>('connecting');
  const [err, setErr] = useState('');
  const [note, setNote] = useState('');
  const [full, setFull] = useState(false);
  const [motionOn, setMotionOn] = useState(false);
  const [sens, setSens] = useState<Sensitivity>('medium');
  const [seen, setSeen] = useState<number | null>(null);
  const detector = useRef(new MotionDetector('medium'));
  useEffect(() => { detector.current.sensitivity = sens; }, [sens]);
  useEffect(() => {
    if (!motionOn || state !== 'live') return;
    detector.current.reset();
    const canvas = document.createElement('canvas');
    canvas.width = SAMPLE_W; canvas.height = SAMPLE_H;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const t = setInterval(() => {
      const v = video.current;
      if (!ctx || !v || !v.videoWidth) return;
      ctx.drawImage(v, 0, 0, SAMPLE_W, SAMPLE_H);
      const r = detector.current.push(lumaOf(ctx.getImageData(0, 0, SAMPLE_W, SAMPLE_H).data), Date.now());
      if (r.alert) {
        const at = Date.now();
        setSeen(at);
        void raiseAlert(me, { kind: 'motion', type: 'motionAlert', title: `Motion seen on ${cam.name}`, body: `Movement was seen on the ${cam.name} camera. This is a simple picture-change check, not AI, so it can be a shadow or a light change.` }, at);
      }
    }, SAMPLE_MS);
    return () => clearInterval(t);
  }, [motionOn, state, cam.name, me.uid]);
  useEffect(() => {
    let session: Session | null = null;
    let cancelled = false;
    watchLive(me, cam.id, (s) => { if (video.current) video.current.srcObject = s; }, setState)
      .then((s) => { if (cancelled) s.stop(); else session = s; })
      .catch(() => setErr(tr('Could not start watching. Check your connection.')));
    return () => { cancelled = true; session?.stop(); };
  }, [me.uid, me.societyId, cam.id]);
  useEffect(() => {
    const on = () => { const f = document.fullscreenElement === box.current; setFull(f); if (!f) { try { (screen.orientation as unknown as { unlock?: () => void })?.unlock?.(); } catch { /* not supported */ } } };
    document.addEventListener('fullscreenchange', on);
    return () => document.removeEventListener('fullscreenchange', on);
  }, []);
  const toggleFull = async () => {
    try {
      if (document.fullscreenElement) { await document.exitFullscreen(); return; }
      await box.current?.requestFullscreen();
      try { await (screen.orientation as unknown as { lock?: (o: string) => Promise<void> })?.lock?.('landscape'); } catch { /* landscape lock is not available everywhere: the picture still fills the screen */ }
    } catch { setNote(tr('Full screen is not available here.')); }
  };
  const snap = () => setNote(video.current && saveSnapshot(video.current, cam.name) ? tr('Picture saved to this device.') : tr('No picture to save yet.'));
  return (
    <div ref={box} className={`card cam-box${compact ? ' compact' : ''}${full ? ' full' : ''}`} role="region" aria-label={tr('Live view of {name}', { name: cam.name })}>
      <div className="row"><strong>{cam.name}</strong><span className={`chip ${state === 'live' ? 'ok' : state === 'connecting' ? 'muted' : 'bad'}`}>{state === 'live' ? tr('Live') : state === 'connecting' ? tr('Connecting') : tr('Not live')}</span></div>
      <video ref={video} className="cam-video" autoPlay playsInline muted aria-label={tr('Video from {name}', { name: cam.name })} />
      <p className="muted small" role="status">{err || STATE_TEXT[state]}</p>
      <div className="chips">
        <button type="button" className="btn ghost" onClick={snap} disabled={state !== 'live'}>{tr('Save picture')}</button>
        {typeof document !== 'undefined' && document.fullscreenEnabled && <button type="button" className="btn ghost" onClick={() => void toggleFull()}>{full ? tr('Exit full screen') : tr('Full screen')}</button>}
        <button type="button" className="btn ghost" onClick={onClose}>{tr('Stop watching')}</button>
      </div>
      {note && <p className="muted small" role="status">{note}</p>}
      {!compact && (
        <div className="stack">
          <label className="row"><input type="checkbox" checked={motionOn} onChange={(e) => { setMotionOn(e.target.checked); setSeen(null); }} /> <span>{tr('Motion watch')}</span></label>
          {motionOn && (
            <>
              <label className="field"><span>{tr('How sensitive')}</span><select value={sens} onChange={(e) => setSens(e.target.value as Sensitivity)}>{(['high', 'medium', 'low'] as Sensitivity[]).map((k) => <option key={k} value={k}>{SENSITIVITY_TEXT[k]}</option>)}</select></label>
              <p className="muted small">{tr('A simple check of how much the picture changes, not AI. Shadows, light changes and wind can set it off. It only works while this camera is open on this screen. The admin and facility manager get a notice, at most once an hour.')}</p>
            </>
          )}
          {seen !== null && <p role="alert" className="form-error">{tr('Motion seen at')} {new Date(seen).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', second: '2-digit' })}</p>}
        </div>
      )}
    </div>
  );
}

/** Every camera on one screen. Online cameras connect by themselves (the first few); the rest wait for a tap. */
function Dashboard({ me, cams, now }: { me: Profile; cams: Camera[]; now: number }) {
  const tr = useT();
  const [manual, setManual] = useState<string[]>([]);
  const [stopped, setStopped] = useState<string[]>([]);
  const online = cams.filter((c) => cameraOnline(c, now));
  const auto = online.slice(0, MAX_TILES).map((c) => c.id);
  const shown = (c: Camera) => cameraOnline(c, now) && !stopped.includes(c.id) && (auto.includes(c.id) || manual.includes(c.id));
  return (
    <section aria-label={tr('Camera dashboard')}>
      <p className="muted small">{online.length} {tr('of')} {cams.length} {tr('cameras online. Up to')} {MAX_TILES} {tr('connect by themselves to keep your phone and network light.')}</p>
      <div className="cam-grid">
        {cams.map((c) => shown(c) ? <LiveView key={c.id} me={me} cam={c} compact onClose={() => { setStopped((l) => [...l, c.id]); setManual((l) => l.filter((x) => x !== c.id)); }} /> : (
          <div key={c.id} className="card cam-box compact" role="region" aria-label={tr('{name} is not showing', { name: c.name })}>
            <div className="row"><strong>{c.name}</strong><span className={`chip ${cameraOnline(c, now) ? 'ok' : 'warn'}`}>{c.cameraUid === '' ? tr('No phone paired') : cameraOnline(c, now) ? tr('Online') : tr('Offline')}</span></div>
            <p className="muted small">{c.cameraUid === '' ? tr('Pair a phone first.') : cameraOnline(c, now) ? tr('Not connected.') : tr('The camera phone is not sharing.')}</p>
            {cameraOnline(c, now) && <button type="button" className="btn" onClick={() => { setStopped((l) => l.filter((x) => x !== c.id)); setManual((l) => [...l, c.id]); }}>{tr('Watch')}</button>}
          </div>
        ))}
      </div>
    </section>
  );
}

function CameraCard({ me, cam, admin, watching, onWatch, now }: { me: Profile; cam: Camera; admin: boolean; watching: boolean; onWatch: () => void; now: number }) {
  const tr = useT();
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [sure, setSure] = useState(false);
  const paired = cam.cameraUid !== '';
  const online = cameraOnline(cam, now);
  const run = (fn: () => Promise<void>, ok: string) => { setErr(''); setMsg(''); fn().then(() => setMsg(ok), (e: Error) => setErr(e.message || tr('Could not do that. Try again.'))); };
  return (
    <li className="card" aria-label={tr('Camera {name}', { name: cam.name })}>
      <div className="row"><strong>{cam.name}</strong><span className={`chip ${online ? 'ok' : 'warn'}`}>{!paired ? tr('No phone paired') : online ? tr('Online') : tr('Offline')}</span></div>
      {cam.location && <p className="small muted">{cam.location}</p>}
      {paired && !online && <p className="small muted">{tr('The camera phone is not sharing right now.')}</p>}
      <div className="chips">
        <button type="button" className="btn" onClick={onWatch} disabled={!online || watching}>{tr('Watch live')}</button>
        {admin && <button type="button" className="btn ghost" onClick={() => run(async () => { setCode(await issuePairing(me, cam)); }, '')}>{tr('New pairing code')}</button>}
        {admin && paired && <button type="button" className="btn ghost" onClick={() => run(() => unpairCamera(me, cam), 'Phone unpaired.')}>{tr('Unpair phone')}</button>}
        {admin && !sure && <button type="button" className="btn ghost" onClick={() => setSure(true)}>{tr('Remove camera')}</button>}
        {admin && sure && <button type="button" className="btn danger" onClick={() => run(() => removeCamera(me, cam), 'Camera removed.')}>{tr('Yes, remove')} {cam.name}</button>}
      </div>
      {code && (
        <p role="status" className="pass-code-box">{tr('Pairing code')} <strong className="pass-code" aria-label={tr('Pairing code {v1}', { v1: code.split('').join(' ') })}>{code}</strong><br /><span className="muted small">{tr('On the camera phone open Cameras, then "Use this phone as a camera", and type it. It works once and expires in')} {PAIR_MINUTES} {tr('minutes.')}</span></p>
      )}
      {msg && <p role="status" className="muted small">{msg}</p>}
      {err && <p role="alert" className="form-error">{err}</p>}
    </li>
  );
}

function Inner({ me }: { me: Profile }) {
  const tr = useT();
  const admin = me.role === 'societyAdmin';
  const [cams, setCams] = useState<Camera[] | null>(null);
  const [watchId, setWatchId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [place, setPlace] = useState('');
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [view, setView] = useState<'list' | 'all'>('list');
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(t); }, []);
  useEffect(() => watchCameras(me, setCams, () => { setCams([]); setErr(tr('Could not load the cameras.')); }), [me.uid, me.societyId]);
  const add = (e: FormEvent) => {
    e.preventDefault(); setErr(''); setMsg('');
    if (!name.trim() || name.trim().length > 60) { setErr(tr('Give the camera a name of up to 60 letters.')); return; }
    const [n, pl] = [name, place];
    setName(''); setPlace('');
    createCamera(me, n, pl).then(() => setMsg(tr('Camera added. Make a pairing code for it.')), () => { setName(n); setPlace(pl); setErr(tr('Could not add the camera. Try again.')); });
  };
  useEffect(() => { setNow(Date.now()); }, [cams]);
  const watching = cams?.find((c) => c.id === watchId) ?? null;
  return (
    <>
      <h1>{tr('Cameras')}</h1>
      <p className="muted small">{tr('Live view only: nothing is recorded or saved. A phone placed at the spot becomes the camera, and it sends video straight to the person watching. There is no sound. Keep the camera phone\'s app open, on power, with the screen on. Direct video can fail on some mobile networks because there is no relay server.')}</p>
      {err && <p role="alert" className="form-error">{err}</p>}
      {msg && <p role="status" className="muted">{msg}</p>}
      {!!cams?.length && (
        <div className="chips" role="group" aria-label={tr('View')}>
          <button type="button" className={`btn ${view === 'list' ? '' : 'ghost'}`} aria-pressed={view === 'list'} onClick={() => setView('list')}>{tr('List')}</button>
          <button type="button" className={`btn ${view === 'all' ? '' : 'ghost'}`} aria-pressed={view === 'all'} onClick={() => { setWatchId(null); setView('all'); }}>{tr('Dashboard: all cameras')}</button>
        </div>
      )}
      {view === 'all' && cams && cams.length > 0 && <Dashboard me={me} cams={cams} now={now} />}
      {view === 'list' && watching && <LiveView key={watching.id} me={me} cam={watching} onClose={() => setWatchId(null)} />}
      {cams === null && <p className="muted">{tr('Loading…')}</p>}
      {cams?.length === 0 && !err && <p className="muted">{tr('No cameras yet.')}{admin ? tr(' Add one below.') : tr(' The society admin adds them.')}</p>}
      {view === 'list' && <ul className="plain-list bills">{cams?.map((c) => <CameraCard key={c.id} me={me} cam={c} admin={admin} watching={watchId === c.id} onWatch={() => setWatchId(c.id)} now={now} />)}</ul>}
      {admin && (
        <form className="card" onSubmit={add} aria-label={tr('Add a camera')}>
          <h2>{tr('Add a camera')}</h2>
          <label className="field"><span>{tr('Camera name')}</span><input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder={tr('Main gate')} /></label>
          <label className="field"><span>{tr('Place (optional)')}</span><input value={place} maxLength={60} onChange={(e) => setPlace(e.target.value)} placeholder={tr('Block A entrance')} /></label>
          <button type="submit" className="btn">{tr('Add camera')}</button>
        </form>
      )}
      <p className="small"><Link to="/camera-phone">{tr('Use this phone as a camera')}</Link></p>
    </>
  );
}

export function CamerasScreen() {
  const me = useMe();
  if (!me) return null;
  return <Inner me={me} />;
}
