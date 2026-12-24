import { useT } from '../i18n/I18nProvider';
import { useEffect, useState } from 'react';
import { collection, onSnapshot, type Timestamp } from 'firebase/firestore';
import { Link } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { LiveStatusCard } from '../components/LiveStatusCard';
import { useSensors } from '../sensors/SensorProvider';
import { chooseCurrent, fireView, metricText } from '../sensors/types';
import * as data from '../data/service';
import * as authService from '../auth/service';
import { getFirebase } from '../firebase/config';
import type { Profile, Society } from '../auth/types';
import { summariseDevices, type DeviceDoc } from '../sensors/overview';
import { useNotices } from '../data/NoticesProvider';
import { alertLink, canShowIn3D } from '../twin/focus';
import { formatWhen, type Complaint } from '../data/types';
import { watchInvoices } from '../payments/service';
import { rupees, todayStr, totals, type Invoice } from '../payments/types';
import { ComplaintInbox } from './complaints/StaffComplaintsScreen';
import { useMe } from './complaints/shared';
import { NoticeItem, useBoard } from './board/BoardScreen';
import { factsFor, useChecklists } from './move/MoveScreen';
import { progress } from '../move/types';
import { useEvents } from './events/EventsScreen';
import { byStart, isOver } from '../events/types';
import { dayStr, isLive, seenBy, sortBoard } from '../board/types';

function Insight({ tag, title, text, tone }: { tag: string; title: string; text: string; tone?: string }) {
  return (
    <div className={`insight ${tone ? `tone-${tone}` : ''}`}>
      <span className="chip">{tag}</span>
      <strong>{title}</strong>
      <span className="muted small">{text}</span>
    </div>
  );
}

const NO_READING = 'No current reading';

function Header({ me, place }: { me: Profile; place: string }) {
  const tr = useT();
  const today = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  const first = me.name.split(' ')[0] || me.name;
  return (
    <header className="hero">
      <span className="chip">{tr('Today\'s briefing ·')} {today}</span>
      <h1>{tr('Namaste,')} {first}</h1>
      <p className="muted">{place}</p>
    </header>
  );
}

function Insights({ items }: { items: { tag: string; title: string; text: string; tone?: string }[] }) {
  const tr = useT();
  return (
    <section aria-labelledby="know-h" className="stack">
      <h2 id="know-h">{tr('What you need to know today')}</h2>
      <div className="insights">{items.map((i) => <Insight key={i.title} {...i} />)}</div>
    </section>
  );
}

function Quick({ links, note }: { links: { to: string; icon: 'clipboard' | 'bell' | 'pulse' | 'grid'; label: string }[]; note?: string }) {
  const tr = useT();
  return (
    <section className="card" aria-labelledby="qa-h">
      <h2 id="qa-h">{tr('Quick actions')}</h2>
      <div className="quick">
        {links.map((l) => <Link key={l.to + l.label} to={l.to} className="quick-btn"><Icon name={l.icon} size={20} />{l.label}</Link>)}
      </div>
      {note && <p className="muted small">{note}</p>}
    </section>
  );
}

/** Active notices from the admin and facility manager (Phase 24), pinned and urgent first. */
function BoardCard() {
  const tr = useT();
  const me = useMe();
  const list = useBoard(me);
  if (!me) return null;
  const today = dayStr(Date.now());
  const live = sortBoard((list ?? []).filter((n) => seenBy(n, me.role) && isLive(n, today))).slice(0, 3);
  if (list !== null && live.length === 0) return null;
  return (
    <section className="card" aria-labelledby="board-h">
      <div className="row"><h2 id="board-h">{tr('Notice board')}</h2><Link to="/notices">{tr('See all')}</Link></div>
      {list === null && <p className="muted">{tr('Loading…')}</p>}
      <ul className="plain-list board-list">{live.map((n) => <li key={n.id} className={`board-item${n.urgent ? ' urgent' : ''}`}><NoticeItem n={n} /></li>)}</ul>
    </section>
  );
}

