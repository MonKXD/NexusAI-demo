import { ProblemReport } from '../errorlog/ProblemReport';
import { PushSettings } from '../push/PushSettings';
import { TOUR_EVENT } from '../tour/tour';
import { useT } from '../i18n/I18nProvider';
import { useState } from 'react';
import { TEXT_SIZES } from '../theme/textSize';
import { useTextSize } from '../theme/useTextSize';
import { ROLES, ROLE_IDS } from '../roles';
import { useRole } from '../RoleProvider';
import { useAuthOptional } from '../auth/AuthProvider';
import { useSensors } from '../sensors/SensorProvider';
import { ROLE_LABEL } from '../auth/types';
import { useTheme, type ThemeChoice } from '../theme/ThemeProvider';

const THEMES: { id: ThemeChoice; label: string }[] = [
  { id: 'system', label: 'Match my device' },
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
];

export function MoreScreen() {
  const t = useT();
  const { choice, setChoice } = useTheme();
  const { role, setRoleId } = useRole();
  const auth = useAuthOptional();
  const sensors = useSensors();
  const [size, setSize] = useTextSize();
  const [addr, setAddr] = useState(sensors?.address ?? '');
  const me = auth?.state.phase === 'in' ? auth.state.profile : null;
  return (
    <>
      <h1>{t('More')}</h1>
      <section className="card" aria-labelledby="theme-h">
        <h2 id="theme-h">{t('Appearance')}</h2>
        <div className="seg" role="radiogroup" aria-label={t('Theme')}>
          {THEMES.map((th) => (
            <button
              key={th.id}
              type="button"
              role="radio"
              aria-checked={choice === th.id}
              className={choice === th.id ? 'on' : ''}
              onClick={() => setChoice(th.id)}
            >
              {t(th.label)}
            </button>
          ))}
        </div>
        <div className="seg" role="radiogroup" aria-label={t('Text size')}>
          {TEXT_SIZES.map((s) => (
            <button key={s.id} type="button" role="radio" aria-checked={size === s.id} className={size === s.id ? 'on' : ''}
              onClick={() => setSize(s.id)}>
              {t(s.label)}
            </button>
          ))}
        </div>
      </section>
      {sensors && (
        <section className="card" aria-labelledby="sens-h">
          <h2 id="sens-h">{t('Sensor connection')}</h2>
          <p className="muted small">{t('Readings arrive through the cloud automatically. To also read the ESP32 directly over Wi-Fi (works without internet, on the Android and Windows apps), enter its address, for example http://192.168.4.1/readings. Leave empty for cloud only.')}</p>
          <label className="field"><span>{t('Local Wi-Fi address (optional)')}</span>
            <input value={addr} onChange={(e) => setAddr(e.target.value)} inputMode="url" placeholder="http://192.168.4.1/readings" /></label>
          <button type="button" className="btn" onClick={() => sensors.setAddress(addr)}>{t('Save address')}</button>
        </section>
      )}
      <PushSettings />
      <ProblemReport />
      {me && auth && (
        <section className="card" aria-labelledby="acct-h">
          <h2 id="acct-h">{t('Account')}</h2>
          <p>{me.name} · {ROLE_LABEL[me.role]}</p>
          <p className="muted">{me.email}</p>
          <button type="button" className="btn ghost" onClick={() => window.dispatchEvent(new Event(TOUR_EVENT))}>{t('Show the welcome tour again')}</button>
          <button type="button" className="btn ghost" onClick={auth.signOut}>{t('Sign out')}</button>
        </section>
      )}
      {!me && (
      <section className="card" aria-labelledby="role-h">
        <div className="row">
          <h2 id="role-h">View as role</h2>
          <span className="chip warn">DEMO</span>
        </div>
        <p className="muted">
          {t('Demo only, so you can see each dashboard layout. In the real app a person has one role, set when the society admin approves their account (Phase 2).')}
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
      )}
    </>
  );
}
