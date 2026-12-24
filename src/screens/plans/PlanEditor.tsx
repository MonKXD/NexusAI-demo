import { useEffect, useRef, useState } from 'react';
import { useT } from '../../i18n/I18nProvider';
import {
  KIND_LABEL, ROOM_KINDS, addGap, addRoom, addSlot, checkLayout, deleteRoom, deleteSlot, gapOnSide, gapsOf, mergeRooms, removeGap, renameSlot, rescale, updateRoom,
  type FloorLayout, type GapKind, type RoomKind, type Side,
} from '../../plans/types';
import { PlanCanvas, type Tool } from './PlanCanvas';

const TOOLS: [Tool, string][] = [['select', 'Move and resize'], ['scale', 'Measure a wall'], ['door', 'Add a door'], ['window', 'Add a window'], ['entry', 'Mark a front door']];
const SIDES: [Side, string][] = [['n', 'Top'], ['s', 'Bottom'], ['w', 'Left'], ['e', 'Right']];
const GAP_NAME: Record<GapKind, string> = { door: 'Door', window: 'Window', entry: 'Front door' };

/** A box that applies what was typed when you leave it or press Enter, so a half-typed number or an empty name never fights you. */
function CommitInput({ value, onCommit, ...rest }: { value: string | number; onCommit: (v: string) => void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'defaultValue' | 'onChange'>) {
  return <input key={String(value)} defaultValue={value} {...rest} onBlur={(e) => { if (e.target.value !== String(value)) onCommit(e.target.value); }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); (e.target as HTMLInputElement).blur(); } }} />;
}

