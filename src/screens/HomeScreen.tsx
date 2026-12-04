import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { LiveStatusCard } from '../components/LiveStatusCard';
import * as data from '../data/service';
import { useNotices } from '../data/NoticesProvider';
import { formatWhen, type Complaint } from '../data/types';
import { ComplaintInbox } from './complaints/StaffComplaintsScreen';
import { useMe } from './complaints/shared';

function ResidentSummary() {
  const me = useMe();
  const notices = useNotices();
  const [list, setList] = useState<Complaint[] | null>(null);
  useEffect(() => {
    if (!me) return;
    return data.watchComplaints(me, setList, () => setList([]));
  }, [me?.uid]);
  const open = list?.filter((c) => c.status === 'open' || c.status === 'inProgress').length;
  const latest = notices?.notices?.slice(0, 3) ?? [];
  return (
    <>
      <section className="card" aria-labelledby="mine-h">
        <div className="row"><h2 id="mine-h">My complaints</h2><Link to="/complaints">See all</Link></div>
        <p><strong className="big" aria-label="Open complaints">{open ?? '…'}</strong> <span className="muted">open</span></p>
        <Link to="/complaints/new" className="btn ghost">New complaint</Link>
      </section>
      <section className="card" aria-labelledby="latest-h">
        <div className="row"><h2 id="latest-h">Latest notices</h2><Link to="/alerts">See all</Link></div>
        {notices?.notices === null && <p className="muted">Loading…</p>}
        {latest.length === 0 && notices?.notices && <p className="muted">No notices yet.</p>}
        <ul className="plain-list">
          {latest.map((n) => (
            <li key={n.id}><strong>{n.title}</strong><br /><span className="muted small">{n.body} · {formatWhen(n.createdAt)}</span></li>
          ))}
        </ul>
      </section>
    </>
  );
}

export function HomeScreen() {
  const me = useMe();
  if (!me) return null;
  const first = me.name.split(' ')[0] || me.name;
  return (
    <>
      <h1>Namaste, {first}</h1>
      <LiveStatusCard />
      {me.role === 'societyAdmin' ? <ComplaintInbox limit={5} heading="Complaints needing attention" /> : <ResidentSummary />}
    </>
  );
}
