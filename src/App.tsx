import { useT } from './i18n/I18nProvider';
import { AuditScreen } from './screens/audit/AuditScreen';
import { Suspense, lazy } from 'react';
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
import { VisitorsScreen } from './screens/visitors/VisitorsScreen';
import { AmenitiesScreen } from './screens/amenities/AmenitiesScreen';
import { ParkingScreen } from './screens/parking/ParkingScreen';
import { WaterScreen } from './screens/utilities/WaterScreen';
import { ElectricityScreen } from './screens/utilities/ElectricityScreen';
import { DevicesScreen } from './screens/utilities/DevicesScreen';
import { GateScreen } from './screens/gates/GateScreen';
import { CamerasScreen } from './screens/cameras/CamerasScreen';
import { CameraPhoneScreen } from './screens/cameras/CameraPhoneScreen';
import { HardwareScreen } from './screens/utilities/HardwareScreen';
import { AnalyticsScreen } from './screens/reports/AnalyticsScreen';
import { RemindersScreen } from './screens/payments/RemindersScreen';
import { PaymentsScreen } from './screens/payments/PaymentsScreen';
import { HelpersScreen } from './screens/helpers/HelpersScreen';
import { ParcelsScreen } from './screens/parcels/ParcelsScreen';
import { LostFoundScreen } from './screens/lostfound/LostFoundScreen';
import { ShowcaseScreen } from './screens/showcase/ShowcaseScreen';
const PlansScreen = lazy(() => import('./screens/plans/PlansScreen'));
import { VehiclesScreen } from './screens/vehicles/VehiclesScreen';
import { ContactsScreen } from './screens/contacts/ContactsScreen';
import { ExportScreen } from './screens/export/ExportScreen';
import { BoardScreen } from './screens/board/BoardScreen';
import { EventsScreen } from './screens/events/EventsScreen';
import { MoveScreen } from './screens/move/MoveScreen';
import { SosScreen } from './screens/sos/SosScreen';
import { SocietyScreen } from './screens/society/SocietyScreen';
import { ManageScreen } from './screens/society/ManageScreen';

const TwinScreen = lazy(() => import('./screens/twin/TwinScreen'));

export function App() {
  const tr = useT();
  const { role } = useRole();
  const auth = useAuthOptional();
  const live = auth?.state.phase === 'in' && auth.state.profile.status === 'active';
  const browse = live && auth?.state.phase === 'in' && !['visitor', 'superAdmin'].includes(auth.state.profile.role); // rules also refuse them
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
              ) : live && t.path === 'home' ? (
                <HomeScreen />
              ) : live && t.path === 'complaints' && role.id === 'resident' ? (
                <ComplaintsScreen />
              ) : live && t.path === 'tasks' && role.id === 'facility' ? (
                <TasksScreen />
              ) : live && ((t.path === 'sensors' && role.id === 'resident') || (t.path === 'monitor' && (role.id === 'admin' || role.id === 'super'))) ? (
                <SensorsScreen title={t.label === 'Monitor' ? tr('Monitor') : tr('Sensors')} />
              ) : live && t.path === 'gate' && role.id === 'guard' ? (
                <GateScreen />
              ) : live && t.path === 'visitors' && role.id === 'guard' ? (
                <VisitorsScreen />
              ) : live && role.id === 'accountant' && (t.path === 'dues' || t.path === 'invoices') ? (
                <PaymentsScreen view={t.path} />
              ) : live && t.path === 'reminders' && role.id === 'accountant' ? (
                <RemindersScreen />
              ) : live && t.path === 'plant' && role.id === 'facility' ? (
                <DevicesScreen />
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
        {browse && role.id !== 'guard' && <Route path="/visitors" element={<VisitorsScreen />} />}
        {browse && (role.id === 'resident' || role.id === 'guard' || role.id === 'admin') && <Route path="/helpers" element={<HelpersScreen />} />}
        {browse && (role.id === 'resident' || role.id === 'guard' || role.id === 'admin' || role.id === 'facility') && <Route path="/parcels" element={<ParcelsScreen />} />}
        {browse && <Route path="/showcase" element={<ShowcaseScreen />} />}
        {browse && role.id === 'admin' && <Route path="/floor-plans" element={<Suspense fallback={<p className="muted">{tr('Loading…')}</p>}><PlansScreen /></Suspense>} />}
        {browse && (role.id === 'resident' || role.id === 'guard' || role.id === 'admin' || role.id === 'facility') && <Route path="/lost-found" element={<LostFoundScreen />} />}
        {browse && (role.id === 'resident' || role.id === 'guard' || role.id === 'admin') && <Route path="/vehicles" element={<VehiclesScreen />} />}
        {live && role.id !== 'super' && <Route path="/contacts" element={<ContactsScreen />} />}
        {browse && (role.id === 'admin' || role.id === 'accountant') && <Route path="/export" element={<ExportScreen />} />}
        {live && role.id !== 'super' && <Route path="/notices" element={<BoardScreen />} />}
        {live && role.id !== 'super' && <Route path="/events" element={<EventsScreen />} />}
        {browse && (role.id === 'admin' || role.id === 'resident') && <Route path="/moves" element={<MoveScreen />} />}
        {browse && <Route path="/sos" element={<SosScreen />} />}
        {browse && <Route path="/amenities" element={<AmenitiesScreen />} />}
        {browse && <Route path="/parking" element={<ParkingScreen />} />}
        {browse && (role.id === 'resident' || role.id === 'admin') && <Route path="/payments" element={<PaymentsScreen />} />}
        {browse && (role.id === 'admin' || role.id === 'accountant') && <Route path="/analytics" element={<AnalyticsScreen />} />}
        {browse && role.id === 'admin' && <Route path="/audit" element={<AuditScreen />} />}
        {browse && role.id === 'admin' && <Route path="/reminders" element={<RemindersScreen />} />}
        {browse && <Route path="/water" element={<WaterScreen />} />}
        {browse && <Route path="/electricity" element={<ElectricityScreen />} />}
        {browse && (role.id === 'admin' || role.id === 'facility') && <Route path="/devices" element={<DevicesScreen />} />}
        {browse && (role.id === 'admin' || role.id === 'facility') && <Route path="/hardware" element={<HardwareScreen />} />}
        {browse && (role.id === 'admin' || role.id === 'facility' || role.id === 'guard') && <Route path="/cameras" element={<CamerasScreen />} />}
        {browse && (role.id === 'admin' || role.id === 'facility') && <Route path="/gate" element={<GateScreen />} />}
        {browse && role.id !== 'super' && <Route path="/camera-phone" element={<CameraPhoneScreen />} />}
        {browse && <Route path="/twin" element={<Suspense fallback={<p className="muted">{tr('Loading the 3D view…')}</p>}><TwinScreen /></Suspense>} />}
        {browse && <Route path="/society" element={<SocietyScreen />} />}
        {browse && role.id === 'admin' && <Route path="/society/manage" element={<ManageScreen />} />}
        {live && <Route path="/complaint/:id" element={<ComplaintDetailScreen />} />}
        <Route path="*" element={<Navigate to="/home" replace />} />
      </Route>
    </Routes>
  );
}
