import { useT } from '../i18n/I18nProvider';
import { Navigate, Route, Routes } from 'react-router-dom';
import { App } from '../App';
import { RoleProvider } from '../RoleProvider';
import { firebaseConfigured } from '../firebase/config';
import { ForgotScreen } from '../screens/auth/ForgotScreen';
import { SignInScreen } from '../screens/auth/SignInScreen';
import { SignUpScreen } from '../screens/auth/SignUpScreen';
import { NoticeScreen, RejectedScreen, SetupScreen, WaitingScreen } from '../screens/auth/StatusScreens';
import { NoticesProvider } from '../data/NoticesProvider';
import { SensorProvider } from '../sensors/SensorProvider';
import { AuthProvider, useAuth } from './AuthProvider';
import { dashboardFor } from './types';

function Gate() {
  const tr = useT();
  const { state } = useAuth();
  switch (state.phase) {
    case 'loading':
      return <div className="boot" role="status">{tr('Loading…')}</div>;
    case 'error':
      return <NoticeScreen title={tr('Cannot load your account')} message={state.message} />;
    case 'noProfile':
      return <NoticeScreen title={tr('Account incomplete')} message="Your login has no profile. Please sign out and create your account again, or ask your admin." />;
    case 'out':
      return (
        <Routes>
          <Route path="/signin" element={<SignInScreen />} />
          <Route path="/signup" element={<SignUpScreen />} />
          <Route path="/forgot" element={<ForgotScreen />} />
          <Route path="*" element={<Navigate to="/signin" replace />} />
        </Routes>
      );
    case 'in': {
      const { profile } = state;
      if (profile.status === 'pending') return <WaitingScreen profile={profile} />;
      if (profile.status === 'rejected') return <RejectedScreen />;
      if (profile.role === 'device')
        return <NoticeScreen title={tr('Sensor device account')} message="This login belongs to a sensor board. It sends readings by itself and cannot be used to open the app." />;
      // key: a changed role (for example after approval) rebuilds the dashboard
      return (
        <RoleProvider key={profile.role} initial={dashboardFor(profile.role)}>
          <NoticesProvider>
            <SensorProvider>
              <App />
            </SensorProvider>
          </NoticesProvider>
        </RoleProvider>
      );
    }
  }
}

export function AuthGate() {
  if (!firebaseConfigured) return <SetupScreen />;
  return (
    <AuthProvider>
      <Gate />
    </AuthProvider>
  );
}
