import { useT } from '../../i18n/I18nProvider';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ALERT_LABEL, alertTarget, parseAlert, type AlertTarget } from '../../twin/focus';
import { DEFAULT_TYPE, LAYOUT_TYPES, TYPE_LABEL, canEnter, parseType, roomForAlert, type LayoutType } from '../../twin/interior';
import { resetFlatType, setFlatType, watchFlatTypes } from '../../flatlayouts/service';
import { InteriorView } from './InteriorView';
import { watchPlans, type PlanRecord } from '../../plans/service';
import { planForFlat } from '../../plans/types';
import { PhotoMode } from './PhotoMode';
import { watchAmenities, watchCounts } from '../../amenities/service';
import { localDate, type Amenity } from '../../amenities/types';
import { watchGates } from '../../gates/service';
import type { Gate } from '../../gates/types';
import { watchParking, type ParkingSlot } from '../../parking/service';
import { useNotices } from '../../data/NoticesProvider';
import type { Profile } from '../../auth/types';
import { SourceChip } from '../../components/LiveStatusCard';
import { watchInvoices } from '../../payments/service';
import { todayStr, type Invoice } from '../../payments/types';
import { fireView, metricText } from '../../sensors/types';
import { watchBlocks, watchDirectory, watchFlats } from '../../society/service';
import type { Block, DirEntry, Flat } from '../../society/types';
import { MINE_COLOUR, NEUTRAL_COLOUR, TONE_COLOUR, TONE_LABEL, duesTone, flatCard, insightOf, layoutTwin, sameFlat, type DuesTone } from '../../twin/layout';
import type { TwinScene } from '../../twin/scene';
import { lineOf } from '../../utilities/types';
import { amenityLive, amenityOpenNow, facilityLink, gateLive, parkingLive, placeFacilities, isFacilityId, type Live, type TwinFacility } from '../../twin/facilities';
import { LineChart, Metric, useCurrent, useHistory } from '../utilities/shared';
import { useMe } from '../complaints/shared';

/** The 3D view. Loaded on demand (it carries the 3D library), see App.tsx. */
export default function TwinScreen() {
  const me = useMe();
  if (!me) return null;
  return <Inner me={me} />;
}

const toneChip = (t: DuesTone) => (t === 'paid' ? 'ok' : t === 'overdue' ? 'bad' : t === 'due' ? 'warn' : '');

