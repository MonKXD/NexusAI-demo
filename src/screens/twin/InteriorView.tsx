import { useEffect, useMemo, useRef, useState } from 'react';
import { useT } from '../../i18n/I18nProvider';
import type { Current } from '../../sensors/types';
import { TYPE_LABEL, pinViews, planOf, type FlatPlan, type LayoutType } from '../../twin/interior';
import type { InteriorScene } from '../../twin/interiorScene';

const STICK = 46;

/** Inside one flat: walk about, jump to a room, see the society board's readings pinned where a sensor would sit. */
export function InteriorView({ flatLabel, type, real, current, startRoom, light = false, onExit }: { flatLabel: string; type: LayoutType; real?: FlatPlan | null; current: Current; startRoom?: string; light?: boolean; onExit: () => void }) {
  const tr = useT();
  const plan = useMemo(() => real ?? planOf(type), [type, real]);
  const pins = useMemo(() => pinViews(plan, current), [plan, current]);
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<InteriorScene | null>(null);
  const [room, setRoom] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const stickEl = useRef<HTMLDivElement>(null);
  const startedRef = useRef(startRoom);
  const exitBtn = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let dead = false, made: InteriorScene | null = null;
    void import('../../twin/interiorScene').then(({ InteriorScene }) => {
      if (dead || !host.current) return;
      try {
        made = new InteriorScene(host.current, plan, { light, reduced: !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches, onRoom: setRoom });
        scene.current = made;
        made.setPins(pinViews(plan, current));
        if (startedRef.current) made.goTo(startedRef.current);
        if (import.meta.env.MODE === 'e2e') (window as unknown as { __interior?: InteriorScene }).__interior = made;
        host.current.dataset.ready = 'true';
      } catch { setFailed(true); }
    }).catch(() => setFailed(true));
    return () => { dead = true; made?.dispose(); scene.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan, light]);
  useEffect(() => { scene.current?.setPins(pins); }, [pins]);
  useEffect(() => { exitBtn.current?.focus(); }, []);

  const stick = (e: React.PointerEvent) => {
    const r = stickEl.current!.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2), d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / STICK);
    const x = (dx / d) * k, y = (dy / d) * k;
    setKnob({ x: x * STICK, y: y * STICK });
    scene.current?.setMove(x, -y);
  };
  const release = () => { setKnob({ x: 0, y: 0 }); scene.current?.setMove(0, 0); };

  return (
    <div className="interior" role="region" aria-label={tr('Inside {flat}', { flat: flatLabel })}>
      <div ref={host} className="interior-canvas" />
      <div className="interior-top">
        <button ref={exitBtn} type="button" className="btn" onClick={onExit}>{tr('Exit flat')}</button>
        <div>
          <h2>{tr('Inside {flat}', { flat: flatLabel })}</h2>
          <p className="small">{plan.real ? tr('From the floor plan saved by the admin. It may differ from the real flat.') : tr('A typical {type} layout, not this flat\'s real plan.', { type: TYPE_LABEL[type] })} {tr('Furniture, colours and finishes are only an illustration.')}</p>
        </div>
      </div>
      {failed && <p role="alert" className="interior-note">{tr('This device cannot draw 3D (WebGL is off). You can still pick a flat from the list below.')}</p>}
      <div className="interior-rooms">
        <p className="small" aria-live="polite">{room ? tr('You are in: {room}', { room: tr(plan.rooms.find((r) => r.id === room)?.name ?? '') }) : tr('You are in a doorway.')}</p>
        <div className="interior-chips">
          {plan.rooms.map((r) => <button key={r.id} type="button" className={`btn ghost${room === r.id ? ' on' : ''}`} aria-current={room === r.id ? 'true' : undefined} onClick={() => scene.current?.goTo(r.id)}>{tr(r.name)}</button>)}
        </div>
        <details className="interior-more">
          <summary className="small">{tr('Readings and help')}</summary>
          <ul className="plain-list interior-reads">
            {pins.map((p) => <li key={p.kind} className={`small interior-read tone-${p.tone}`}>{tr(plan.rooms.find((r) => r.id === p.room)?.name ?? '')} · {tr(p.title)}: {p.value === 'Sensor offline' ? tr('Sensor offline') : p.value}</li>)}
          </ul>
          <p className="small muted">{tr('Readings come from the society\'s sensor board, not from this flat. "--" means no reading yet.')}</p>
          <p className="small muted">{tr('Walk with W A S D or the arrow keys, or the stick. Drag the view to look around.')}</p>
        </details>
        <div ref={stickEl} className="interior-stick" role="presentation" onPointerDown={(e) => { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); stick(e); }} onPointerMove={(e) => { if (e.buttons) stick(e); }} onPointerUp={release} onPointerCancel={release}>
          <span className="interior-knob" style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
        </div>
      </div>
    </div>
  );
}