/** Reviews and fixes a plan. Nothing here is saved: the parent gets every change and decides when Save happens. */
export function PlanEditor({ initial, image, onChange }: { initial: FloorLayout; image: string; onChange: (l: FloorLayout) => void }) {
  const tr = useT();
  const [layout, setLayout] = useState(initial);
  const [undo, setUndo] = useState<FloorLayout[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [tool, setTool] = useState<Tool>('select');
  const [measure, setMeasure] = useState<{ len: number } | null>(null);
  const [real, setReal] = useState('');
  const [sensors, setSensors] = useState(true);
  const [side, setSide] = useState<Side>('n');
  const [mergeWith, setMergeWith] = useState('');
  const first = useRef(true);
  useEffect(() => { if (first.current) { first.current = false; return; } onChange(layout); }, [layout]); // eslint-disable-line react-hooks/exhaustive-deps

  const commit = (before: FloorLayout) => setUndo((u) => [...u.slice(-29), before]);
  const apply = (next: FloorLayout) => { if (next !== layout) { commit(layout); setLayout(next); } };
  const sel = layout.rooms.find((r) => r.id === selected) ?? null;
  const issues = checkLayout(layout);
  const num = (v: string) => { const n = Number(v); return Number.isFinite(n) ? n : NaN; };

  const gapList = (k: GapKind) => gapsOf(layout, k).map((g, i) => ({ g, i, label: layout.slots.find((s) => s.id === g.slot)?.label ?? g.slot }));

  return (
    <div className="plan-editor">
      <div className="plan-tools" role="toolbar" aria-label={tr('Plan tools')}>
        {TOOLS.map(([id, label]) => <button key={id} type="button" className={`btn ghost${tool === id ? ' on' : ''}`} aria-pressed={tool === id} onClick={() => { setTool(id); setMeasure(null); }}>{tr(label)}</button>)}
        <button type="button" className="btn ghost" disabled={undo.length === 0} onClick={() => { const u = undo[undo.length - 1]; setUndo(undo.slice(0, -1)); setLayout(u); }}>{tr('Undo')}</button>
        <button type="button" className="btn ghost" onClick={() => setSensors(!sensors)}>{sensors ? tr('Hide sensors') : tr('Show sensors')}</button>
      </div>
      <p className="small muted" role="note">
        {tool === 'select' ? tr('Drag a room to move it. Drag its blue corners to resize it. Drag the red sensor circles to where the sensors are. Or use the lists beside the picture.')
          : tool === 'scale' ? tr('Tap the two ends of a wall whose real length you know.')
          : tr('Tap the two ends of the gap on a wall. It snaps to the nearest wall of that flat.')}
      </p>
      <PlanCanvas layout={layout} image={image} selected={selected} tool={tool} sensors={sensors} onChange={setLayout} onCommit={commit} onSelect={setSelected}
        onMeasure={(a, b) => { const len = Math.hypot(a.x - b.x, a.z - b.z); if (len > 0.3) setMeasure({ len }); }} />
      {sensors && <p className="small muted">{tr('F = fire sensor, W = water flow, C = water clarity, P = power meter. The bottom of the plan is the front of the tower.')}</p>}

      {measure && (
        <form className="plan-card" onSubmit={(e) => { e.preventDefault(); const r = num(real); if (r > 0) { apply(rescale(layout, measure.len, r)); setMeasure(null); setReal(''); setTool('select'); } }}>
          <p>{tr('That wall measures {m} m on the plan.', { m: measure.len.toFixed(1) })}</p>
          <label className="field"><span>{tr('How long is it really? (metres)')}</span><input inputMode="decimal" value={real} onChange={(e) => setReal(e.target.value)} /></label>
          <div className="row"><button className="btn" type="submit" disabled={!(num(real) > 0)}>{tr('Set the scale')}</button><button type="button" className="btn ghost" onClick={() => setMeasure(null)}>{tr('Cancel')}</button></div>
        </form>
      )}

      {issues.length > 0 && (
        <ul className="plain-list plan-issues" aria-label={tr('Things to check')}>
          {issues.map((i, k) => <li key={k} className={`small ${i.level === 'error' ? 'form-error' : 'muted'}`}>{i.level === 'error' ? '⚠ ' : '• '}{tr(i.text, i.params)}</li>)}
        </ul>
      )}

      <h3>{tr('Flats on this floor')}</h3>
      <p className="small muted">{tr('Below the drawing you pick which real flat each of these is.')}</p>
      {layout.slots.map((s) => (
        <section key={s.id} className="plan-card" aria-label={tr('Flat {flat}', { flat: s.label })}>
          <div className="row">
            <label className="field grow"><span>{tr('Flat name')}</span><CommitInput value={s.label} maxLength={20} onCommit={(v) => apply(renameSlot(layout, s.id, v))} /></label>
            <button type="button" className="btn ghost" onClick={() => { apply(deleteSlot(layout, s.id)); setSelected(null); }}>{tr('Delete flat {flat}', { flat: s.label })}</button>
          </div>
          <div className="plan-rooms">
            {layout.rooms.filter((r) => r.slot === s.id).map((r) => <button key={r.id} type="button" className={`btn ghost${r.id === selected ? ' on' : ''}`} aria-pressed={r.id === selected} onClick={() => setSelected(r.id)}>{r.name}</button>)}
            <button type="button" className="btn ghost" onClick={() => apply(addRoom(layout, s.id))}>{tr('Add a room')}</button>
          </div>
        </section>
      ))}
      <button type="button" className="btn ghost" onClick={() => apply(addSlot(layout))}>{tr('Add a flat')}</button>

      {sel && (
        <section className="plan-card" aria-label={tr('Room {name}', { name: sel.name })}>
          <h3>{tr('Room {name}', { name: sel.name })}</h3>
          <label className="field"><span>{tr('Room name')}</span><CommitInput value={sel.name} maxLength={40} onCommit={(v) => apply(updateRoom(layout, sel.id, { name: v }))} /></label>
          <label className="field"><span>{tr('Kind of room')}</span>
            <select value={sel.kind} onChange={(e) => apply(updateRoom(layout, sel.id, { kind: e.target.value as RoomKind }))}>{ROOM_KINDS.map((k) => <option key={k} value={k}>{tr(KIND_LABEL[k])}</option>)}</select>
          </label>
          <div className="plan-nums">
            {([['x', 'Left edge (m)'], ['z', 'Top edge (m)'], ['w', 'Width (m)'], ['d', 'Depth (m)']] as const).map(([k, label]) => (
              <label key={k} className="field"><span>{tr(label)}</span>
                <CommitInput type="number" step={0.05} min={0} value={sel[k]} onCommit={(t) => { const v = num(t); if (Number.isFinite(v)) apply(updateRoom(layout, sel.id, { [k]: v })); }} />
              </label>
            ))}
          </div>
          <div className="row">
            <label className="field grow"><span>{tr('Join with another room of this flat')}</span>
              <select value={mergeWith} onChange={(e) => setMergeWith(e.target.value)}>
                <option value="">{tr('Choose a room')}</option>
                {layout.rooms.filter((r) => r.slot === sel.slot && r.id !== sel.id).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select>
            </label>
            <button type="button" className="btn ghost" disabled={!mergeWith} onClick={() => { apply(mergeRooms(layout, sel.id, mergeWith)); setMergeWith(''); }}>{tr('Join rooms')}</button>
          </div>
          <div className="row">
            <label className="field grow"><span>{tr('Side of the room')}</span>
              <select value={side} onChange={(e) => setSide(e.target.value as Side)}>{SIDES.map(([v, l]) => <option key={v} value={v}>{tr(l)}</option>)}</select>
            </label>
          </div>
          <div className="row plan-sidebtns">
            {(['door', 'window', 'entry'] as GapKind[]).map((k) => <button key={k} type="button" className="btn ghost" onClick={() => { const g = gapOnSide(layout, sel.id, side); if (g) apply(addGap(layout, k, g)); }}>{tr(k === 'door' ? 'Add a door here' : k === 'window' ? 'Add a window here' : 'Front door here')}</button>)}
          </div>
          <button type="button" className="btn ghost" onClick={() => { apply(deleteRoom(layout, sel.id)); setSelected(null); }}>{tr('Delete room {name}', { name: sel.name })}</button>
        </section>
      )}

      {(['entry', 'door', 'window'] as GapKind[]).map((k) => {
        const items = gapList(k);
        return items.length === 0 ? null : (
          <details key={k} className="plan-gaps"><summary>{tr(k === 'entry' ? 'Front doors ({n})' : k === 'door' ? 'Doors ({n})' : 'Windows ({n})', { n: String(items.length) })}</summary>
            <ul className="plain-list">
              {items.map(({ g, i, label }) => <li key={i} className="row small"><span className="grow">{tr(GAP_NAME[k])} · {tr('Flat {flat}', { flat: label })} · {(Math.hypot(g.x2 - g.x1, g.z2 - g.z1)).toFixed(1)} m</span><button type="button" className="btn ghost" onClick={() => apply(removeGap(layout, k, i))}>{tr('Delete {what}', { what: `${tr(GAP_NAME[k])} ${i + 1}` })}</button></li>)}
            </ul>
          </details>
        );
      })}
    </div>
  );
}
