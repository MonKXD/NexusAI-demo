import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import * as data from '../../data/service';
import type { Complaint, ComplaintStatus } from '../../data/types';
import { STATUS_LABEL } from '../../data/types';
import { ComplaintRow, useMe } from './shared';

type Filter = 'active' | ComplaintStatus | 'all';
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'active', label: 'Active' },
  { id: 'resolved', label: STATUS_LABEL.resolved },
  { id: 'closed', label: STATUS_LABEL.closed },
  { id: 'all', label: 'All' },
];

/** Resident: my complaints. */
export function ComplaintsScreen() {
  const me = useMe();
  const [list, setList] = useState<Complaint[] | null>(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<Filter>('active');

  useEffect(() => {
    if (!me) return;
    return data.watchComplaints(me, setList, () => { setError('Could not load your complaints. Check your connection.'); setList([]); });
  }, [me?.uid]);

  const shown = list?.filter((c) => (filter === 'all' ? true : filter === 'active' ? c.status === 'open' || c.status === 'inProgress' : c.status === filter));

  return (
    <>
      <div className="row"><h1>Complaints</h1><Link to="/complaints/new" className="btn">New complaint</Link></div>
      <div className="seg" role="radiogroup" aria-label="Show">
        {FILTERS.map((f) => (
          <button key={f.id} type="button" role="radio" aria-checked={filter === f.id} className={filter === f.id ? 'on' : ''} onClick={() => setFilter(f.id)}>{f.label}</button>
        ))}
      </div>
      {error && <p role="alert" className="form-error">{error}</p>}
      {list === null && <p className="muted">Loading…</p>}
      {shown?.length === 0 && !error && (
        <section className="card">
          <p>{filter === 'active' ? 'Sab theek hai! You have no open complaints.' : 'Nothing to show here.'}</p>
        </section>
      )}
      {!!shown?.length && <ul className="plain-list">{shown.map((c) => <ComplaintRow key={c.id} c={c} />)}</ul>}
    </>
  );
}
