import { useEffect, useState, type FormEvent } from 'react';
import { addSociety, friendlyError, watchSocieties } from '../auth/service';
import type { Society } from '../auth/types';

export function SocietiesScreen() {
  const [list, setList] = useState<Society[] | null>(null);
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => watchSocieties(setList, (e) => { setError(friendlyError(e)); setList([]); }), []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setDone('');
    const n = name.trim();
    if (!n) return setError('Please enter the society name.');
    if (n.length > 80 || address.trim().length > 200) return setError('Name or address is too long.');
    if (list?.some((s) => s.name.toLowerCase() === n.toLowerCase())) return setError('A society with this name already exists.');
    setBusy(true);
    try {
      await addSociety(n, address);
      setDone(`${n} added. People can now choose it when they sign up.`);
      setName('');
      setAddress('');
    } catch (err) {
      setError(friendlyError(err));
    }
    setBusy(false);
  }

  return (
    <>
      <h1>Societies</h1>
      <section className="card" aria-labelledby="add-h">
        <h2 id="add-h">Add a society</h2>
        <form onSubmit={submit} className="form" noValidate>
          <label className="field"><span>Society name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} /></label>
          <label className="field"><span>Address (optional)</span>
            <input value={address} onChange={(e) => setAddress(e.target.value)} /></label>
          {error && <p role="alert" className="form-error">{error}</p>}
          {done && <p role="status">{done}</p>}
          <button type="submit" className="btn" disabled={busy}>{busy ? 'Adding…' : 'Add society'}</button>
        </form>
      </section>
      <section className="card" aria-labelledby="list-h">
        <h2 id="list-h">All societies</h2>
        {list === null && <p className="muted">Loading…</p>}
        {list?.length === 0 && <p className="muted">No societies yet. Add the first one above.</p>}
        <ul className="plain-list">
          {list?.map((s) => (
            <li key={s.id}><strong>{s.name}</strong>{s.address ? <span className="muted"> · {s.address}</span> : null}</li>
          ))}
        </ul>
      </section>
    </>
  );
}
