import { useT } from '../../i18n/I18nProvider';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import type { Profile } from '../../auth/types';
import { PairingError, claimCamera, hostCamera, watchMyCamera, type HostHandle } from '../../cameras/service';
import type { Camera } from '../../cameras/types';
import { useMe } from '../complaints/shared';

const key = (me: Profile) => `nexus.cameraId.${me.societyId}.${me.uid}`;
const lensKey = (me: Profile) => `nexus.cameraLens.${me.uid}`;
const storedLens = (me: Profile): 'environment' | 'user' => { try { return localStorage.getItem(lensKey(me)) === 'user' ? 'user' : 'environment'; } catch { return 'environment'; } };
const stored = (me: Profile) => { try { return localStorage.getItem(key(me)) ?? ''; } catch { return ''; } };

function Sharing({ me, cam, onForget }: { me: Profile; cam: Camera; onForget: () => void }) {
  const tr = useT();
  const video = useRef<HTMLVideoElement>(null);
  const host = useRef<HostHandle | null>(null);
  const lock = useRef<{ release: () => Promise<void> } | null>(null);
  const [on, setOn] = useState(false);
  const [viewers, setViewers] = useState(0);
  const [err, setErr] = useState('');
  const [lens, setLens] = useState(() => storedLens(me));
  const stop = () => { host.current?.stop(); host.current = null; void lock.current?.release().catch(() => undefined); lock.current = null; if (video.current) video.current.srcObject = null; setOn(false); };
  useEffect(() => stop, []); // stop sharing when the screen is left
  const start = async () => {
    setErr('');
    try {
      const h = await hostCamera(me, cam.id, setViewers, lens);
      host.current = h;
      if (video.current) video.current.srcObject = h.stream;
      setOn(true);
      try { lock.current = await (navigator as unknown as { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request('screen') ?? null; } catch { /* the screen may sleep: said below */ }
    } catch (e) {
      setErr((e as Error).name === 'NotAllowedError' ? tr('The camera was not allowed. Allow the camera for this app in the phone or browser settings, then try again.') : (e as Error).name === 'NotFoundError' ? tr('No camera was found on this device.') : tr('Could not open the camera.'));
    }
  };
  return (
    <section className="card" aria-labelledby="cp-h">
      <h2 id="cp-h">{tr('This phone is the camera "')}{cam.name}"</h2>
      <video ref={video} className="cam-video" autoPlay playsInline muted aria-label={tr('Preview of this phone\'s camera')} />
      <label className="field"><span>{tr('Which camera on this phone')}</span>
        <select value={lens} disabled={on} onChange={(e) => { const v = e.target.value === 'user' ? 'user' : 'environment'; setLens(v); try { localStorage.setItem(lensKey(me), v); } catch { /* kept on screen only */ } }}>
          <option value="environment">{tr('Back camera')}</option><option value="user">{tr('Front camera')}</option>
        </select>
      </label>
      {on && <p className="muted small">{tr('Stop sharing to change the camera.')}</p>}
      <p role="status" className="small">{on ? `Sharing. ${viewers} watching now.` : tr('Not sharing.')}</p>
      <div className="chips">
        {!on ? <button type="button" className="btn" onClick={() => void start()}>{tr('Start sharing')}</button> : <button type="button" className="btn ghost" onClick={stop}>{tr('Stop sharing')}</button>}
        <button type="button" className="btn ghost" onClick={() => { stop(); onForget(); }}>{tr('Forget this camera on this phone')}</button>
      </div>
      {err && <p role="alert" className="form-error">{err}</p>}
      <p className="muted small">{tr('Keep this screen open and the phone on power. If the phone sleeps or the app is closed, the video stops. No sound is sent and nothing is recorded.')}</p>
    </section>
  );
}

function Inner({ me }: { me: Profile }) {
  const tr = useT();
  const [id, setId] = useState(() => stored(me));
  const [cam, setCam] = useState<Camera | null | undefined>(undefined);
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!id) { setCam(undefined); return; }
    return watchMyCamera(me, id, setCam, () => setCam(null));
  }, [id, me.uid, me.societyId]);
  const mine = cam && cam.cameraUid === me.uid ? cam : null;
  const forget = () => { try { localStorage.removeItem(key(me)); } catch { /* nothing to remove */ } setId(''); setCam(undefined); };
  const pair = async (e: FormEvent) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try { const cid = await claimCamera(me, code); try { localStorage.setItem(key(me), cid); } catch { /* kept on screen only */ } setId(cid); setCode(''); }
    catch (x) { setErr(x instanceof PairingError ? x.message : tr('That code was not accepted.')); }
    finally { setBusy(false); }
  };
  return (
    <>
      <h1>{tr('Use this phone as a camera')}</h1>
      <p className="muted small">{tr('Sign in on the camera phone with its own approved account, ask the society admin for a pairing code, and type it here. The video is shared live and is not recorded.')}</p>
      {mine ? <Sharing me={me} cam={mine} onForget={forget} /> : (
        <form className="card" onSubmit={(e) => void pair(e)} aria-label={tr('Pair this phone')}>
          <h2>{tr('Pair this phone')}</h2>
          {id && cam === null && <p className="muted small">{tr('The admin has unpaired or removed this camera. Ask for a new code.')}</p>}
          {id && cam && cam.cameraUid !== me.uid && <p className="muted small">{tr('This phone is no longer paired with that camera. Ask for a new code.')}</p>}
          <label className="field"><span>{tr('6-digit pairing code')}</span><input inputMode="numeric" autoComplete="off" value={code} maxLength={9} onChange={(e) => setCode(e.target.value)} placeholder="123456" /></label>
          {err && <p role="alert" className="form-error">{err}</p>}
          <button type="submit" className="btn" disabled={busy}>{busy ? tr('Pairing…') : tr('Pair')}</button>
        </form>
      )}
      <p className="small"><Link to="/cameras">{tr('Back to Cameras')}</Link></p>
    </>
  );
}

export function CameraPhoneScreen() {
  const me = useMe();
  if (!me) return null;
  return <Inner me={me} />;
}
