import { useT } from '../i18n/I18nProvider';
import { useEffect, useState, type FormEvent } from 'react';
import { addSociety, friendlyError, watchSocieties } from '../auth/service';
import type { Society } from '../auth/types';

export function SocietiesScreen() {
  const tr = useT();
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
    if (!n) return setError(tr('Please enter the society name.'));
    if (n.length > 80 || address.trim().length > 200) return setError(tr('Name or address is too long.'));
    if (list?.some((s) => s.name.toLowerCase() === n.toLowerCase())) return setError(tr('A society with this name already exists.'));
    setBusy(true);
    try {
      await addSociety(n, address);
      setDone(tr('{n} added. People can now choose it when they sign up.', { n }));
      setName('');
      setAddress('');
    } catch (err) {
      setError(friendlyError(err));
    }
    setBusy(false);
  }

  return (
    <>
      <h1>{tr('Societies')}</h1>
      <section className="card" aria-labelledby="add-h">
        <h2 id="add-h">{tr('Add a society')}</h2>
        <form onSubmit={submit} className="form" noValidate>
          <label className="field"><span>{tr('Society name')}</span>
            <input value={name} onChange={(e) => setName(e.target.value)} /></label>
          <label className="field"><span>{tr('Address (optional)')}</span>
            <input value={address} onChange={(e) => setAddress(e.target.value)} /></label>
          {error && <p role="alert" className="form-error">{error}</p>}
          {done && <p role="status">{done}</p>}
          <button type="submit" className="btn" disabled={busy}>{busy ? tr('Adding…') : tr('Add society')}</button>
        </form>
      </section>
      <section className="card" aria-labelledby="list-h">
        <h2 id="list-h">{tr('All societies')}</h2>
        {list === null && <p className="muted">{tr('Loading…')}</p>}
        {list?.length === 0 && <p className="muted">{tr('No societies yet. Add the first one above.')}</p>}
        <ul className="plain-list">
          {list?.map((s) => (
            <li key={s.id}><strong>{s.name}</strong>{s.address ? <span className="muted"> · {s.address}</span> : null}</li>
          ))}
        </ul>
      </section>
    </>
  );
}