/** The next two events. Hidden when there are none. */
function EventsCard() {
  const tr = useT();
  const me = useMe();
  const list = useEvents(me);
  const now = Date.now();
  const next = (list ?? []).filter((e) => !isOver(e, now)).sort(byStart).slice(0, 2);
  if (!me || next.length === 0) return null;
  return (
    <section className="card" aria-labelledby="events-h">
      <div className="row"><h2 id="events-h">{tr('Upcoming events')}</h2><Link to="/events">{tr('See all')}</Link></div>
      <ul className="plain-list">{next.map((e) => <li key={e.id}><strong>{e.title}</strong><br /><span className="muted small">{e.day} · {e.start}{e.place ? ` · ${e.place}` : ''} · {e.goingCount} {tr('going')}</span></li>)}</ul>
    </section>
  );
}

/** A resident with an open move-in or move-out checklist sees how far it has got. */
function MoveCard() {
  const tr = useT();
  const me = useMe();
  const list = useChecklists(me && me.role === 'resident' ? me : null);
  const [inv, setInv] = useState<Invoice[] | null>(null);
  useEffect(() => (me && me.role === 'resident' ? watchInvoices(me, setInv, () => setInv([])) : undefined), [me?.uid, me?.societyId]);
  const mine = (list ?? []).filter((c) => c.status === 'open');
  if (!me || mine.length === 0) return null;
  return (
    <section className="card" aria-labelledby="move-h">
      <div className="row"><h2 id="move-h">{tr('Move in / move out')}</h2><Link to="/moves">{tr('See all')}</Link></div>
      <ul className="plain-list">{mine.map((c) => { const p = progress(c, factsFor(c, [{ uid: me.uid, name: me.name, flat: me.flat, role: me.role }], inv)); return <li key={c.id}><strong>{c.kind === 'in' ? tr('Move in') : tr('Move out')}</strong> · {p.done} {tr('of')} {p.total} {tr('steps done')}</li>; })}</ul>
    </section>
  );
}

function LatestNotices() {
  const tr = useT();
  const notices = useNotices();
  const latest = notices?.notices?.slice(0, 3) ?? [];
  const me = useMe();
  return (
    <section className="card" aria-labelledby="latest-h">
      <div className="row"><h2 id="latest-h">{tr('Latest notices')}</h2><Link to="/alerts">{tr('See all')}</Link></div>
      {notices?.notices === null && <p className="muted">{tr('Loading…')}</p>}
      {latest.length === 0 && notices?.notices && <p className="muted">{tr('No notices yet.')}</p>}
      <ul className="plain-list">
        {latest.map((n) => (
          <li key={n.id}><strong>{n.title}</strong><br /><span className="muted small">{n.body} · {formatWhen(n.createdAt)}</span>{me && canShowIn3D(n.type, me.role) && <><br /><Link className="btn ghost" to={alertLink(n.type as 'leakAlert', n.createdAt, n.by)}>{tr('Show in 3D')}</Link></>}</li>
        ))}
      </ul>
    </section>
  );
}

/** Fire and water-tank insight cards. They read the same current sensor data as the live card: never a made-up value. */
function useSensorInsights() {
  const sensors = useSensors();
  const c = sensors ?? chooseCurrent(null, null, 0);
  const fire = fireView(c);
  const tank = metricText(c, (r) => r.tankLevel, 0, '%', 'Water tank');
  return [
    { tag: 'Safety', title: 'Fire status', text: fire.label === '--' ? NO_READING : fire.label, tone: fire.tone },
    { tag: 'Water', title: 'Water tank', text: tank.text === '--' ? NO_READING : tank.text },
  ];
}

