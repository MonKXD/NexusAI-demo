import { useT } from '../../i18n/I18nProvider';
import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { addBlock, addFlats, removeFlat, setFloorPlan, watchBlocks, watchFlats } from '../../society/service';
import { groupFlats, isHttpsLink, parseFlatNumbers, type Block, type Flat } from '../../society/types';
import { useMe } from '../complaints/shared';

/** Admin only: blocks, floor plan links and flat lists. */
export function ManageScreen() {
  const tr = useT();
  const me = useMe();
  const [blocks, setBlocks] = useState<Block[] | null>(null);
  const [flats, setFlats] = useState<Flat[] | null>(null);
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [blockFor, setBlockFor] = useState('');
  const [floor, setFloor] = useState('1');
  const [numbers, setNumbers] = useState('');
  const [planEdit, setPlanEdit] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  useEffect(() => {
    if (!me) return;
    const stops = [watchBlocks(me, setBlocks, () => setErr(tr('Could not load blocks.'))), watchFlats(me, setFlats, () => setErr(tr('Could not load flats.')))];
    return () => stops.forEach((f) => f());
  }, [me?.uid]);
  if (!me || me.role !== 'societyAdmin') return <><h1>{tr('Manage society')}</h1><p className="muted">{tr('Only the society admin can manage blocks and flats.')}</p></>;

  const wrap = async (fn: () => Promise<void>, ok: string) => {
    setErr(''); setMsg('');
    try { await fn(); setMsg(ok); } catch { setErr(tr('Could not save. Check your connection and try again.')); }
  };
  const submitBlock = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setErr(tr('Give the block a name.'));
    if (blocks?.some((b) => b.name.toLowerCase() === name.trim().toLowerCase())) return setErr(tr('That block already exists.'));
    if (url.trim() && !isHttpsLink(url)) return setErr(tr('The floor plan link must start with https://'));
    void wrap(async () => { await addBlock(me, name, url); setName(''); setUrl(''); }, `Block "${name.trim()}" added.`);
  };
  const submitFlats = (e: FormEvent) => {
    e.preventDefault();
    const which = blockFor || blocks?.[0]?.name || '';
    const fl = Number(floor);
    if (!which) return setErr(tr('Add a block first.'));
    if (!Number.isInteger(fl) || fl < -5 || fl > 200) return setErr(tr('Floor must be a whole number from -5 to 200.'));
    const { numbers: list, tooLong } = parseFlatNumbers(numbers);
    if (tooLong.length) return setErr(tr('Flat numbers must be 20 characters or fewer: {v1}', { v1: tooLong[0] }));
    if (!list.length) return setErr(tr('Type at least one flat number, for example A-101, A-102.'));
    const have = new Set((flats ?? []).filter((f) => f.block === which).map((f) => f.number.toLowerCase()));
    const fresh = list.filter((n) => !have.has(n.toLowerCase()));
    if (!fresh.length) return setErr(tr('Those flats already exist in this block.'));
    void wrap(async () => { await addFlats(me, which, fl, fresh); setNumbers(''); }, `${fresh.length} flat${fresh.length > 1 ? 's' : ''} added to ${which}, floor ${fl}.`);
  };
  const savePlan = (b: Block) => {
    const v = planEdit[b.id] ?? b.floorPlanUrl ?? '';
    if (v.trim() && !isHttpsLink(v)) return setErr(tr('The floor plan link must start with https://'));
    void wrap(() => setFloorPlan(me, b, v), `Floor plan link for ${b.name} saved.`);
  };
  const groups = blocks && flats ? groupFlats(blocks, flats) : [];

  return (
    <>
      <h1>{tr('Manage society')}</h1>
      <p><Link to="/society">{tr('Back to Society')}</Link></p>
      {err && <p role="alert" className="form-error">{err}</p>}
      {msg && <p role="status" className="muted">{msg}</p>}

      <form className="card" onSubmit={submitBlock} aria-labelledby="addb-h">
        <h2 id="addb-h">{tr('Add a block or tower')}</h2>
        <label className="field"><span>{tr('Block name')}</span><input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder={tr('Tower B')} /></label>
        <label className="field"><span>{tr('Floor plan link (optional, https)')}</span><input value={url} onChange={(e) => setUrl(e.target.value)} inputMode="url" placeholder={tr('https://drive.google.com/…')} /></label>
        <button type="submit" className="btn">{tr('Add block')}</button>
      </form>

      {blocks && blocks.length > 0 && (
        <section className="card" aria-labelledby="plan-h">
          <h2 id="plan-h">{tr('Floor plan links')}</h2>
          <p className="muted small">{tr('The plan stays in your own Drive or website. Make sure the link can be opened by residents.')}</p>
          {blocks.map((b) => (
            <div key={b.id} className="field">
              <label><span>{b.name}</span>
                <input aria-label={tr('Floor plan link for {name}', { name: b.name })} value={planEdit[b.id] ?? b.floorPlanUrl ?? ''} onChange={(e) => setPlanEdit({ ...planEdit, [b.id]: e.target.value })} inputMode="url" placeholder={tr('https://…')} /></label>
              <button type="button" className="btn ghost" onClick={() => savePlan(b)}>{tr('Save link for')} {b.name}</button>
            </div>
          ))}
        </section>
      )}

      <form className="card" onSubmit={submitFlats} aria-labelledby="addf-h">
        <h2 id="addf-h">{tr('Add flats')}</h2>
        <label className="field"><span>{tr('Block')}</span>
          <select value={blockFor || blocks?.[0]?.name || ''} onChange={(e) => setBlockFor(e.target.value)}>
            {blocks?.map((b) => <option key={b.id}>{b.name}</option>)}
          </select></label>
        <label className="field"><span>{tr('Floor')}</span><input value={floor} onChange={(e) => setFloor(e.target.value)} inputMode="numeric" /></label>
        <label className="field"><span>{tr('Flat numbers (separate with commas or new lines)')}</span>
          <textarea value={numbers} onChange={(e) => setNumbers(e.target.value)} rows={3} placeholder={tr('A-101, A-102, A-103')} /></label>
        <button type="submit" className="btn" disabled={!blocks?.length}>{tr('Add flats')}</button>
      </form>

      <section className="card" aria-labelledby="list-h">
        <h2 id="list-h">{tr('Current flats')}</h2>
        {flats && flats.length === 0 && <p className="muted">{tr('No flats yet.')}</p>}
        {groups.filter((g) => g.floors.length).map((g) => (
          <div key={g.name}>
            <h3>{g.name}</h3>
            {g.floors.map((f) => (
              <p key={f.floor} className="small"><span className="muted">{tr('Floor')} {f.floor}: </span>
                {f.flats.map((x) => (
                  <span key={x.id} className="chip">{x.number} <button type="button" className="link-btn" aria-label={tr('Remove flat {number}', { number: x.number })} onClick={() => void wrap(() => removeFlat(me, x), `Flat ${x.number} removed.`)}>×</button></span>
                ))}
              </p>
            ))}
          </div>
        ))}
      </section>
    </>
  );
}
