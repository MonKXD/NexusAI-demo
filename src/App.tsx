import { Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './layout/AppShell';
import { MoreScreen } from './screens/MoreScreen';
import { PlaceholderScreen } from './screens/PlaceholderScreen';
import { useRole } from './RoleProvider';
import { useAuthOptional } from './auth/AuthProvider';
import { SocietiesScreen } from './screens/SocietiesScreen';
import { HomeScreen } from './screens/HomeScreen';
import { SensorsScreen } from './screens/SensorsScreen';
import { AlertsScreen } from './screens/AlertsScreen';
import { ComplaintsScreen } from './screens/complaints/ComplaintsScreen';
import { NewComplaintScreen } from './screens/complaints/NewComplaintScreen';
import { ComplaintDetailScreen } from './screens/complaints/ComplaintDetailScreen';
import { TasksScreen } from './screens/complaints/StaffComplaintsScreen';
import { ApprovalsRoute } from './screens/ApprovalsScreen';

export function App() {
  const { role } = useRole();
  const auth = useAuthOptional();
  const live = auth?.state.phase === 'in' && auth.state.profile.status === 'active';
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
              ) : live && t.path === 'home' && (role.id === 'resident' || role.id === 'admin') ? (
                <HomeScreen />
              ) : live && t.path === 'complaints' && role.id === 'resident' ? (
                <ComplaintsScreen />
              ) : live && t.path === 'tasks' && role.id === 'facility' ? (
                <TasksScreen />
              ) : live && ((t.path === 'sensors' && role.id === 'resident') || (t.path === 'monitor' && (role.id === 'admin' || role.id === 'super'))) ? (
                <SensorsScreen title={t.label === 'Monitor' ? 'Monitor' : 'Sensors'} />
              ) : live && t.path === 'alerts' ? (
                <AlertsScreen />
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
        {live && role.id === 'resident' && <Route path="/complaints/new" element={<NewComplaintScreen />} />}
        {live && <Route path="/complaint/:id" element={<ComplaintDetailScreen />} />}
        <Route path="*" element={<Navigate to="/home" replace />} />
      </Route>
    </Routes>
  );
}
