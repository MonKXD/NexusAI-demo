import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Profile } from '../../auth/types';
import { formatWhen } from '../../data/types';
import { useI18n } from '../../i18n/I18nProvider';
import { READ_FAIL_TEXT, ReadError, planReaderConfigured, readPlan } from '../../plans/ai';
import { checkUpload, kindOf, pdfPages, preparePlan, type Prepared } from '../../plans/image';
import { deletePlan, savePlan, watchPlans, watchVersions, type PlanRecord, type PlanVersion } from '../../plans/service';
import { addSlot, checkLayout, checkScope, clearMatches, copyMatches, emptyLayout, matchFlats, pickFlat, slotOrder, type FloorLayout } from '../../plans/types';
import { watchBlocks, watchFlats } from '../../society/service';
import { groupFlats, type Block, type Flat } from '../../society/types';
import { useMe } from '../complaints/shared';
import { PlanEditor } from './PlanEditor';

interface Draft { id: string | null; block: string; from: string; to: string; image: string; layout: FloorLayout; version: number; key: number; how: 'ai' | 'hand' | 'saved' }

export function PlansScreen() {
  const me = useMe();
  if (!me || me.role !== 'societyAdmin') return null;
  return <Inner me={me} />;
}

function Inner({ me }: { me: Profile }) {
  const { t } = useI18n();
  const [plans, setPlans] = useState<PlanRecord[] | null>(null);
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [flats, setFlats] = useState<Flat[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [adding, setAdding] = useState(false);
  const [msg, setMsg] = useState('');
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  useEffect(() => watchPlans(me, setPlans, () => setPlans([])), [me.uid, me.societyId]);
  useEffect(() => watchBlocks(me, setBlocks, () => setBlocks([])), [me.uid]);
  useEffect(() => watchFlats(me, setFlats, () => setFlats([])), [me.uid]);

  const edit = (p: PlanRecord) => { setMsg(''); setAdding(false); setDraft({ id: p.id, block: p.block, from: String(p.floorFrom), to: String(p.floorTo), image: p.image, layout: p.layout, version: p.version, key: 0, how: 'saved' }); };
  const remove = async (id: string) => {
    setConfirmDel(null);
    try { await deletePlan(me, id); setMsg(t('The floor plan was deleted.')); if (draft?.id === id) setDraft(null); } catch { setMsg(t('The floor plan could not be deleted. Try again.')); }
  };

  return (
    <div className="stack">
      <h1>{t('Floor plans')}</h1>
      <p className="muted small">{t('Add a floor plan for a block, so the 3D view uses its real number of floors and flat positions, and the inside of each flat uses its real rooms. Nothing changes until you press Save.')}</p>
      {msg && <p role="status" className="muted">{msg}</p>}

      {!draft && !adding && (
        <>
          <button type="button" className="btn" onClick={() => { setMsg(''); setAdding(true); }}>{t('Add a floor plan')}</button>
          {plans === null && <p className="muted">{t('Loading…')}</p>}
          {plans !== null && plans.length === 0 && <p className="muted">{t('No floor plans yet. The 3D view uses simple typical layouts until you add one.')}</p>}
          <ul className="plain-list plan-list">
            {(plans ?? []).map((p) => (
              <li key={p.id} className="plan-card">
                {p.image && <img src={p.image} alt={t('Floor plan picture for {block}', { block: p.block })} width={96} />}
                <div className="grow">
                  <strong>{p.block}</strong>
                  <p className="small">{t('Floors {from} to {to}', { from: String(p.floorFrom), to: String(p.floorTo) })} · {t('Version {n}', { n: String(p.version) })}</p>
                  <p className="small muted">{t('{n} flats on the plan', { n: String(p.layout.slots.length) })}{p.updatedAt ? ` · ${t('Saved by {name} on {date}', { name: p.updatedByName, date: formatWhen(new Date(p.updatedAt)) })}` : ''}</p>
                </div>
                <div className="row">
                  <button type="button" className="btn ghost" onClick={() => edit(p)}>{t('Edit {block}', { block: `${p.block} ${p.floorFrom}-${p.floorTo}` })}</button>
                  {confirmDel === p.id
                    ? <button type="button" className="btn" onClick={() => remove(p.id)}>{t('Yes, delete {block}', { block: `${p.block} ${p.floorFrom}-${p.floorTo}` })}</button>
                    : <button type="button" className="btn ghost" onClick={() => setConfirmDel(p.id)}>{t('Delete {block}', { block: `${p.block} ${p.floorFrom}-${p.floorTo}` })}</button>}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      {adding && !draft && <NewPlan me={me} blocks={blocks} plans={plans ?? []} onCancel={() => setAdding(false)} onReady={(d) => { setAdding(false); setDraft(d); }} />}
      {draft && <Review me={me} draft={draft} setDraft={setDraft} blocks={blocks} flats={flats} plans={plans ?? []} onDone={(m) => { setDraft(null); setMsg(m); }} />}
    </div>
  );
}

// ---- step 1: the block, the floors, the picture -------------------------------------------------------------------------------

function NewPlan({ me, blocks, plans, onCancel, onReady }: { me: Profile; blocks: Block[]; plans: PlanRecord[]; onCancel: () => void; onReady: (d: Draft) => void }) {
  const { t } = useI18n();
  const [block, setBlock] = useState('');
  const [from, setFrom] = useState('1');
  const [to, setTo] = useState('1');
  const [file, setFile] = useState<File | null>(null);
  const [pages, setPages] = useState(0);
  const [page, setPage] = useState(1);
  const [prep, setPrep] = useState<Prepared | null>(null);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const configured = planReaderConfigured();
  const token = useRef(0);

  const pick = async (f: File | null, pg = 1) => {
    setErr(''); setPrep(null);
    if (!f) { setFile(null); return; }
    const bad = checkUpload(f);
    if (bad) { setErr(t(bad)); setFile(null); return; }
    setFile(f);
    const mine = ++token.current;
    setBusy(t('Preparing the picture…'));
    try {
      const n = kindOf(f) === 'pdf' ? await pdfPages(f) : 0;
      if (mine !== token.current) return;
      setPages(n);
      const p = await preparePlan(f, pg);
      if (mine === token.current) setPrep(p);
    } catch (e) { if (mine === token.current) setErr(t((e as Error).message)); } finally { if (mine === token.current) setBusy(''); }
  };

  const scopeErr = checkScope(block, Number(from), Number(to), plans, null);
  const go = async (ai: boolean) => {
    setErr('');
    if (scopeErr) { setErr(t(scopeErr)); return; }
    const aspect = prep?.aspect ?? 0.66;
    const base: Draft = { id: null, block, from, to, image: prep?.store ?? '', layout: emptyLayout(24, Math.round(24 * aspect * 20) / 20), version: 0, key: 1, how: 'hand' };
    if (!ai) { onReady({ ...base, layout: addSlot(base.layout) }); return; }
    if (!prep) { setErr(t('Pick a picture first.')); return; }
    setBusy(t('Reading the plan… this can take up to a minute.'));
    try { onReady({ ...base, layout: await readPlan(me.societyId, prep.ai, prep.aspect), how: 'ai' }); }
    catch (e) { setErr(t(e instanceof ReadError ? READ_FAIL_TEXT[e.code] : READ_FAIL_TEXT.failed)); }
    finally { setBusy(''); }
  };

  return (
    <section className="plan-card stack" aria-label={t('Add a floor plan')}>
      <h2>{t('Add a floor plan')}</h2>
      <label className="field"><span>{t('Block')}</span>
        <select value={block} onChange={(e) => setBlock(e.target.value)}>
          <option value="">{t('Choose a block')}</option>
          {blocks.map((b) => <option key={b.id} value={b.name}>{b.name}</option>)}
        </select>
      </label>
      <div className="row">
        <label className="field grow"><span>{t('First floor it covers')}</span><input type="number" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="field grow"><span>{t('Last floor it covers')}</span><input type="number" value={to} onChange={(e) => setTo(e.target.value)} /></label>
      </div>
      <p className="small muted">{t('One plan can cover many floors that look alike, for example floors 1 to 12.')}</p>
      <label className="field"><span>{t('Floor plan picture or PDF')}</span>
        <input type="file" accept="image/png,image/jpeg,application/pdf,.pdf" onChange={(e) => { setPage(1); void pick(e.target.files?.[0] ?? null); e.target.value = ''; }} />
      </label>
      <p className="small muted">{t('PNG, JPEG or PDF, up to 12 MB. It is shrunk on this device. A small copy is kept with the plan.')}</p>
      {file && kindOf(file) === 'pdf' && pages > 1 && (
        <label className="field"><span>{t('PDF page')}</span>
          <select value={page} onChange={(e) => { const p = Number(e.target.value); setPage(p); void pick(file, p); }}>{Array.from({ length: pages }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</select>
        </label>
      )}
      {prep && <img src={prep.store} alt={t('Preview of the floor plan picture')} className="plan-preview" />}
      {!configured && <p className="small muted" role="note">{t(READ_FAIL_TEXT.notSetUp)}</p>}
      {busy && <p role="status" className="muted">{busy}</p>}
      {err && <p role="alert" className="form-error">{err}</p>}
      <div className="row">
        <button type="button" className="btn" disabled={!!busy || !configured || !prep} onClick={() => void go(true)}>{t('Read the plan with AI')}</button>
        <button type="button" className="btn ghost" disabled={!!busy} onClick={() => void go(false)}>{t('Draw the rooms by hand')}</button>
        <button type="button" className="btn ghost" disabled={!!busy} onClick={onCancel}>{t('Cancel')}</button>
      </div>
      <p className="small muted">{t('The AI reads rooms, doors and windows, and can be wrong. You check and fix everything before it is saved. Your picture is sent to the AI service for reading, and is not kept there by this app.')}</p>
    </section>
  );
}

// ---- step 2: review and save --------------------------------------------------------------------------------------------------

function Review({ me, draft, setDraft, blocks, flats, plans, onDone }: { me: Profile; draft: Draft; setDraft: (d: Draft | null) => void; blocks: Block[]; flats: Flat[]; plans: PlanRecord[]; onDone: (m: string) => void }) {
  const { t } = useI18n();
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const [versions, setVersions] = useState<PlanVersion[]>([]);
  const layoutRef = useRef(draft.layout);
  const [issues, setIssues] = useState(() => checkLayout(draft.layout));
  useEffect(() => (draft.id ? watchVersions(me, draft.id, setVersions, () => setVersions([])) : undefined), [me.uid, draft.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const from = Number(draft.from), to = Number(draft.to);
  const scopeErr = checkScope(draft.block, from, to, plans, draft.id);
  const blocked = issues.some((i) => i.level === 'error') || !!scopeErr;

  // Which real flat is which plan flat. The admin's picks live beside the drawing and are saved with it.
  const [links, setLinks] = useState(draft.layout.links);
  const [note, setNote] = useState('');
  const [floorPick, setFloorPick] = useState<number | null>(null);
  const floors = useMemo(() => (groupFlats(blocks, flats).find((g) => g.name === draft.block)?.floors ?? []).filter((f) => f.floor >= from && f.floor <= to).sort((a, b) => a.floor - b.floor), [blocks, flats, draft.block, from, to]);
  const floor = floors.find((f) => f.floor === floorPick) ?? floors[0];
  const current: FloorLayout = { ...layoutRef.current, links }; // `issues` changes with every edit of the drawing, which redraws this
  const matches = floor ? matchFlats(current, floor.flats) : null;
  const slots = slotOrder(current);

  const save = async () => {
    setErr(''); setSaving(true);
    try {
      await savePlan(me, { id: draft.id, block: draft.block, floorFrom: from, floorTo: to, image: draft.image, layout: { ...layoutRef.current, links }, version: draft.version, others: plans });
      onDone(t('Floor plan saved. The 3D view now uses it.'));
    } catch (e) { setErr(t((e as Error).message || 'The floor plan could not be saved')); } finally { setSaving(false); }
  };

  return (
    <section className="stack" aria-label={t('Review the floor plan')}>
      <h2>{draft.id ? t('Edit the floor plan') : t('Review the floor plan')}</h2>
      {draft.how === 'ai' && <p className="plan-note" role="note">{t('Read by AI. It can be wrong: check every room, door and window, then fix what is off. Nothing is saved yet.')}</p>}
      {draft.how === 'hand' && <p className="small muted" role="note">{t('Draw the rooms yourself. Trace the picture with the corners, or type the sizes. Nothing is saved yet.')}</p>}
      <div className="row">
        <label className="field grow"><span>{t('Block')}</span>
          <select value={draft.block} onChange={(e) => setDraft({ ...draft, block: e.target.value })}>{[...new Set([draft.block, ...blocks.map((b) => b.name)])].map((b) => <option key={b} value={b}>{b}</option>)}</select>
        </label>
        <label className="field grow"><span>{t('First floor it covers')}</span><input type="number" value={draft.from} onChange={(e) => setDraft({ ...draft, from: e.target.value })} /></label>
        <label className="field grow"><span>{t('Last floor it covers')}</span><input type="number" value={draft.to} onChange={(e) => setDraft({ ...draft, to: e.target.value })} /></label>
      </div>
      {scopeErr && <p role="alert" className="form-error">{t(scopeErr)}</p>}

      <PlanEditor key={draft.key} initial={draft.layout} image={draft.image} onChange={(l) => { layoutRef.current = l; setIssues(checkLayout(l)); }} />

      {floor && matches && (
        <section className="plan-card" aria-label={t('Which flat is which')}>
          <h3>{t('Which flat is which')}</h3>
          <p className="small muted">{t('Pick the plan flat for each real flat. Picking one that is taken swaps the two flats.')}</p>
          {floors.length > 1 && (
            <label className="field"><span>{t('Floor')}</span>
              <select value={floor.floor} onChange={(e) => { setFloorPick(Number(e.target.value)); setNote(''); }}>{floors.map((f) => <option key={f.floor} value={f.floor}>{f.floor}</option>)}</select>
            </label>
          )}
          <div className="plan-match">
            {floor.flats.map((f) => (
              <label key={f.id} className="field"><span>{t('{flat} is plan flat', { flat: f.number })}</span>
                <select value={matches.get(f.id) ?? ''} onChange={(e) => setLinks(pickFlat(current, floor.flats, f.id, e.target.value))}>
                  <option value="">{t('Not on this plan')}</option>
                  {slots.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                </select>
              </label>
            ))}
          </div>
          {[...matches.values()].includes(null) && <p className="small muted">{t('A flat that is not on the plan keeps a standard slab and the typical layout.')}</p>}
          <div className="row">
            {floors.length > 1 && <button type="button" className="btn ghost" onClick={() => { setLinks(copyMatches(current, floor.flats, floors.map((f) => f.flats))); setNote(t('Every floor of this plan now uses the matches of floor {floor}.', { floor: String(floor.floor) })); }}>{t('Use on every floor')}</button>}
            <button type="button" className="btn ghost" onClick={() => { setLinks(clearMatches(current, floor.flats)); setNote(''); }}>{t('Match in order again')}</button>
          </div>
          {note && <p role="status" className="small">{note}</p>}
        </section>
      )}

      {draft.id && versions.length > 0 && (
        <details className="plan-card">
          <summary>{t('Earlier versions ({n})', { n: String(versions.length) })}</summary>
          <p className="small muted">{t('Opening an earlier version only puts it in the editor. Nothing changes until you press Save, which keeps it as a new version.')}</p>
          <ul className="plain-list">
            {versions.map((v) => (
              <li key={v.id} className="row small">
                <span className="grow">{t('Version {n}', { n: String(v.version) })}{v.savedAt ? ` · ${formatWhen(new Date(v.savedAt))}` : ''} · {v.savedByName}{v.version === draft.version ? ` · ${t('current')}` : ''}</span>
                <button type="button" className="btn ghost" onClick={() => { layoutRef.current = v.layout; setIssues(checkLayout(v.layout)); setLinks(v.layout.links); setDraft({ ...draft, layout: v.layout, key: draft.key + 1 }); }}>{t('Open version {n}', { n: String(v.version) })}</button>
              </li>
            ))}
          </ul>
        </details>
      )}

      <p className="small muted">{t('A saved plan may differ from the real building: check it before you rely on it.')}</p>
      {err && <p role="alert" className="form-error">{err}</p>}
      <div className="row">
        <button type="button" className="btn" disabled={saving || blocked} onClick={() => void save()}>{t('Save floor plan')}</button>
        <button type="button" className="btn ghost" disabled={saving} onClick={() => setDraft(null)}>{t('Discard changes')}</button>
      </div>
      <p className="small muted"><Link to="/twin">{t('Open the 3D view')}</Link></p>
    </section>
  );
}

export default PlansScreen;
