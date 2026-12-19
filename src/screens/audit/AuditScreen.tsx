import { useT } from '../../i18n/I18nProvider';
import { useEffect, useMemo, useState } from 'react';
import type { Profile } from '../../auth/types';
import { ACTION_LABEL, watchAudit, type AuditRow } from '../../audit/service';
import { watchDirectory } from '../../society/service';
import { useMe } from '../complaints/shared';

export function AuditScreen() {
  const me = useMe();
  if (!me) return null;
  return <Inner me={me} />;
}

function Inner({ me }: { me: Profile }) {
  const tr = useT();
  const [rows, setRows] = useState<AuditRow[] | null>(null);
  const [names, setNames] = useState<Map<string, string>>(new Map());
  const [failed, setFailed] = useState('');
  useEffect(() => watchAudit(me, setRows, () => { setRows([]); setFailed('The history could not be loaded. Check your connection and try again.'); }), [me.uid]);
  useEffect(() => watchDirectory(me, (l) => setNames(new Map(l.map((d) => [d.uid, d.name]))), () => {}), [me.uid]);
  const shown = useMemo(() => (rows ?? []).slice(0, 200), [rows]);
  return (
    <div className="stack">
      <h1>{tr('Audit')}</h1>
      <p className="muted small">{tr('Who changed approvals, power and water limits, and bills, and when. The newest 200 entries. Gate commands have their own log on the Gate screen. Rows are added by the app together with each change and cannot be edited or deleted; they are not a substitute for a security review.')}</p>
      {failed && <p role="alert" className="form-error">{failed}</p>}
      {rows === null ? <p className="muted" role="status">{tr('Loading…')}</p> : shown.length === 0 ? <p className="muted">{tr('Nothing recorded yet.')}</p> : (
        <ul className="plain-list" aria-label={tr('Audit entries')}>
          {shown.map((r) => (
            <li key={r.id} className="card">
              <strong>{ACTION_LABEL[r.action] ?? r.action}</strong>
              {r.detail && <span className="small"> · {r.detail}</span>}
              <div className="small muted">{names.get(r.actor) ?? (r.actor === me.uid ? tr('You') : tr('Someone in the society'))} · {r.at ? new Date(r.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : tr('just now')}</div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
