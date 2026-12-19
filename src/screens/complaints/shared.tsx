import { useT } from '../../i18n/I18nProvider';
import { Link } from 'react-router-dom';
import { useAuth } from '../../auth/AuthProvider';
import type { Profile } from '../../auth/types';
import { CATEGORY_LABEL, STATUS_CHIP, STATUS_LABEL, formatWhen, type Complaint } from '../../data/types';

/** The signed-in, approved person. Screens using this only render inside the signed-in app. */
export function useMe(): Profile | null {
  const { state } = useAuth();
  return state.phase === 'in' ? state.profile : null;
}

export function StatusChip({ status }: { status: Complaint['status'] }) {
  return <span className={`chip ${STATUS_CHIP[status]}`}>{STATUS_LABEL[status]}</span>;
}

export function ComplaintRow({ c, showPerson }: { c: Complaint; showPerson?: boolean }) {
  const tr = useT();
  return (
    <li>
      <Link to={`/complaint/${c.id}`} className="complaint-row">
        <span className="row">
          <strong>{c.title}</strong>
          <span className="chips">{c.pending && <span className="chip warn">{tr('Pending')}</span>}<StatusChip status={c.status} /></span>
        </span>
        <span className="muted small">
          {CATEGORY_LABEL[c.category]} · {formatWhen(c.createdAt)}
          {showPerson ? ` · ${c.createdByName}, flat ${c.flat}` : ''}
          {c.assignedToName ? ` · Assigned to ${c.assignedToName}` : ''}
        </span>
      </Link>
    </li>
  );
}