function useMyComplaints(me: Profile) {
  const [list, setList] = useState<Complaint[] | null>(null);
  useEffect(() => data.watchComplaints(me, setList, () => setList([])), [me.uid]);
  return list?.filter((x) => x.status === 'open' || x.status === 'inProgress').length;
}

function usePendingPeople(me: Profile) {
  const [list, setList] = useState<Profile[] | null>(null);
  useEffect(() => authService.watchPending(me, setList, () => setList([])), [me.uid, me.role, me.societyId]);
  return list;
}

function useUnreadCard() {
  const notices = useNotices();
  return { tag: 'Notices', title: 'Unread notices', text: notices?.notices ? `${notices.unread} unread` : 'Loading…' };
}

/** Bills: residents see their own flat's, the accountant and admin see everyone's. Loads only when asked for. */
function useBills(me: Profile, enabled: boolean) {
  const [list, setList] = useState<Invoice[] | null>(null);
  useEffect(() => (enabled ? watchInvoices(me, setList, () => setList([])) : undefined), [me.uid, me.flat, enabled]);
  return list;
}

const shown = (n: number | undefined, word: string) => (n === undefined ? 'Loading…' : `${n} ${word}`);

/** Resident dashboard. Every line comes from real data: sensor readings, complaints, notices. */
function ResidentHome({ me }: { me: Profile }) {
  const tr = useT();
  const open = useMyComplaints(me);
  const unread = useUnreadCard();
  const bills = useBills(me, true);
  const t = bills && totals(bills, todayStr());
  const dues = t === null ? 'Loading…' : bills!.length === 0 ? 'No bills yet' : t.due + t.overdue === 0 ? 'Nothing due' : `${rupees(t.due + t.overdue)} to pay${t.overdueCount ? ` · ${t.overdueCount} overdue` : ''}`;
  return (
    <>
      <Header me={me} place={me.flat ? `Flat ${me.flat}` : 'Flat not set'} />
      <LiveStatusCard link="/sensors" />
      <Insights items={[...useSensorInsights(), { tag: 'Complaints', title: 'Open complaints', text: shown(open, 'open') }, { tag: 'Money', title: 'Maintenance dues', text: dues, tone: t && t.overdueCount ? 'bad' : undefined }, unread]} />
      <Quick
        links={[{ to: '/complaints/new', icon: 'clipboard', label: 'New complaint' }, { to: '/alerts', icon: 'bell', label: 'Read notices' }, { to: '/sensors', icon: 'pulse', label: 'Live sensors' }, { to: '/society', icon: 'grid', label: 'Society directory' }, { to: '/twin', icon: 'grid', label: '3D view' }, { to: '/showcase', icon: 'grid', label: 'Showcase' }, { to: '/visitors', icon: 'clipboard', label: 'Visitor passes' }, { to: '/helpers', icon: 'clipboard', label: 'My helpers' }, { to: '/parcels', icon: 'clipboard', label: 'Parcels' }, { to: '/lost-found', icon: 'clipboard', label: 'Lost and found' }, { to: '/vehicles', icon: 'clipboard', label: 'Vehicles' }, { to: '/events', icon: 'grid', label: 'Events' }, { to: '/contacts', icon: 'clipboard', label: 'Contacts' }, { to: '/amenities', icon: 'grid', label: 'Book amenity' }, { to: '/parking', icon: 'grid', label: 'Parking' }, { to: '/payments', icon: 'clipboard', label: 'Pay maintenance' }, { to: '/water', icon: 'pulse', label: 'Water' }, { to: '/electricity', icon: 'pulse', label: 'Electricity' }]}
      />
      <section className="card" aria-labelledby="mine-h">
        <div className="row"><h2 id="mine-h">{tr('My complaints')}</h2><Link to="/complaints">{tr('See all')}</Link></div>
        <p><strong className="big" aria-label={tr('Open complaints')}>{open ?? '…'}</strong> <span className="muted">{tr('open')}</span></p>
      </section>
      <BoardCard />
      <MoveCard />
      <EventsCard />
      <LatestNotices />
    </>
  );
}

