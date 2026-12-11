import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { addBlock, addFlats, removeFlat, setFloorPlan, watchBlocks, watchFlats } from '../../society/service';
import { groupFlats, isHttpsLink, parseFlatNumbers, type Block, type Flat } from '../../society/types';
import { useMe } from '../complaints/shared';

/** Admin only: blocks, floor plan links and flat lists. */
export function ManageScreen() {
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
    const stops = [watchBlocks(me, setBlocks, () => setErr('Could not load blocks.')), watchFlats(me, setFlats, () => setErr('Could not load flats.'))];
    return () => stops.forEach((f) => f());
  }, [me?.uid]);
  if (!me || me.role !== 'societyAdmin') return <><h1>Manage society</h1><p className="muted">Only the society admin can manage blocks and flats.</p></>;

  const wrap = async (fn: () => Promise<void>, ok: string) => {
    setErr(''); setMsg('');
    try { await fn(); setMsg(ok); } catch { setErr('Could not save. Check your connection and try again.'); }
  };
  const submitBlock = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setErr('Give the block a name.');
    if (blocks?.some((b) => b.name.toLowerCase() === name.trim().toLowerCase())) return setErr('That block already exists.');
    if (url.trim() && !isHttpsLink(url)) return setErr('The floor plan link must start with https://');
    void wrap(async () => { await addBlock(me, name, url); setName(''); setUrl(''); }, `Block "${name.trim()}" added.`);
  };
  const submitFlats = (e: FormEvent) => {
    e.preventDefault();
    const which = blockFor || blocks?.[0]?.name || '';
    const fl = Number(floor);
    if (!which) return setErr('Add a block first.');
    if (!Number.isInteger(fl) || fl < -5 || fl > 200) return setErr('Floor must be a whole number from -5 to 200.');
    const { numbers: list, tooLong } = parseFlatNumbers(numbers);
    if (tooLong.length) return setErr(`Flat numbers must be 20 characters or fewer: ${tooLong[0]}`);
    if (!list.length) return setErr('Type at least one flat number, for example A-101, A-102.');
    const have = new Set((flats ?? []).filter((f) => f.block === which).map((f) => f.number.toLowerCase()));
    const fresh = list.filter((n) => !have.has(n.toLowerCase()));
    if (!fresh.length) return setErr('Those flats already exist in this block.');
    void wrap(async () => { await addFlats(me, which, fl, fresh); setNumbers(''); }, `${fresh.length} flat${fresh.length > 1 ? 's' : ''} added to ${which}, floor ${fl}.`);
  };
  const savePlan = (b: Block) => {
    const v = planEdit[b.id] ?? b.floorPlanUrl ?? '';
    if (v.trim() && !isHttpsLink(v)) return setErr('The floor plan link must start with https://');
    void wrap(() => setFloorPlan(me, b, v), `Floor plan link for ${b.name} saved.`);
  };
  const groups = blocks && flats ? groupFlats(blocks, flats) : [];

  return (
    <>
      <h1>Manage society</h1>
      <p><Link to="/society">Back to Society</Link></p>
      {err && <p role="alert" className="form-error">{err}</p>}
      {msg && <p role="status" className="muted">{msg}</p>}

      <form className="card" onSubmit={submitBlock} aria-labelledby="addb-h">
        <h2 id="addb-h">Add a block or tower</h2>
        <label className="field"><span>Block name</span><input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="Tower B" /></label>
        <label className="field"><span>Floor plan link (optional, https)</span><input value={url} onChange={(e) => setUrl(e.target.value)} inputMode="url" placeholder="https://drive.google.com/…" /></label>
        <button type="submit" className="btn">Add block</button>
      </form>

      {blocks && blocks.length > 0 && (
        <section className="card" aria-labelledby="plan-h">
          <h2 id="plan-h">Floor plan links</h2>
          <p className="muted small">The plan stays in your own Drive or website. Make sure the link can be opened by residents.</p>
          {blocks.map((b) => (
            <div key={b.id} className="field">
              <label><span>{b.name}</span>
                <input aria-label={`Floor plan link for ${b.name}`} value={planEdit[b.id] ?? b.floorPlanUrl ?? ''} onChange={(e) => setPlanEdit({ ...planEdit, [b.id]: e.target.value })} inputMode="url" placeholder="https://…" /></label>
              <button type="button" className="btn ghost" onClick={() => savePlan(b)}>Save link for {b.name}</button>
            </div>
          ))}
        </section>
      )}

      <form className="card" onSubmit={submitFlats} aria-labelledby="addf-h">
        <h2 id="addf-h">Add flats</h2>
        <label className="field"><span>Block</span>
          <select value={blockFor || blocks?.[0]?.name || ''} onChange={(e) => setBlockFor(e.target.value)}>
            {blocks?.map((b) => <option key={b.id}>{b.name}</option>)}
          </select></label>
        <label className="field"><span>Floor</span><input value={floor} onChange={(e) => setFloor(e.target.value)} inputMode="numeric" /></label>
        <label className="field"><span>Flat numbers (separate with commas or new lines)</span>
          <textarea value={numbers} onChange={(e) => setNumbers(e.target.value)} rows={3} placeholder="A-101, A-102, A-103" /></label>
        <button type="submit" className="btn" disabled={!blocks?.length}>Add flats</button>
      </form>

      <section className="card" aria-labelledby="list-h">
        <h2 id="list-h">Current flats</h2>
        {flats && flats.length === 0 && <p className="muted">No flats yet.</p>}
        {groups.filter((g) => g.floors.length).map((g) => (
          <div key={g.name}>
            <h3>{g.name}</h3>
            {g.floors.map((f) => (
              <p key={f.floor} className="small"><span className="muted">Floor {f.floor}: </span>
                {f.flats.map((x) => (
                  <span key={x.id} className="chip">{x.number} <button type="button" className="link-btn" aria-label={`Remove flat ${x.number}`} onClick={() => void wrap(() => removeFlat(me, x), `Flat ${x.number} removed.`)}>×</button></span>
                ))}
              </p>
            ))}
          </div>
        ))}
      </section>
    </>
  );
}
