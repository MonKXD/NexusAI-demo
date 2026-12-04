import { Link } from 'react-router-dom';
import { useNotices } from '../data/NoticesProvider';
import { formatWhen } from '../data/types';
import { useMe } from './complaints/shared';

export function AlertsScreen() {
  const ctx = useNotices();
  const me = useMe();
  const { notices, error } = ctx ?? { notices: null, error: '' };

  // Opening a notice marks it read.
  const open = (n: NonNullable<typeof notices>[number]) => { if (me && !n.readBy.includes(me.uid)) ctx?.markRead(n); };

  return (
    <>
      <h1>Alerts</h1>
      <section className="card" aria-labelledby="fire-h">
        <div className="row"><h2 id="fire-h">Fire and sensor alerts</h2><span className="chip warn">No live data yet</span></div>
        <p className="muted small">Sensor alerts start in Phase 5. Until then nothing here says everything is safe.</p>
      </section>
      <section className="card" aria-labelledby="notices-h">
        <h2 id="notices-h">Notices</h2>
        {error && <p role="alert" className="form-error">{error}</p>}
        {notices === null && <p className="muted">Loading…</p>}
        {notices?.length === 0 && !error && <p className="muted">No notices yet.</p>}
        <ul className="plain-list">
          {notices?.map((n) => {
            const unread = !!me && !n.readBy.includes(me.uid);
            return (
              <li key={n.id}>
                <Link to={`/complaint/${n.complaintId}`} className="complaint-row" onClick={() => open(n)}>
                  <span className="row">
                    <strong>{n.title}</strong>
                    {unread && <span className="chip">New</span>}
                  </span>
                  <span className="muted small">{n.body} · {formatWhen(n.createdAt)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
        {!!notices?.some((n) => me && !n.readBy.includes(me.uid)) && (
          <button type="button" className="btn ghost" onClick={() => notices.forEach(open)}>Mark all as read</button>
        )}
      </section>
    </>
  );
}
