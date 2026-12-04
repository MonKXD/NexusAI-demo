import { NavLink, Outlet } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { Lattice } from '../components/Lattice';
import { useRole } from '../RoleProvider';

// Phone: bottom bar. Laptop (>= 860 px): side menu. Same five tabs per role.
export function AppShell() {
  const { role } = useRole();
  return (
    <div className="shell">
      <Lattice />
      <nav className="nav" aria-label={`${role.label} navigation`}>
        <div className="nav-logo" aria-hidden="true">Nexus</div>
        {role.tabs.map((t) => (
          <NavLink key={t.path} to={`/${t.path}`} className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
            <Icon name={t.icon} />
            <span>{t.label}</span>
          </NavLink>
        ))}
      </nav>
      <main className="main">
        <Outlet />
      </main>
    </div>
  );
}
