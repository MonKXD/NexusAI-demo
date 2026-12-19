import { useT } from '../../i18n/I18nProvider';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { friendlyError } from '../../auth/service';
import * as data from '../../data/service';
import { CATEGORY_LABEL, STATUS_LABEL, formatWhen, type Assignee, type Complaint, type ComplaintStatus } from '../../data/types';
import { useOnline } from '../../data/NoticesProvider';
import { StatusChip, useMe } from './shared';

export function ComplaintDetailScreen() {
  const tr = useT();
  const me = useMe();
  const online = useOnline();
  const { id = '' } = useParams();
  const [c, setC] = useState<Complaint | null | undefined>(undefined);
  const [people, setPeople] = useState<Assignee[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const isStaff = me?.role === 'societyAdmin' || me?.role === 'facility';

  useEffect(() => {
    if (!me) return;
    return data.watchComplaint(me, id, setC, () => setC(null));
  }, [me?.uid, id]);
  useEffect(() => {
    if (!me || !isStaff) return;
    return data.watchAssignees(me, setPeople, () => setPeople([]));
  }, [me?.uid, isStaff]);

  async function run(fn: () => Promise<void>) {
    setError('');
    setBusy(true);
    try { await fn(); } catch (e) { setError(friendlyError(e)); }
    setBusy(false);
  }

  if (!me) return null;
  if (c === undefined) return <p className="muted">{tr('Loading…')}</p>;
  const back = me.role === 'resident' ? '/complaints' : me.role === 'societyAdmin' ? '/home' : '/tasks';
  if (c === null)
    return (
      <>
        <p className="muted"><Link to={back}>{tr('← Back')}</Link></p>
        <h1>{tr('Complaint not found')}</h1>
        <p className="muted">{tr('It may have been removed, or you may not have access to it.')}</p>
      </>
    );

  const owner = c.createdBy === me.uid;
  const mine = c.assignedTo === me.uid;
  const set = (s: ComplaintStatus) => run(() => data.changeStatus(me, c, s));

  return (
    <>
      <p className="muted"><Link to={back}>{tr('← Back')}</Link></p>
      <div className="row"><h1>{c.title}</h1><span className="chips">{c.pending && <span className="chip warn">{tr('Pending')}</span>}<StatusChip status={c.status} /></span></div>
      {c.pending && <p className="muted small">{tr('Saved on this device. It will be sent when you are back online.')}</p>}
      <section className="card" aria-label={tr('Complaint details')}>
        <p className="muted">{CATEGORY_LABEL[c.category]} {tr('· Filed')} {formatWhen(c.createdAt)} {tr('by')} {c.createdByName}{tr(', flat')} {c.flat}</p>
        {c.details ? <p style={{ whiteSpace: 'pre-wrap' }}>{c.details}</p> : <p className="muted">{tr('No extra details.')}</p>}
        <p className="muted small">{c.assignedToName ? `Assigned to ${c.assignedToName}. ` : tr('Not assigned yet. ')}{tr('Last update')} {formatWhen(c.updatedAt)}.</p>
      </section>

      {error && <p role="alert" className="form-error">{error}</p>}
      {!online && !c.pending && <p className="muted small" role="note">{tr('Status changes need a connection. Reconnect to change this complaint.')}</p>}

      {owner && (
        <section className="card" aria-label={tr('Your options')}>
          {c.status === 'open' && <button type="button" className="btn ghost" disabled={busy || !online || c.pending} onClick={() => set('closed')}>{tr('Withdraw complaint')}</button>}
          {c.status === 'resolved' && (
            <>
              <p>{tr('Is the problem fixed?')}</p>
              <div className="row">
                <button type="button" className="btn" disabled={busy || !online || c.pending} onClick={() => set('closed')}>{tr('Yes, close it')}</button>
                <button type="button" className="btn ghost" disabled={busy || !online || c.pending} onClick={() => set('open')}>{tr('No, reopen')}</button>
              </div>
            </>
          )}
          {(c.status === 'inProgress' || c.status === 'closed') && <p className="muted">{c.status === 'closed' ? tr('This complaint is closed.') : tr('Someone is working on this.')}</p>}
        </section>
      )}

      {isStaff && (
        <section className="card" aria-label={tr('Manage complaint')}>
          <h2>{tr('Manage')}</h2>
          <label className="field"><span>{tr('Status')}</span>
            <select value={c.status} disabled={busy || !online || c.pending} onChange={(e) => set(e.target.value as ComplaintStatus)}>
              {(Object.keys(STATUS_LABEL) as ComplaintStatus[]).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
            </select>
          </label>
          <label className="field"><span>{tr('Assign to')}</span>
            <select
              value={c.assignedTo ?? ''}
              disabled={busy || !online || c.pending}
              onChange={(e) => {
                const p = people.find((x) => x.uid === e.target.value);
                if (p) void run(() => data.assignComplaint(me, c, p));
              }}
            >
              <option value="" disabled>{people.length ? tr('Choose a person') : tr('No maintenance staff yet')}</option>
              {people.map((p) => <option key={p.uid} value={p.uid}>{p.name}</option>)}
            </select>
          </label>
        </section>
      )}

      {me.role === 'maintenance' && mine && (
        <section className="card" aria-label={tr('Your job')}>
          <div className="row">
            {c.status !== 'inProgress' && c.status !== 'resolved' && <button type="button" className="btn" disabled={busy || !online || c.pending} onClick={() => set('inProgress')}>{tr('Start work')}</button>}
            {c.status === 'inProgress' && <button type="button" className="btn" disabled={busy || !online || c.pending} onClick={() => set('resolved')}>{tr('Mark resolved')}</button>}
            {c.status === 'resolved' && <p className="muted">{tr('Marked resolved. The resident will confirm.')}</p>}
          </div>
        </section>
      )}
    </>
  );
}
