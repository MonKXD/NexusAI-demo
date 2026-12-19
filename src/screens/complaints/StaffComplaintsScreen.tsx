import { useT } from '../../i18n/I18nProvider';
import { useEffect, useState } from 'react';
import * as data from '../../data/service';
import type { Complaint } from '../../data/types';
import { ComplaintRow, useMe } from './shared';

/** Admin home inbox, facility manager "Tasks", and maintenance "Tasks" (only what is assigned to them). */
export function ComplaintInbox({ limit, heading }: { limit?: number; heading?: string }) {
  const tr = useT();
  const me = useMe();
  const [list, setList] = useState<Complaint[] | null>(null);
  const [error, setError] = useState('');
  const [showDone, setShowDone] = useState(false);

  useEffect(() => {
    if (!me) return;
    return data.watchComplaints(me, setList, () => { setError(tr('Could not load complaints. Check your connection.')); setList([]); });
  }, [me?.uid]);

  const active = list?.filter((c) => c.status === 'open' || c.status === 'inProgress') ?? [];
  const done = list?.filter((c) => c.status === 'resolved' || c.status === 'closed') ?? [];
  const shown = showDone ? [...active, ...done] : active;
  const cut = limit ? shown.slice(0, limit) : shown;
  const unassigned = active.filter((c) => !c.assignedTo).length;

  return (
    <section className="card" aria-labelledby="inbox-h">
      <div className="row">
        <h2 id="inbox-h">{heading ?? tr('Complaints')}</h2>
        {list && <span className="chip warn">{active.length} {tr('active')}{unassigned ? ` · ${unassigned} unassigned` : ''}</span>}
      </div>
      {error && <p role="alert" className="form-error">{error}</p>}
      {list === null && <p className="muted">{tr('Loading…')}</p>}
      {list && cut.length === 0 && !error && <p className="muted">{me?.role === 'maintenance' ? tr('No jobs assigned to you.') : tr('No active complaints. All caught up.')}</p>}
      {cut.length > 0 && <ul className="plain-list">{cut.map((c) => <ComplaintRow key={c.id} c={c} showPerson={me?.role !== 'maintenance'} />)}</ul>}
      <button type="button" className="btn ghost" onClick={() => setShowDone((v) => !v)}>{showDone ? tr('Hide finished') : `Show finished (${done.length})`}</button>
    </section>
  );
}

export function TasksScreen() {
  const tr = useT();
  const me = useMe();
  return (
    <>
      <h1>{tr('Tasks')}</h1>
      <p className="muted">{me?.role === 'maintenance' ? tr('Jobs assigned to you.') : tr('Every complaint in your society. Open one to assign it or change its status.')}</p>
      <ComplaintInbox />
    </>
  );
}