/** Visitors cannot read sensors or complaints (security rules), so they see only what they may. */
function VisitorHome({ me }: { me: Profile }) {
  const tr = useT();
  return (
    <>
      <Header me={me} place="Visitor" />
      <Insights items={[useUnreadCard()]} />
      <p className="muted small">{tr('Sensor readings are shown to residents and staff only.')}</p>
      <Quick links={[{ to: '/alerts', icon: 'bell', label: 'Read notices' }, { to: '/events', icon: 'grid', label: 'Events' }, { to: '/contacts', icon: 'clipboard', label: 'Contacts' }]} />
      <BoardCard />
      <EventsCard />
      <LatestNotices />
    </>
  );
}

/** Guard, accountant, facility manager and maintenance share this layout; cards differ. */
function StaffHome({ me }: { me: Profile }) {
  const open = useMyComplaints(me);
  const unread = useUnreadCard();
  const works = me.role === 'facility' || me.role === 'maintenance';
  const bills = useBills(me, me.role === 'accountant');
  const bt = bills && totals(bills, todayStr());
  const label = { guard: 'Security guard', accountant: 'Accountant', facility: 'Facility manager', maintenance: 'Maintenance' }[me.role as 'guard'] ?? 'Staff';
  const third = works
    ? { tag: 'Work', title: me.role === 'maintenance' ? 'Jobs assigned to me' : 'Active complaints', text: shown(open, 'active') }
    : me.role === 'guard'
      ? { tag: 'Gate', title: 'Visitors', text: 'Coming in a later phase' }
      : { tag: 'Money', title: 'Bills', text: bt === null ? 'Loading…' : bills!.length === 0 ? 'No bills yet' : `${bt.overdueCount} overdue · ${bt.awaiting} to confirm` };
  return (
    <>
      <Header me={me} place={label} />
      <LiveStatusCard />
      <Insights items={[...useSensorInsights(), third, unread]} />
      <Quick links={[...(me.role === 'accountant' ? [{ to: '/analytics', icon: 'pulse' as const, label: 'Analytics' }, { to: '/export', icon: 'clipboard' as const, label: 'Export bills' }] : []), ...(me.role === 'facility' || me.role === 'guard' ? [{ to: '/cameras', icon: 'grid' as const, label: 'Cameras' }] : []), ...(me.role === 'facility' ? [{ to: '/parcels', icon: 'clipboard' as const, label: 'Parcels' }, { to: '/lost-found', icon: 'clipboard' as const, label: 'Lost and found' }, { to: '/gate', icon: 'grid' as const, label: 'Gate' }, { to: '/notices', icon: 'bell' as const, label: 'Notice board' }] : []), ...(me.role === 'facility' ? [{ to: '/water', icon: 'pulse' as const, label: 'Water' }, { to: '/electricity', icon: 'pulse' as const, label: 'Electricity' }] : []), ...(works ? [{ to: '/tasks', icon: 'clipboard' as const, label: 'Work list' }] : []), { to: '/alerts', icon: 'bell', label: 'Read notices' }, { to: '/society', icon: 'grid', label: 'Society directory' }, { to: '/twin', icon: 'grid' as const, label: '3D view' }, { to: '/showcase', icon: 'grid' as const, label: 'Showcase' }, ...(me.role === 'guard' ? [{ to: '/visitors', icon: 'clipboard' as const, label: 'Scan pass' }, { to: '/helpers', icon: 'clipboard' as const, label: 'Helper entry' }, { to: '/parcels', icon: 'clipboard' as const, label: 'Parcels' }, { to: '/lost-found', icon: 'clipboard' as const, label: 'Lost and found' }, { to: '/vehicles', icon: 'clipboard' as const, label: 'Vehicles' }, { to: '/events', icon: 'grid' as const, label: 'Events' }, { to: '/contacts', icon: 'clipboard' as const, label: 'Contacts' }, { to: '/parking', icon: 'grid' as const, label: 'Parking' }] : [])]} />
      {works && <ComplaintInbox limit={5} heading={me.role === 'maintenance' ? 'My tasks' : 'Complaints needing attention'} />}
      <BoardCard />
      <EventsCard />
      <LatestNotices />
    </>
  );
}