function Inner({ me }: { me: Profile }) {
  const tr = useT();
  const [blocks, setBlocks] = useState<Block[] | null>(null);
  const [flats, setFlats] = useState<Flat[] | null>(null);
  const [dir, setDir] = useState<DirEntry[]>([]);
  const [dirReady, setDirReady] = useState(false);
  const [flatTypes, setFlatTypes] = useState<Map<string, LayoutType>>(new Map());
  const [plans, setPlans] = useState<PlanRecord[]>([]);
  const [inside, setInside] = useState<{ flatId: string; room?: string } | null>(null);
  const [typeErr, setTypeErr] = useState('');
  const [bills, setBills] = useState<Invoice[]>([]);
  const [amenities, setAmenities] = useState<Amenity[]>([]);
  const [parking, setParking] = useState<ParkingSlot[]>([]);
  const [gates, setGates] = useState<Gate[]>([]);
  const [counts, setCounts] = useState<Map<string, number> | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [selected, setSelected] = useState<string | null>(null);
  // Detail level: the owner's choice if made, otherwise light on devices that report few cores or little memory.
  const [light, setLight] = useState(() => {
    try { const v = localStorage.getItem('nexus.twin.light'); if (v === '1' || v === '0') return v === '1'; } catch { /* storage blocked: use the automatic choice */ }
    const nav = navigator as Navigator & { deviceMemory?: number };
    return (navigator.hardwareConcurrency ?? 8) <= 4 || (nav.deviceMemory ?? 8) <= 4;
  });
  const [hover, setHover] = useState<{ id: string; x: number; y: number } | null>(null);
  const [failed, setFailed] = useState('');
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<'home' | 'water' | 'power'>('home');
  const [night, setNight] = useState(false);
  const [photo, setPhoto] = useState(false);
  const [hideNames, setHideNames] = useState(true);
  const photoOn = useRef(false);
  const [insightOpen, setInsightOpen] = useState(false);
  const notices = useNotices()?.notices ?? null;
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<TwinScene | null>(null);
  const isAdmin = me.role === 'societyAdmin';
  const books = isAdmin || me.role === 'accountant';
  const c = useCurrent();

  useEffect(() => watchBlocks(me, setBlocks, () => setBlocks([])), [me.uid]);
  useEffect(() => watchFlats(me, setFlats, () => setFlats([])), [me.uid]);
  useEffect(() => watchDirectory(me, (d) => { setDir(d); setDirReady(true); }, () => { setDir([]); setDirReady(true); }), [me.uid]);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(t); }, []); // keeps "open now" and gate waits current
  const today = localDate(new Date(now));
  useEffect(() => watchFlatTypes(me, setFlatTypes, () => setFlatTypes(new Map())), [me.uid]);
  useEffect(() => watchPlans(me, setPlans, () => setPlans([])), [me.uid]);
  useEffect(() => watchAmenities(me, setAmenities, () => setAmenities([])), [me.uid]);
  useEffect(() => watchParking(me, setParking, () => setParking([])), [me.uid]);
  useEffect(() => watchGates(me, setGates, () => setGates([])), [me.uid]); // only the admin, facility manager and guard may read gates: others get none
  useEffect(() => watchCounts(me, today, setCounts, () => setCounts(null)), [me.uid, today]);
  useEffect(() => (books ? watchInvoices(me, setBills, () => setBills([])) : undefined), [me.uid, books]);

  const layout = useMemo(() => layoutTwin(blocks ?? [], flats ?? [], plans), [blocks, flats, plans]);
  /** The saved floor plan's version of one flat (the k-th flat of its floor takes the k-th flat of the plan), or null for the typical layout. */
  const realPlanOf = (flatId: string) => { const f = byId.get(flatId); return f ? planForFlat(plans, f.block, f.floor, f.id, layout.flats.filter((x) => x.block === f.block && x.floor === f.floor)) : null; };
  const byId = useMemo(() => new Map(layout.flats.map((f) => [f.id, f])), [layout]);
  // Kept stable: the walk-through is rebuilt whenever this changes.
  const insideReal = useMemo(() => (inside ? realPlanOf(inside.flatId) : null), [inside?.flatId, byId, plans]); // eslint-disable-line react-hooks/exhaustive-deps
  const mineId = useMemo(() => layout.flats.find((f) => me.flat && sameFlat(f.number, me.flat))?.id ?? null, [layout, me.flat]);
  const dueDay = todayStr();
  const tones = useMemo(() => {
    const m = new Map<string, DuesTone>();
    if (!books) return m;
    for (const f of layout.flats) m.set(f.id, duesTone(bills.filter((b) => sameFlat(b.flat, f.number)), dueDay));
    return m;
  }, [books, layout, bills, dueDay]);

  const facilities = useMemo(() => placeFacilities(layout, {
    amenities: amenities.map((a) => ({ id: a.id, name: a.name, active: a.active, open: amenityOpenNow(a, new Date(now)) })),
    parking,
    gates: gates.map((g) => ({ id: g.id, name: g.name, state: g.state, tone: gateLive(g, now).tone })),
    tank: layout.flats.length > 0,
  }), [layout, amenities, parking, gates, now]);
  // start the 3D scene once, the 3D library is loaded only now
  useEffect(() => {
    let dead = false;
    let made: TwinScene | null = null;
    void import('../../twin/scene').then(({ TwinScene }) => {
      if (dead || !host.current) return;
      try {
        made = new TwinScene(host.current, { motion: import.meta.env.MODE !== 'e2e' || localStorage.getItem('nexus.twin.motion.test') === '1', intro: import.meta.env.MODE !== 'e2e' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches, insets: () => (!photoOn.current && window.matchMedia('(min-width: 1180px)').matches ? { left: 282, right: 312 } : { left: 0, right: 0 }), onHover: (id, x, y) => setHover(id ? { id, x, y } : null), onSelect: (id) => setSelected(id) });
        scene.current = made;
        if (import.meta.env.MODE === 'e2e') (window as unknown as { __twin?: TwinScene }).__twin = made;
        host.current.dataset.ready = 'true';
        setReady(true);
      } catch {
        setFailed('This device cannot draw 3D (WebGL is off). You can still pick a flat from the list below.');
      }
    }).catch(() => setFailed('The 3D view could not load. You can still pick a flat from the list below.'));
    return () => { dead = true; made?.dispose(); scene.current = null; };
  }, []);

  useEffect(() => { scene.current?.setLayout(layout); scene.current?.setMine(mineId); }, [layout, mineId, ready]);
  useEffect(() => {
    const m = new Map<string, number>();
    for (const f of layout.flats) m.set(f.id, books ? TONE_COLOUR[tones.get(f.id) ?? 'none'] : f.id === mineId ? MINE_COLOUR : NEUTRAL_COLOUR);
    scene.current?.setColours(m);
  }, [layout, tones, books, mineId, ready]);
  useEffect(() => { scene.current?.setFacilities(facilities); scene.current?.setSelected(selected); }, [facilities, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { scene.current?.setSelected(selected); }, [selected, layout]);
  useEffect(() => { scene.current?.setNight(night); }, [night, ready]);
  useEffect(() => { photoOn.current = photo; if (photo) setSelected(null); scene.current?.refreshLayout(); }, [photo, ready]);
  useEffect(() => { if (inside) setPhoto(false); }, [inside]);
  useEffect(() => { scene.current?.setLight(light || !!inside); }, [light, ready, inside]); // the outside stops moving while you are indoors

  // "Show in 3D" from an alert: fly to its flat or facility, or show everything with a note when it has no place.
  const loc = useLocation();
  const nav = useNavigate();
  const alert = useMemo(() => parseAlert(loc.search), [loc.search]);
  const [alertSeen, setAlertSeen] = useState<AlertTarget | null>(null);
  const flown = useRef('');
  useEffect(() => {
    if (!alert) { setAlertSeen(null); flown.current = ''; return; }
    if (!ready || blocks === null || flats === null || layout.flats.length === 0) return;
    if (alert.type === 'sosAlert' && alert.by && !dirReady) return; // wait for the directory: it tells us the sender's flat
    const senderFlat = dir.find((d) => d.uid === alert.by)?.flat ?? null;
    const target = alertTarget(alert, senderFlat, layout, facilities.some((f) => f.kind === 'tank'));
    const key = `${loc.search}|${target.kind === 'none' ? '' : target.id}`;
    if (flown.current === key) return;
    flown.current = key;
    setAlertSeen(target);
    if (target.kind === 'none') { scene.current?.showAll(); setSelected(null); return; }
    scene.current?.focusOn(target.id);
    setSelected(target.id);
    if (target.kind === 'flat' && canEnter(me.role, target.id === mineId)) setInside({ flatId: target.id, room: roomForAlert(alert.type) }); // straight into the right room
  }, [alert, ready, blocks, flats, layout, facilities, dir, dirReady, loc.search, me.role, mineId]);
  const closeAlert = () => { scene.current?.showAll(); setSelected(null); nav('/twin', { replace: true }); };
  const [moving, setMoving] = useState(false);
  useEffect(() => { setMoving(!!scene.current?.isMoving); }, [light, ready, layout]);
  const toggleLight = () => setLight((v) => { try { localStorage.setItem('nexus.twin.light', v ? '0' : '1'); } catch { /* not saved */ } return !v; });

  const shownId = selected;
  const shownFac = isFacilityId(shownId) ? facilities.find((x) => x.id === shownId) : undefined;
  const shown = shownId && !shownFac ? byId.get(shownId) : undefined;
  const card = shown ? flatCard(shown, dir, me.flat) : null;
  const liveOf = (shownFac: TwinFacility | undefined): Live | null => {
    if (!shownFac) return null;
    if (shownFac.kind === 'amenity') { const a = amenities.find((x) => shownFac.id.endsWith(`:${x.id}`)); return a ? amenityLive(a, counts, today, new Date(now)) : null; }
    if (shownFac.kind === 'parking') return parkingLive(parking);
    if (shownFac.kind === 'gate') { const g = gates.find((x) => shownFac.id.endsWith(`:${x.id}`)); return g ? gateLive(g, now) : null; }
    if (!isAdmin) return { text: 'The live level is shown to the admin only.', tone: 'muted', extra: [] };
    const m = metricText(c, (r) => r.tankLevel, 0, '%', 'Water tank');
    return { text: m.text === '--' ? '-- (no reading)' : `Level ${m.text}`, tone: m.text === 'Sensor offline' || m.text === '--' ? 'muted' : 'ok', extra: [] };
  };
  const live = liveOf(shownFac);
  const link = shownFac ? facilityLink(shownFac.kind, me.role) : null;
  const clock = new Date(now).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const tone = shown && books ? tones.get(shown.id) ?? 'none' : null;
  const fire = fireView(c);
  const empty = blocks !== null && flats !== null && layout.flats.length === 0;
  const selectedFlat = selected && !isFacilityId(selected) ? byId.get(selected) : undefined;
  const insight = useMemo(() => insightOf(layout, selectedFlat?.block ?? null, dir, books ? tones : null), [layout, selectedFlat, dir, books, tones]);
  const tabs = isAdmin ? ([['home', 'Home'], ['water', 'Water'], ['power', 'Power']] as const) : ([['home', 'Home']] as const);
  const recent = (notices ?? []).slice(0, 3);
  // what the pointer is over, with its values: the same facts as the card, shown beside the pointer on a browser
  const tip = (() => {
    if (!hover) return null;
    const fac = isFacilityId(hover.id) ? facilities.find((x) => x.id === hover.id) : undefined;
    if (fac) { const l = liveOf(fac); return { title: fac.title, lines: l ? [l.text, ...l.extra] : [] }; }
    const f = byId.get(hover.id);
    if (!f) return null;
    const k = flatCard(f, dir, me.flat), t = books ? tones.get(f.id) ?? 'none' : null;
    return { title: k.title, lines: [k.subtitle, `Residents: ${k.residents.length ? k.residents.join(', ') : 'none listed yet'}`, ...(t ? [`Maintenance: ${TONE_LABEL[t]}`] : []), ...(k.mine ? ['Your flat'] : [])] };
  })();

  const cameras = [
    ...layout.towers.flatMap((t) => [...t.flats].sort((a, b) => a.floor - b.floor || a.number.localeCompare(b.number, undefined, { numeric: true })).map((f) => ({ id: f.id, label: `${f.number} ${tr('(floor')} ${f.floor})` }))),
    ...facilities.map((f) => ({ id: f.id, label: f.title })),
  ];

  return (
    <div className={`twin-stage${night ? ' night' : ''}${photo ? ' photo' : ''}${photo && hideNames ? ' photo-nonames' : ''}`}>
      <div className="twin-view">
        <div ref={host} className="twin-canvas" role="group" aria-label={tr('3D view of the towers')} />
        {inside && byId.get(inside.flatId) && canEnter(me.role, inside.flatId === mineId) && (
          <InteriorView key={inside.flatId} flatLabel={byId.get(inside.flatId)!.number} type={flatTypes.get(inside.flatId) ?? DEFAULT_TYPE} real={insideReal} current={c} startRoom={inside.room} light={light} onExit={() => setInside(null)} />
        )}
        <h1 className="twin-title">{tr('3D view')}</h1>
        {moving && <p className="twin-demo" role="note">{tr('Moving cars, people, birds and water are demo decoration. They show nothing real.')}</p>}
        <div className="twin-tabs" role="tablist" aria-label={tr('Views')}>
          {tabs.map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={tab === id} className={`twin-tab${tab === id ? ' on' : ''}`} onClick={() => setTab(id)}>{label}</button>)}
        </div>
        <button type="button" className="twin-mode twin-detail" aria-pressed={light} onClick={toggleLight} title={tr('Light mode turns off shadows and reflections so the view runs smoothly on slower devices')}>{light ? tr('Light mode') : tr('Full detail')}</button>
        {ready && !failed && !inside && <button type="button" className="twin-mode twin-photo" aria-pressed={photo} onClick={() => setPhoto((p) => !p)}>{tr('Photo mode')}</button>}
        <button type="button" className="twin-mode" aria-pressed={night} onClick={() => setNight((n) => !n)}>{night ? tr('Night') : tr('Day')}</button>
        {hover && tip && (
          <div className="twin-tip" aria-hidden="true" style={{ left: Math.min(hover.x + 16, window.innerWidth - 270), top: Math.min(hover.y + 16, window.innerHeight - 150) }}>
            <strong>{tip.title}</strong>
            {tip.lines.map((x) => <span key={x}>{x}</span>)}
          </div>
        )}
        <button type="button" className="twin-insight" aria-expanded={insightOpen} onClick={() => setInsightOpen((o) => !o)}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true"><path d="M5 20V10M12 20V4M19 20v-7" /></svg>
          <span>{tr('Insight')}</span>
        </button>
        {insightOpen && (
          <section className="twin-panel twin-insight-card" aria-label={tr('Insight')}>
            <h2>{insight.title}</h2>
            <p className="small">{insight.towers} {tr('tower')}{insight.towers === 1 ? '' : tr('s')} · {insight.flats} {tr('flats · up to')} {insight.floors} {tr('floors ·')} {insight.residents} {tr('resident')}{insight.residents === 1 ? '' : tr('s')} {tr('listed')}</p>
            {insight.dues && (
              <div className="chips">
                <span className="chip ok">{insight.dues.paid} {tr('paid')}</span>
                <span className="chip warn">{insight.dues.due} {tr('due')}</span>
                <span className="chip bad">{insight.dues.overdue} {tr('overdue')}</span>
                <span className="chip">{insight.dues.none} {tr('no bills')}</span>
              </div>
            )}
            <p className="small muted">{selectedFlat ? `Showing ${selectedFlat.block}. Tap another flat to change it.` : tr('Tap a flat to see its tower.')}</p>
          </section>
        )}
      </div>

      <div className="twin-left">
        {alert && alertSeen && (
          <section className="twin-panel" role="status" aria-label={tr('Alert shown in 3D')}>
            <div className="row"><h2>{tr(ALERT_LABEL[alert.type])}</h2><span className="chip bad">{alert.at ? new Date(alert.at).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : tr('Time not known')}</span></div>
            {alertSeen.kind === 'none' && <p className="small">{alert.type === 'sosAlert' ? tr('We could not find the sender\'s flat in the 3D view. The whole society is shown.') : tr('This alert has no place, so the whole society is shown.')}</p>}
            <button type="button" className="btn ghost" onClick={closeAlert}>{tr('Close alert')}</button>
          </section>
        )}
        {shownFac && live && (
          <section className="twin-panel" aria-label={tr('Card for {title}', { title: shownFac.title })}>
            <div className="row"><h2>{shownFac.title}</h2><span className={`chip ${live.tone === 'muted' ? '' : live.tone}`}>{tr('Live')}</span></div>
            <p><strong>{live.text}</strong></p>
            {live.extra.map((x) => <p key={x} className="small muted">{x}</p>)}
            {shownFac.kind === 'tank' && isAdmin && <SourceChip s={c} />}
            <p className="small muted">{tr('As of')} {clock}. {shownFac.kind === 'gate' ? tr('Shows only what the gate board reported.') : tr('Updates by itself while this screen is open.')}</p>
            {link && <Link to={link.to} className="btn ghost">{link.label}</Link>}
            {selected && <button type="button" className="btn ghost" onClick={() => setSelected(null)}>{tr('Close card')}</button>}
          </section>
        )}

        {card && shown && (
          <section className="twin-panel" aria-label={tr('Card for {title}', { title: card.title })}>
            <div className="row"><h2>{card.title}</h2>{card.mine && <span className="chip ok">{tr('Your flat')}</span>}</div>
            <p className="muted">{card.subtitle}</p>
            <p><strong>{tr('Residents:')}</strong> {card.residents.length ? card.residents.join(', ') : tr('No resident listed yet')}</p>
            {tone && <p><strong>{tr('Maintenance:')}</strong> <span className={`chip ${toneChip(tone)}`}>{TONE_LABEL[tone]}</span></p>}
            {canEnter(me.role, shown.id === mineId) && <button type="button" className="btn" onClick={() => setInside({ flatId: shown.id })}>{tr('Enter flat')}</button>}
            {isAdmin && !realPlanOf(shown.id) && (
              <label className="field"><span>{tr('Typical layout for this flat')}</span>
                <select value={flatTypes.get(shown.id) ?? ''} onChange={(e) => { setTypeErr(''); const v = e.target.value; const run = v ? setFlatType(me, shown.id, parseType(v)) : resetFlatType(me, shown.id); run.catch(() => setTypeErr(tr('The flat layout could not be saved'))); }}>
                  <option value="">{tr('Default')} ({TYPE_LABEL[DEFAULT_TYPE]})</option>
                  {LAYOUT_TYPES.map((t) => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}
                </select>
              </label>
            )}
            {realPlanOf(shown.id) && <p className="small muted">{tr('This flat uses the floor plan saved by the admin.')}</p>}
            {typeErr && <p role="alert" className="form-error">{typeErr}</p>}
            {selected && <button type="button" className="btn ghost" onClick={() => setSelected(null)}>{tr('Close card')}</button>}
          </section>
        )}
        <section className="twin-panel" aria-label={tr('About this view')}>
          <h2>{tr('The society')}</h2>
          <p className="small">{layout.towers.length} {tr('tower')}{layout.towers.length === 1 ? '' : tr('s')} · {layout.flats.length} {tr('flats')}</p>
          <p className="small muted">{tr('A simple model built from the towers and flats the admin entered. It is not a real model of the buildings, and the roads, trees and grey blocks around are only decoration. Drag to turn, scroll or pinch to zoom, tap a flat or a building to open its card, or hover over it with a mouse to see its values.')}</p>
          {mineId && <button type="button" className="btn ghost" onClick={() => setSelected(mineId)}>{tr('Show my flat')}</button>}
          <details className="twin-list">
            <summary>{tr('Pick from a list (keyboard)')}</summary>
            <label className="field"><span className="small muted">{tr('Flat')}</span>
              <select aria-label={tr('Choose a flat')} value={selected && !isFacilityId(selected) ? selected : ''} onChange={(e) => setSelected(e.target.value || null)}>
                <option value="">{tr('None selected')}</option>
                {layout.towers.map((t) => (
                  <optgroup key={t.name} label={t.name}>
                    {[...t.flats].sort((a, b) => a.floor - b.floor || a.number.localeCompare(b.number, undefined, { numeric: true })).map((f) => <option key={f.id} value={f.id}>{f.number} {tr('(floor')} {f.floor})</option>)}
                  </optgroup>
                ))}
              </select>
            </label>
            {facilities.length > 0 && (
              <label className="field"><span className="small muted">{tr('Facility')}</span>
                <select aria-label={tr('Choose a facility')} value={isFacilityId(selected) ? selected : ''} onChange={(e) => setSelected(e.target.value || null)}>
                  <option value="">{tr('None selected')}</option>
                  {facilities.map((f) => <option key={f.id} value={f.id}>{f.title}</option>)}
                </select>
              </label>
            )}
          </details>
          {empty && <p className="small" role="status">{tr('No towers or flats yet. The admin adds them in Society, then Manage.')}</p>}
          {layout.emptyBlocks.length > 0 && <p className="small muted">{tr('Not drawn because they have no flats yet:')} {layout.emptyBlocks.join(', ')}.</p>}
          {failed && <p role="alert" className="form-error">{failed}</p>}
        </section>

        <section className="twin-panel" aria-label={tr('Recent alerts')}>
          <h2>{tr('Recent alerts')}</h2>
          {recent.length === 0 ? <p className="small muted">{notices === null ? tr('Loading…') : tr('No alerts for you.')}</p> : (
            <ul className="plain-list twin-alerts">
              {recent.map((n) => <li key={n.id}><strong className="small">{n.title}</strong><span className="small muted">{n.body}</span></li>)}
            </ul>
          )}
          <Link to="/alerts" className="small">{tr('All alerts')}</Link>
        </section>


      </div>

      <div className="twin-right">
        <div className="chips twin-key twin-panel" aria-label={tr('Colour key')}>
          {books ? (['paid', 'due', 'overdue', 'none'] as DuesTone[]).map((t) => <span key={t} className="chip"><i className="twin-dot" style={{ background: `#${TONE_COLOUR[t].toString(16).padStart(6, '0')}` }} />{TONE_LABEL[t]}</span>) : <span className="chip"><i className="twin-dot" style={{ background: `#${MINE_COLOUR.toString(16)}` }} />{tr('Your flat')}</span>}
        </div>
        {books && <p className="twin-note small">{tr('Colours show the maintenance dues of each flat. Only the admin and accountant see them.')}</p>}

        {isAdmin && tab === 'home' && (
          <section className="twin-panel" aria-labelledby="live-h">
            <div className="row"><h2 id="live-h">{tr('Society-wide live status')}</h2><SourceChip s={c} /></div>
            <div className="grid2">
              <Metric c={c} label="Water tank" pick={(r) => r.tankLevel} digits={0} unit="%" />
              <Metric c={c} label="Power" pick={(r) => r.power} digits={0} unit="W" />
              <Metric c={c} label="Flow" pick={(r) => r.flowRate} digits={1} unit="L/min" />
              <div><span className="muted small">{tr('Fire')}</span><strong className={`val ${fire.tone === 'alarm' ? 'tone-alarm' : fire.tone === 'offline' ? 'tone-offline small-val' : fire.tone === 'none' ? 'tone-none' : ''}`} aria-label={fire.aria}>{fire.label}</strong></div>
            </div>
            <p className="muted small">{tr('These sensors cover the whole society, not one flat. Only the admin sees them here.')}</p>
          </section>
        )}
        {isAdmin && tab === 'water' && (
          <section className="twin-panel" aria-label={tr('Water')}>
            <div className="row"><h2>{tr('Water tank')}</h2><SourceChip s={c} /></div>
            <div className="grid2"><Metric c={c} label="Tank level" pick={(r) => r.tankLevel} digits={0} unit="%" /><Metric c={c} label="Flow" pick={(r) => r.flowRate} digits={1} unit="L/min" /></div>
            <HistoryChart me={me} field="tankLevel" label="Tank level, last 24 hours" unit="%" />
          </section>
        )}
        {isAdmin && tab === 'power' && (
          <section className="twin-panel" aria-label={tr('Power')}>
            <div className="row"><h2>{tr('Power')}</h2><SourceChip s={c} /></div>
            <div className="grid2"><Metric c={c} label="Power now" pick={(r) => r.power} digits={0} unit="W" /></div>
            <HistoryChart me={me} field="power" label="Power, last 24 hours" unit="W" />
          </section>
        )}
      </div>
      {photo && <PhotoMode scene={scene.current} cameras={cameras} night={night} onNight={setNight} hideNames={hideNames} onHideNames={setHideNames} isAdmin={isAdmin} canShowcase onClose={() => setPhoto(false)} />}
    </div>
  );
}

function HistoryChart({ me, field, label, unit }: { me: Profile; field: 'power' | 'tankLevel'; label: string; unit: string }) {
  const tr = useT();
  const hist = useHistory(me);
  if (hist === null) return <p className="muted small">{tr('Loading…')}</p>;
  const day = Date.now() - 24 * 3_600_000;
  return <LineChart points={lineOf(hist.filter((p) => p.t >= day), field)} label={label} unit={unit} min={field === 'tankLevel' ? 0 : undefined} max={field === 'tankLevel' ? 100 : undefined} />;
}
