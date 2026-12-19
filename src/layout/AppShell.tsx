import { ErrorBoundary } from '../errorlog/ErrorBoundary';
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
import { useT } from '../i18n/I18nProvider';
import { LanguageGlobe } from '../i18n/LanguageGlobe';
import { AppearanceButton } from '../theme/AppearanceButton';

// Phone: bottom bar. Laptop (>= 860 px): side menu. Same five tabs per role.
export function AppShell() {
  const { role } = useRole();
  const t = useT();
  const unread = useNotices()?.unread ?? 0;
  return (
    <div className="shell">
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }}>{t('Skip to content')}</a>
      <Lattice />
      <FireAlarm />
      <LanguageGlobe />
      <AppearanceButton />
      <AlertWatcher />
      <nav className="nav" aria-label={`${t(role.label)} ${t('navigation')}`}>
        <div className="nav-logo" aria-hidden="true">Nexus</div>
        {role.tabs.map((tab) => (
          <NavLink key={tab.path} to={`/${tab.path}`} className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
            <Icon name={tab.icon} />
            <span>{t(tab.label)}</span>
            {tab.path === 'alerts' && unread > 0 && <span className="badge" role="status" aria-label={`${unread} unread`}>{unread > 9 ? '9+' : unread}</span>}
          </NavLink>
        ))}
      </nav>
      <main className="main" id="main" tabIndex={-1}>
        <OfflineBanner />
        <VoiceButton />
        <Tour />
        <ErrorBoundary><Outlet /></ErrorBoundary>
      </main>
    </div>
  );
}