function PeopleWaiting({ list }: { list: Profile[] | null }) {
  const tr = useT();
  return (
    <section className="card" aria-labelledby="wait-h">
      <div className="row"><h2 id="wait-h">{tr('Waiting for approval')}</h2><Link to="/requests">{tr('Review people')}</Link></div>
      {list === null && <p className="muted">{tr('Loading…')}</p>}
      {list && list.length === 0 && <p className="muted">{tr('Nobody is waiting.')}</p>}
      <ul className="plain-list">
        {list?.slice(0, 5).map((p) => <li key={p.uid}><strong>{p.name}</strong><br /><span className="muted small">{tr('Asked to join as')} {p.requestedRole ?? p.role}</span></li>)}
      </ul>
    </section>
  );
}

/** Society admin: people waiting first, then complaints. */
function AdminHome({ me }: { me: Profile }) {
  const pending = usePendingPeople(me);
  const open = useMyComplaints(me);
  return (
    <>
      <Header me={me} place="Society admin" />
      <LiveStatusCard link="/monitor" />
      <Insights items={[{ tag: 'People', title: 'Pending approvals', text: shown(pending?.length, 'waiting') }, { tag: 'Complaints', title: 'Active complaints', text: shown(open, 'active') }, ...useSensorInsights()]} />
      <Quick links={[{ to: '/requests', icon: 'clipboard', label: 'Review people' }, { to: '/audit', icon: 'clipboard', label: 'Audit' }, { to: '/monitor', icon: 'pulse', label: 'Watch sensors' }, { to: '/society', icon: 'grid', label: 'Society directory' }, { to: '/twin', icon: 'grid', label: '3D view' }, { to: '/floor-plans', icon: 'grid', label: 'Floor plans' }, { to: '/showcase', icon: 'grid', label: 'Showcase' }, { to: '/visitors', icon: 'clipboard', label: 'Visitor log' }, { to: '/notices', icon: 'bell', label: 'Notice board' }, { to: '/moves', icon: 'clipboard', label: 'Move in / out' }, { to: '/helpers', icon: 'clipboard', label: 'Helpers' }, { to: '/parcels', icon: 'clipboard', label: 'Parcels' }, { to: '/lost-found', icon: 'clipboard', label: 'Lost and found' }, { to: '/vehicles', icon: 'clipboard', label: 'Vehicles' }, { to: '/events', icon: 'grid', label: 'Events' }, { to: '/contacts', icon: 'clipboard', label: 'Contacts' }, { to: '/amenities', icon: 'grid', label: 'Amenities' }, { to: '/parking', icon: 'grid', label: 'Parking' }, { to: '/payments', icon: 'clipboard', label: 'Payments' }, { to: '/reminders', icon: 'bell', label: 'Reminders' }, { to: '/analytics', icon: 'pulse', label: 'Analytics' }, { to: '/export', icon: 'clipboard', label: 'Export data' }, { to: '/water', icon: 'pulse', label: 'Water' }, { to: '/electricity', icon: 'pulse', label: 'Electricity' }, { to: '/devices', icon: 'grid', label: 'Devices' }, { to: '/hardware', icon: 'grid', label: 'Hardware' }, { to: '/cameras', icon: 'grid', label: 'Cameras' }, { to: '/gate', icon: 'grid', label: 'Gate' }, { to: '/alerts', icon: 'bell', label: 'Read notices' }]} />
      <PeopleWaiting list={pending} />
      <ComplaintInbox limit={5} heading="Complaints needing attention" />
    </>
  );
}

