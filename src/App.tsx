import { Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './layout/AppShell';
import { MoreScreen } from './screens/MoreScreen';
import { PlaceholderScreen } from './screens/PlaceholderScreen';
import { useRole } from './RoleProvider';
import { useAuthOptional } from './auth/AuthProvider';
import { SocietiesScreen } from './screens/SocietiesScreen';
import { ApprovalsRoute } from './screens/ApprovalsScreen';

export function App() {
  const { role } = useRole();
  const auth = useAuthOptional();
  return (
    <Routes>
      <Route element={<AppShell />}>
        {role.tabs.map((t) => (
          <Route
            key={`${role.id}-${t.path}`}
            path={`/${t.path}`}
            element={
              t.path === 'more' ? (
                <MoreScreen />
              ) : t.path === 'requests' && (role.id === 'admin' || role.id === 'super') && auth ? (
                <ApprovalsRoute />
              ) : t.path === 'societies' && role.id === 'super' && auth ? (
                <SocietiesScreen />
              ) : (
                <PlaceholderScreen tab={t} roleLabel={role.label} />
              )
            }
          />
        ))}
        <Route path="*" element={<Navigate to="/home" replace />} />
      </Route>
    </Routes>
  );
}
