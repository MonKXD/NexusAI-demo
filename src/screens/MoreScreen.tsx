import { ROLES, ROLE_IDS } from '../roles';
import { useRole } from '../RoleProvider';
import { useTheme, type ThemeChoice } from '../theme/ThemeProvider';

const THEMES: { id: ThemeChoice; label: string }[] = [
  { id: 'system', label: 'Match my device' },
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
];

export function MoreScreen() {
  const { choice, setChoice } = useTheme();
  const { role, setRoleId } = useRole();
  return (
    <>
      <h1>More</h1>
      <section className="card" aria-labelledby="theme-h">
        <h2 id="theme-h">Appearance</h2>
        <div className="seg" role="radiogroup" aria-label="Theme">
          {THEMES.map((t) => (
            <button
              key={t.id}
              type="button"
              role="radio"
              aria-checked={choice === t.id}
              className={choice === t.id ? 'on' : ''}
              onClick={() => setChoice(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>
      </section>
      <section className="card" aria-labelledby="role-h">
        <div className="row">
          <h2 id="role-h">View as role</h2>
          <span className="chip warn">DEMO</span>
        </div>
        <p className="muted">
          Demo only, so you can see each dashboard layout. In the real app a person has one role, set when the
          society admin approves their account (Phase 2).
        </p>
        <label className="field">
          <span>Role</span>
          <select value={role.id} onChange={(e) => setRoleId(e.target.value as typeof role.id)}>
            {ROLE_IDS.map((id) => (
              <option key={id} value={id}>
                {ROLES[id].label}
              </option>
            ))}
          </select>
        </label>
      </section>
    </>
  );
}
