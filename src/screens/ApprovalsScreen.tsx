import { useT } from '../i18n/I18nProvider';
import { useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { decide, friendlyError, watchPending } from '../auth/service';
import { ROLE_LABEL, STAFF_ROLES, type AccountRole, type Profile } from '../auth/types';

const defaultRole = (p: Profile): AccountRole => p.requestedRole ?? 'resident';

export function ApprovalsScreen({ me }: { me: Profile }) {
  const tr = useT();
  const [list, setList] = useState<Profile[] | null>(null);
  const [error, setError] = useState('');
  const [roles, setRoles] = useState<Record<string, AccountRole>>({});
  const [busy, setBusy] = useState('');
  const isSuper = me.role === 'superAdmin';
  const options = isSuper ? [...STAFF_ROLES, { id: 'societyAdmin' as AccountRole, label: 'Society admin' }] : STAFF_ROLES;

  useEffect(
    () => watchPending(me, setList, (e) => { setError(friendlyError(e)); setList([]); }),
    [me.uid, me.role, me.societyId],
  );

  async function act(p: Profile, outcome: 'active' | 'rejected') {
    setError('');
    setBusy(p.uid);
    try {
      await decide(me, p, outcome, roles[p.uid] ?? defaultRole(p));
    } catch (e) {
      setError(friendlyError(e));
    }
    setBusy('');
  }

  return (
    <>
      <h1>{tr('Requests')}</h1>
      <p className="muted">
        {isSuper
          ? tr('People waiting in every society. Only you can make someone a society admin.')
          : tr('People in your society waiting to join. Choose their role, then approve.')}
      </p>
      {error && <p role="alert" className="form-error">{error}</p>}
      {list === null && <p className="muted">{tr('Loading…')}</p>}
      {list?.length === 0 && !error && <section className="card"><p>{tr('No one is waiting. All caught up.')}</p></section>}
      {list?.map((p) => (
        <section key={p.uid} className="card" aria-label={tr('Request from {name}', { name: p.name })}>
          <div className="row"><h2>{p.name}</h2><span className="chip warn">{tr('Pending')}</span></div>
          <p className="muted">{p.email} · {p.phone} {tr('· Flat')} {p.flat} {tr('· Asked for:')} {ROLE_LABEL[defaultRole(p)]}{isSuper ? ` · ${p.societyId}` : ''}</p>
          <label className="field">
            <span>{tr('Role')}</span>
            <select value={roles[p.uid] ?? defaultRole(p)} onChange={(e) => setRoles((r) => ({ ...r, [p.uid]: e.target.value as AccountRole }))}>
              {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
            </select>
          </label>
          <div className="row">
            <button type="button" className="btn" disabled={busy === p.uid} onClick={() => act(p, 'active')}>{tr('Approve')}</button>
            <button type="button" className="btn ghost" disabled={busy === p.uid} onClick={() => act(p, 'rejected')}>{tr('Reject')}</button>
          </div>
        </section>
      ))}
    </>
  );
}

/** Wrapper so the route can read the signed-in profile. */
export function ApprovalsRoute() {
  const { state } = useAuth();
  return state.phase === 'in' ? <ApprovalsScreen me={state.profile} /> : null;
}