/** One listener per society on its latest device readings (super admin may read all of them). */
function useDeviceDocs(societies: Society[] | null) {
  const [byId, setById] = useState<Record<string, DeviceDoc[]>>({});
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!societies) return;
    const { db } = getFirebase();
    const stops = societies.map((s) => onSnapshot(
      collection(db, 'societies', s.id, 'sensorLatest'),
      (snap) => setById((cur) => ({ ...cur, [s.id]: snap.docs.map((d) => {
        const data = d.data({ serverTimestamps: 'estimate' });
        return { societyId: s.id, data, receivedAt: (data.receivedAt as Timestamp | null)?.toMillis?.() ?? null };
      }) })),
      () => setById((cur) => ({ ...cur, [s.id]: [] })),
    ));
    return () => stops.forEach((f) => f());
  }, [societies?.map((s) => s.id).join(',')]);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  return { docs: Object.values(byId).flat(), ready: societies !== null && societies.every((s) => s.id in byId), now };
}

function SuperHome({ me }: { me: Profile }) {
  const tr = useT();
  const [societies, setSocieties] = useState<Society[] | null>(null);
  useEffect(() => authService.watchSocieties(setSocieties, () => setSocieties([])), []);
  const pending = usePendingPeople(me);
  const unread = useUnreadCard();
  const { docs, ready, now } = useDeviceDocs(societies);
  const o = summariseDevices(docs, now);
  const sensors = !ready ? 'Loading…' : o.live + o.offline === 0 ? 'No device has reported yet' : `${o.live} live${o.offline ? ` · ${o.offline} offline` : ''}`;
  const fire = !ready ? 'Loading…' : o.fire > 0 ? `${o.fire} society alarm${o.fire > 1 ? 's' : ''} now` : o.live === 0 ? NO_READING : 'None from live devices';
  return (
    <>
      <Header me={me} place="Super admin" />
      <Insights items={[
        { tag: 'Societies', title: 'Societies', text: societies ? `${societies.length} added` : 'Loading…' },
        { tag: 'People', title: 'Waiting requests', text: shown(pending?.length, 'waiting') },
        { tag: 'Sensors', title: 'Devices reporting', text: sensors },
        { tag: 'Safety', title: 'Fire alerts', text: fire, tone: o.fire > 0 ? 'bad' : undefined },
        unread,
      ]} />
      <Quick links={[{ to: '/societies', icon: 'grid', label: 'Add society' }, { to: '/requests', icon: 'clipboard', label: 'Review people' }, { to: '/alerts', icon: 'bell', label: 'Read notices' }]} />
      <section className="card" aria-labelledby="soc-h">
        <div className="row"><h2 id="soc-h">{tr('Societies')}</h2><Link to="/societies">{tr('Manage')}</Link></div>
        {societies && societies.length === 0 && <p className="muted">{tr('No societies yet.')}</p>}
        <ul className="plain-list">{societies?.slice(0, 6).map((s) => <li key={s.id}><strong>{s.name}</strong>{s.address && <><br /><span className="muted small">{s.address}</span></>}</li>)}</ul>
      </section>
      <PeopleWaiting list={pending} />
    </>
  );
}

export function HomeScreen() {
  const me = useMe();
  if (!me) return null;
  const home = me.role === 'resident' ? <ResidentHome me={me} />
    : me.role === 'visitor' ? <VisitorHome me={me} />
    : me.role === 'societyAdmin' ? <AdminHome me={me} />
    : me.role === 'superAdmin' ? <SuperHome me={me} />
    : <StaffHome me={me} />;
  return me.role === 'visitor' || me.role === 'superAdmin' ? home : <><SosLink />{home}</>;
}

/** Always one tap away on Home for everyone except visitors and the super admin. */
function SosLink() {
  const tr = useT();
  return <Link to="/sos" className="sos-link">{tr('SOS · Emergency')}</Link>;
}
