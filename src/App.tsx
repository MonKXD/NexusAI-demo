import { Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './layout/AppShell';
import { MoreScreen } from './screens/MoreScreen';
import { PlaceholderScreen } from './screens/PlaceholderScreen';
import { useRole } from './RoleProvider';

export function App() {
  const { role } = useRole();
  return (
    <Routes>
      <Route element={<AppShell />}>
        {role.tabs.map((t) => (
          <Route
            key={`${role.id}-${t.path}`}
            path={`/${t.path}`}
            element={t.path === 'more' ? <MoreScreen /> : <PlaceholderScreen tab={t} roleLabel={role.label} />}
          />
        ))}
        <Route path="*" element={<Navigate to="/home" replace />} />
      </Route>
    </Routes>
  );
}
