import { useRef, useState } from 'react';
import { useT } from '../../i18n/I18nProvider';
import { BADGE_R, KIND_LABEL, addGap, moveCorner, moveRoom, nameSpot, pinBadges, setPin, type FloorLayout, type GapKind, type PlanGap, type PlanRoom } from '../../plans/types';

export type Tool = 'select' | 'scale' | GapKind;
type P = { x: number; z: number };
type Drag = { type: 'room'; id: string; dx: number; dz: number } | { type: 'corner'; id: string; c: 'nw' | 'ne' | 'sw' | 'se' } | { type: 'pin'; slot: string; kind: 'fire' | 'water' | 'clarity' | 'power' };

const FILL: Record<string, string> = { living: '#9ec5e8', kitchen: '#f2c27b', bathroom: '#8fd1c3', bedroom: '#c9b3e6', other: '#d7d7d7' };
const PIN_LETTER = { fire: 'F', water: 'W', clarity: 'C', power: 'P' } as const;
const PIN_NAME = { fire: 'Fire sensor', water: 'Water flow', clarity: 'Water clarity', power: 'Power meter' } as const;

/** The plan drawn from above, in metres, over the picture. Drag rooms and corners; pick a tool to mark a wall, a door or a window. Everything here also has a keyboard way in the lists beside it. */
export function PlanCanvas({ layout, image, selected, tool, sensors = true, onChange, onCommit, onSelect, onMeasure }: {
  layout: FloorLayout; image: string; selected: string | null; tool: Tool; /** show the sensor badges */ sensors?: boolean;
  onChange: (l: FloorLayout) => void; onCommit: (before: FloorLayout) => void; onSelect: (id: string | null) => void; onMeasure: (a: P, b: P) => void;
}) {
  const tr = useT();
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<{ d: Drag; before: FloorLayout } | null>(null);
  const [picks, setPicks] = useState<P[]>([]);
  const { width: W, depth: D } = layout;

  const at = (e: React.PointerEvent): P => {
    const s = svg.current!, p = s.createSVGPoint();
    p.x = e.clientX; p.y = e.clientY;
    const m = s.getScreenCTM();
    const q = m ? p.matrixTransform(m.inverse()) : p;
    return { x: Math.max(0, Math.min(W, q.x)), z: Math.max(0, Math.min(D, q.y)) };
  };
  const start = (e: React.PointerEvent, d: Drag) => { e.stopPropagation(); svg.current?.setPointerCapture(e.pointerId); drag.current = { d, before: layout }; };
  const move = (e: React.PointerEvent) => {
    const g = drag.current;
    if (!g) return;
    const p = at(e);
    if (g.d.type === 'room') onChange(moveRoom(g.before, g.d.id, p.x - g.d.dx, p.z - g.d.dz));
    else if (g.d.type === 'corner') onChange(moveCorner(g.before, g.d.id, g.d.c, p.x, p.z));
    else onChange(setPin(g.before, g.d.slot, g.d.kind, p.x, p.z));
  };
  const end = () => { const g = drag.current; drag.current = null; if (g) onCommit(g.before); };

  const click = (e: React.PointerEvent) => {
    if (tool === 'select') { onSelect(null); return; }
    const p = at(e), next = [...picks, p];
    if (next.length < 2) { setPicks(next); return; }
    setPicks([]);
    if (tool === 'scale') { onMeasure(next[0], next[1]); return; }
    // a door or window: the flat is the one whose room is nearest the first point
    let best: PlanRoom | null = null, bd = Infinity;
    for (const r of layout.rooms) { const dx = Math.max(r.x - next[0].x, 0, next[0].x - (r.x + r.w)), dz = Math.max(r.z - next[0].z, 0, next[0].z - (r.z + r.d)), dist = Math.hypot(dx, dz); if (dist < bd) { bd = dist; best = r; } }
    if (!best) return;
    const g: PlanGap = { slot: best.slot, x1: next[0].x, z1: next[0].z, x2: next[1].x, z2: next[1].z };
    const added = addGap(layout, tool, g);
    if (added !== layout) { onChange(added); onCommit(layout); }
  };

  const nudge = (e: React.KeyboardEvent, r: PlanRoom) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(r.id); return; }
    const step = e.shiftKey ? 1 : 0.25, k: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const m = k[e.key];
    if (!m) return;
    e.preventDefault();
    onSelect(r.id); onChange(moveRoom(layout, r.id, r.x + m[0], r.z + m[1])); onCommit(layout);
  };

  const gapLine = (g: PlanGap, key: string, colour: string, w: number) => <line key={key} x1={g.x1} y1={g.z1} x2={g.x2} y2={g.z2} stroke={colour} strokeWidth={w} strokeLinecap="butt" />;
  const sel = layout.rooms.find((r) => r.id === selected) ?? null;
  const corners = sel ? ([['nw', sel.x, sel.z], ['ne', sel.x + sel.w, sel.z], ['sw', sel.x, sel.z + sel.d], ['se', sel.x + sel.w, sel.z + sel.d]] as const) : [];

  return (
    <svg ref={svg} className="plan-canvas" viewBox={`-0.6 -0.6 ${W + 1.2} ${D + 1.2}`} style={{ aspectRatio: `${W + 1.2} / ${D + 1.2}` }} role="group"
      aria-label={tr('Floor plan drawing, in metres. Use the lists beside it to do the same with the keyboard.')}
      onPointerMove={move} onPointerUp={end} onPointerCancel={end} onPointerDown={click}>
      <rect x={0} y={0} width={W} height={D} fill="#fff" stroke="#8c8c8c" strokeWidth={0.08} />
      {image && <image href={image} x={0} y={0} width={W} height={D} preserveAspectRatio="none" opacity={0.55} />}
      {layout.rooms.map((r) => (
        <g key={r.id} tabIndex={0} role="button" aria-label={`${r.name} (${tr(KIND_LABEL[r.kind])})`} aria-pressed={r.id === selected} onKeyDown={(e) => nudge(e, r)}>
          <rect x={r.x} y={r.z} width={r.w} height={r.d} fill={FILL[r.kind]} fillOpacity={0.45} stroke={r.id === selected ? '#0b57d0' : '#444'} strokeWidth={r.id === selected ? 0.16 : 0.07}
            style={{ cursor: tool === 'select' ? 'move' : 'crosshair' }}
            onPointerDown={(e) => { if (tool !== 'select') return; onSelect(r.id); const p = at(e); start(e, { type: 'room', id: r.id, dx: p.x - r.x, dz: p.z - r.z }); }} />
          <text x={r.x + r.w / 2} y={nameSpot(r).z} fontSize={nameSpot(r).size} fontWeight={600} textAnchor="middle" dominantBaseline="middle" pointerEvents="none" fill="#111" stroke="#fff" strokeWidth={nameSpot(r).size * 0.18} paintOrder="stroke">{r.name}</text>
        </g>
      ))}
      {layout.doors.map((g, i) => gapLine(g, `d${i}`, '#8a5a2b', 0.3))}
      {layout.windows.map((g, i) => gapLine(g, `w${i}`, '#1a73e8', 0.3))}
      {layout.entries.map((g, i) => gapLine(g, `e${i}`, '#188038', 0.4))}
      {sensors && pinBadges(layout).map((p) => (
        <g key={`${p.slot}${p.kind}`} role="img" aria-label={`${tr(PIN_NAME[p.kind])} (${layout.slots.find((q) => q.id === p.slot)?.label ?? p.slot})`} style={{ cursor: tool === 'select' ? 'grab' : 'default' }}
          onPointerDown={(e) => { if (tool === 'select') start(e, { type: 'pin', slot: p.slot, kind: p.kind }); }}>
          {Math.hypot(p.bx - p.x, p.bz - p.z) > 0.05 && <><line x1={p.x} y1={p.z} x2={p.bx} y2={p.bz} stroke="#c5221f" strokeWidth={0.06} /><circle cx={p.x} cy={p.z} r={0.1} fill="#c5221f" /></>}
          <circle cx={p.bx} cy={p.bz} r={BADGE_R} fill="#fff" stroke="#c5221f" strokeWidth={0.08} />
          <text x={p.bx} y={p.bz} fontSize={0.5} textAnchor="middle" dominantBaseline="central" pointerEvents="none" fill="#c5221f">{PIN_LETTER[p.kind]}</text>
        </g>
      ))}
      {corners.map(([c, x, z]) => <circle key={c} cx={x} cy={z} r={0.35} fill="#0b57d0" stroke="#fff" strokeWidth={0.08} style={{ cursor: 'nwse-resize' }} onPointerDown={(e) => { if (tool === 'select') start(e, { type: 'corner', id: sel!.id, c }); }} />)}
      {picks.map((p, i) => <circle key={i} cx={p.x} cy={p.z} r={0.3} fill="#e8710a" pointerEvents="none" />)}
    </svg>
  );
}
