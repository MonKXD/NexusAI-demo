import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { LiveStatusCard } from '../components/LiveStatusCard';
import { useSensors } from '../sensors/SensorProvider';
import { chooseCurrent, fireView, metricText } from '../sensors/types';
import * as data from '../data/service';
import { useNotices } from '../data/NoticesProvider';
import { formatWhen, type Complaint } from '../data/types';
import { ComplaintInbox } from './complaints/StaffComplaintsScreen';
import { useMe } from './complaints/shared';

function Insight({ tag, title, text, tone }: { tag: string; title: string; text: string; tone?: string }) {
  return (
    <div className={`insight ${tone ? `tone-${tone}` : ''}`}>
      <span className="chip">{tag}</span>
      <strong>{title}</strong>
      <span className="muted small">{text}</span>
    </div>
  );
}

/** Resident dashboard. Every line comes from real data: sensor readings, complaints, notices. Nothing is invented. */
function ResidentDashboard() {
  const me = useMe();
  const notices = useNotices();
  const sensors = useSensors();
  const [list, setList] = useState<Complaint[] | null>(null);
  useEffect(() => {
    if (!me) return;
    return data.watchComplaints(me, setList, () => setList([]));
  }, [me?.uid]);
  if (!me) return null;
  const c = sensors ?? chooseCurrent(null, null, 0);
  const fire = fireView(c);
  const tank = metricText(c, (r) => r.tankLevel, 0, '%', 'Water tank');
  const open = list?.filter((x) => x.status === 'open' || x.status === 'inProgress').length;
  const latest = notices?.notices?.slice(0, 3) ?? [];
  const unread = notices?.unread ?? 0;
  const today = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  const first = me.name.split(' ')[0] || me.name;
  return (
    <>
      <header className="hero">
        <span className="chip">Today's briefing · {today}</span>
        <h1>Namaste, {first}</h1>
        <p className="muted">{me.flat ? `Flat ${me.flat}` : 'Flat not set'}</p>
      </header>
      <LiveStatusCard link="/sensors" />
      <section aria-labelledby="know-h" className="stack">
        <h2 id="know-h">What you need to know today</h2>
        <div className="insights">
          <Insight tag="Safety" title="Fire status" text={fire.label === '--' ? 'No current reading' : fire.label} tone={fire.tone} />
          <Insight tag="Water" title="Water tank" text={tank.text === '--' ? 'No current reading' : tank.text} />
          <Insight tag="Complaints" title="Open complaints" text={open === undefined ? 'Loading…' : `${open} open`} />
          <Insight tag="Notices" title="Unread notices" text={notices?.notices ? `${unread} unread` : 'Loading…'} />
        </div>
      </section>
      <section className="card" aria-labelledby="qa-h">
        <h2 id="qa-h">Quick actions</h2>
        <div className="quick">
          <Link to="/complaints/new" className="quick-btn"><Icon name="clipboard" size={20} />New complaint</Link>
          <Link to="/alerts" className="quick-btn"><Icon name="bell" size={20} />Read notices</Link>
          <Link to="/sensors" className="quick-btn"><Icon name="pulse" size={20} />Live sensors</Link>
        </div>
        <p className="muted small">Visitor passes, amenity booking and bills arrive in later phases.</p>
      </section>
      <section className="card" aria-labelledby="mine-h">
        <div className="row"><h2 id="mine-h">My complaints</h2><Link to="/complaints">See all</Link></div>
        <p><strong className="big" aria-label="Open complaints">{open ?? '…'}</strong> <span className="muted">open</span></p>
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
  if (me.role !== 'societyAdmin') return <ResidentDashboard />;
  const first = me.name.split(' ')[0] || me.name;
  return (
    <>
      <h1>Namaste, {first}</h1>
      <LiveStatusCard link="/monitor" />
      <ComplaintInbox limit={5} heading="Complaints needing attention" />
    </>
  );
}
