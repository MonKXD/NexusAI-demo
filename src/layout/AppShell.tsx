import { NavLink, Outlet } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { Lattice } from '../components/Lattice';
import { FireAlarm } from '../components/FireAlarm';
import { OfflineBanner } from '../components/OfflineBanner';
import { useRole } from '../RoleProvider';
import { AlertWatcher } from '../utilities/AlertWatcher';
import { useNotices } from '../data/NoticesProvider';
import { VoiceButton } from '../voice/VoiceButton';
import { Tour } from '../tour/Tour';

// Phone: bottom bar. Laptop (>= 860 px): side menu. Same five tabs per role.
export function AppShell() {
  const { role } = useRole();
  const unread = useNotices()?.unread ?? 0;
  return (
    <div className="shell">
      <Lattice />
      <FireAlarm />
      <AlertWatcher />
      <nav className="nav" aria-label={`${role.label} navigation`}>
        <div className="nav-logo" aria-hidden="true">Nexus</div>
        {role.tabs.map((t) => (
          <NavLink key={t.path} to={`/${t.path}`} className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
            <Icon name={t.icon} />
            <span>{t.label}</span>
            {t.path === 'alerts' && unread > 0 && <span className="badge" role="status" aria-label={`${unread} unread`}>{unread > 9 ? '9+' : unread}</span>}
          </NavLink>
        ))}
      </nav>
      <main className="main">
        <OfflineBanner />
        <VoiceButton />
        <Tour />
        <Outlet />
      </main>
    </div>
  );
}
