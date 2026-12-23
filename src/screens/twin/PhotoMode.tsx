import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useT } from '../../i18n/I18nProvider';
import { MAX_PATHS, MAX_POINTS, PATHS_KEY, SIZE_LABEL, addPath, builtInPath, checkPath, parsePaths, photoName, photoSize, videoName, type CamPath, type SizeChoice, type View } from '../../twin/photo';
import { saveBlob, addWatermark, canShareFile } from '../../twin/saveBlob';
import type { TwinScene } from '../../twin/scene';

export interface CameraChoice { id: string; label: string }

/**
 * Photo mode: pick a camera and the time of day, then save a picture or record a fly-through. Pictures and videos go to this device only.
 * The admin can save camera paths, which are also kept on this device only.
 */
export function PhotoMode({ scene, cameras, night, onNight, hideNames, onHideNames, isAdmin, canShowcase, onClose }: {
  scene: TwinScene | null; cameras: CameraChoice[]; night: boolean; onNight: (v: boolean) => void; hideNames: boolean; onHideNames: (v: boolean) => void;
  isAdmin: boolean; canShowcase: boolean; onClose: () => void;
}) {
  const tr = useT();
  const [paths, setPaths] = useState<CamPath[]>(() => { try { return parsePaths(localStorage.getItem(PATHS_KEY)); } catch { return []; } });
  const [cam, setCam] = useState('');
  const [size, setSize] = useState<SizeChoice>('2x');
  const [pathId, setPathId] = useState('builtin');
  const [draft, setDraft] = useState<View[]>([]);
  const [name, setName] = useState('');
  const [secs, setSecs] = useState('8');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [prog, setProg] = useState<number | null>(null);
  const abort = useRef<AbortController | null>(null);
  const first = useRef<HTMLButtonElement>(null);

  useEffect(() => { first.current?.focus(); }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [busy, onClose]);
  useEffect(() => () => abort.current?.abort(), []);

  const [mark, setMark] = useState(false);
  const [last, setLast] = useState<{ blob: Blob; file: string } | null>(null);
  const rest = scene?.restView ?? null;
  const builtin = rest ? builtInPath(rest.pos, rest.target) : null;
  const all = [...(builtin ? [builtin] : []), ...paths];

  const keep = (next: CamPath[]) => {
    setPaths(next);
    try { localStorage.setItem(PATHS_KEY, JSON.stringify(next)); } catch { setMsg(tr('This device would not keep the path.')); }
  };

  const pick = (v: string) => {
    setCam(v); setMsg('');
    if (!scene || !v) return;
    if (v === 'all') { scene.showAll(true); return; }
    if (v.startsWith('f:')) { scene.focusOn(v.slice(2), true, false); return; }
    const p = paths.find((x) => x.id === v.slice(3));
    if (p) scene.setView(v.startsWith('ps:') ? p.points[0] : p.points[p.points.length - 1], true);
  };

  const photo = async () => {
    if (!scene) return;
    const host = document.querySelector('.twin-canvas') as HTMLElement | null;
    const cw = host?.clientWidth ?? 800, ch = host?.clientHeight ?? 500;
    const light = scene.isLight || (navigator.hardwareConcurrency ?? 8) <= 4 || ((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8) <= 4;
    const s = photoSize(size, cw, ch, Math.min(scene.maxSide, light ? 2048 : 4096));
    setBusy(true); setMsg('');
    try {
      let blob = await scene.snapshot(s.w, s.h);
      if (mark) blob = await addWatermark(blob, tr('Nexus AI 3D model, not a real photo'));
      const file = photoName(new Date());
      saveBlob(blob, file);
      setLast({ blob, file });
      setMsg(tr('Picture saved: {file} ({w} × {h}).', { file, w: String(s.w), h: String(s.h) }) + (s.capped ? ' ' + tr('This device could not draw it any bigger.') : ''));
    } catch {
      setMsg(tr('This device could not draw a picture that big. Try a smaller size.'));
    } finally { setBusy(false); }
  };

  const share = async () => {
    if (!last) return;
    try {
      await navigator.share({ files: [new File([last.blob], last.file, { type: 'image/png' })], title: 'Nexus AI' });
      setMsg(tr('Picture shared.'));
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setMsg(tr('This device could not share the picture.'));
    }
  };

  const record = async () => {
    const path = all.find((p) => p.id === pathId) ?? all[0];
    if (!scene || !path) return;
    const ac = new AbortController(); abort.current = ac;
    setBusy(true); setProg(0); setMsg('');
    try {
      const out = await scene.record(path, { onProgress: (k) => setProg(k), signal: ac.signal });
      const file = videoName(new Date(), out.ext);
      saveBlob(out.blob, file);
      setMsg(tr('Video saved: {file}.', { file }));
    } catch (e) {
      const err = e as Error;
      setMsg(err.name === 'AbortError' ? tr('Recording cancelled. Nothing was saved.') : tr('The video could not be recorded.') + ' ' + tr(err.message));
    } finally { setBusy(false); setProg(null); abort.current = null; }
  };

  const savePath = () => {
    const bad = checkPath(name, draft, paths);
    if (bad) { setMsg(tr(bad)); return; }
    keep(addPath(paths, name, draft, Number(secs) || 8, `p${Date.now().toString(36)}`));
    setName(''); setDraft([]); setMsg(tr('Path saved on this device.'));
  };

  return (
    <section className="twin-panel photo-panel" aria-label={tr('Photo mode')}>
      <div className="photo-head">
        <h2>{tr('Photo mode')}</h2>
        <button ref={first} type="button" className="btn ghost" onClick={onClose} disabled={busy}>{tr('Close photo mode')}</button>
      </div>
      <p className="small muted">{tr('Drag the view to frame the shot. Pictures and videos are saved on this device only; nothing is uploaded. The 3D view is a model, not a photo of the real buildings.')}</p>

      <label className="field"><span>{tr('Camera')}</span>
        <select aria-label={tr('Camera')} value={cam} onChange={(e) => pick(e.target.value)} disabled={busy}>
          <option value="">{tr('Keep the current view')}</option>
          <option value="all">{tr('Whole society')}</option>
          {cameras.map((c) => <option key={c.id} value={`f:${c.id}`}>{c.label}</option>)}
          {paths.map((p) => <option key={p.id + 's'} value={`ps:${p.id}`}>{tr('Path {name}, start', { name: p.name })}</option>)}
          {paths.map((p) => <option key={p.id + 'e'} value={`pe:${p.id}`}>{tr('Path {name}, end', { name: p.name })}</option>)}
        </select>
      </label>

      <div className="photo-row">
        <label className="field"><span>{tr('Time of day')}</span>
          <select aria-label={tr('Time of day')} value={night ? 'night' : 'day'} onChange={(e) => onNight(e.target.value === 'night')} disabled={busy}>
            <option value="day">{tr('Day')}</option><option value="night">{tr('Night')}</option>
          </select>
        </label>
        <label className="field"><span>{tr('Picture size')}</span>
          <select aria-label={tr('Picture size')} value={size} onChange={(e) => setSize(e.target.value as SizeChoice)} disabled={busy}>
            {(Object.keys(SIZE_LABEL) as SizeChoice[]).map((k) => <option key={k} value={k}>{tr(SIZE_LABEL[k])}</option>)}
          </select>
        </label>
      </div>
      <label className="photo-check"><input type="checkbox" checked={hideNames} onChange={(e) => onHideNames(e.target.checked)} /> {tr('Hide place names while framing')}</label>
      <label className="photo-check"><input type="checkbox" checked={mark} onChange={(e) => setMark(e.target.checked)} disabled={busy} /> {tr('Add a small "model, not a photo" label to the picture')}</label>
      <button type="button" className="btn" onClick={photo} disabled={busy || !scene}>{tr('Save picture (PNG)')}</button>
      {last && canShareFile(last.blob, last.file) && <button type="button" className="btn ghost" onClick={share} disabled={busy}>{tr('Share the last picture')}</button>}

      <h3>{tr('Fly-through video')}</h3>
      {scene && !scene.canRecord ? <p className="small muted" role="note">{tr('This browser cannot record video. Try Chrome, Edge or Firefox on a computer.')}</p> : (
        <>
          <label className="field"><span>{tr('Camera path')}</span>
            <select aria-label={tr('Camera path')} value={pathId} onChange={(e) => setPathId(e.target.value)} disabled={busy}>
              {all.map((p) => <option key={p.id} value={p.id}>{p.id === 'builtin' ? tr('Tower top to front') : p.name} ({tr('{n} seconds', { n: String(p.seconds) })})</option>)}
            </select>
          </label>
          {prog === null ? (
            <button type="button" className="btn" onClick={record} disabled={busy || !scene || all.length === 0}>{tr('Record fly-through')}</button>
          ) : (
            <div className="photo-progress">
              <progress max={100} value={Math.round(prog * 100)} aria-label={tr('Recording progress')} />
              <span className="small">{Math.round(prog * 100)}%</span>
              <button type="button" className="btn ghost" onClick={() => abort.current?.abort()}>{tr('Cancel')}</button>
            </div>
          )}
          <p className="small muted">{tr('The video is made here in your browser as WebM, or MP4 where only that is possible.')}</p>
        </>
      )}

      {isAdmin && (
        <details className="photo-paths">
          <summary>{tr('Camera paths on this device')}</summary>
          <p className="small muted">{tr('Frame a shot, add it as a point, repeat 2 to {max} times, then name and save the path. Paths stay on this device only.', { max: String(MAX_POINTS) })}</p>
          <button type="button" className="btn ghost" disabled={busy || !scene || draft.length >= MAX_POINTS} onClick={() => { if (scene) { setDraft((d) => [...d, scene.getView()]); setMsg(''); } }}>{tr('Add this view as a point')}</button>
          <p className="small" aria-live="polite">{tr('Points so far: {n}', { n: String(draft.length) })}</p>
          <label className="field"><span>{tr('Path name')}</span><input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} /></label>
          <label className="field"><span>{tr('Length in seconds')}</span>
            <select aria-label={tr('Length in seconds')} value={secs} onChange={(e) => setSecs(e.target.value)}>{['6', '8', '12', '20'].map((s) => <option key={s} value={s}>{s}</option>)}</select>
          </label>
          <div className="photo-row">
            <button type="button" className="btn" onClick={savePath} disabled={busy}>{tr('Save path')}</button>
            <button type="button" className="btn ghost" onClick={() => setDraft([])} disabled={busy || draft.length === 0}>{tr('Clear points')}</button>
          </div>
          {paths.length > 0 && (
            <ul className="plain-list">
              {paths.map((p) => (
                <li key={p.id} className="photo-path-row"><span>{p.name} · {tr('{n} points', { n: String(p.points.length) })}</span>
                  <button type="button" className="btn ghost" aria-label={tr('Delete path {name}', { name: p.name })} onClick={() => { keep(paths.filter((x) => x.id !== p.id)); if (pathId === p.id) setPathId('builtin'); }} disabled={busy}>{tr('Delete')}</button>
                </li>
              ))}
            </ul>
          )}
          <p className="small muted">{tr('This device keeps at most {n} paths.', { n: String(MAX_PATHS) })}</p>
        </details>
      )}

      {msg && <p role="status" className="small photo-msg">{msg}</p>}
      {canShowcase && <p className="small"><Link to="/showcase">{tr('Open the Showcase')}</Link></p>}
    </section>
  );
}
