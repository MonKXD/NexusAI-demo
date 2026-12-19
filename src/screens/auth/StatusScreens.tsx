import { useT } from '../../i18n/I18nProvider';
import { useAuth } from '../../auth/AuthProvider';
import type { Profile } from '../../auth/types';
import { AuthLayout } from './AuthLayout';

export function WaitingScreen({ profile }: { profile: Profile }) {
  const tr = useT();
  const { signOut } = useAuth();
  return (
    <AuthLayout title={tr('Waiting for approval')}>
      <p>{tr('Thanks,')} {profile.name}{tr('. Your society admin needs to approve your account before you can use Nexus AI.')}</p>
      <p className="muted">{tr('This page updates by itself when you are approved. You can close the app and come back later.')}</p>
      <button type="button" className="btn ghost" onClick={signOut}>{tr('Sign out')}</button>
    </AuthLayout>
  );
}

export function RejectedScreen() {
  const tr = useT();
  const { signOut } = useAuth();
  return (
    <AuthLayout title={tr('Account not approved')}>
      <p>{tr('Your society admin did not approve this account. If you think this is a mistake, please speak to your admin.')}</p>
      <button type="button" className="btn ghost" onClick={signOut}>{tr('Sign out')}</button>
    </AuthLayout>
  );
}

export function NoticeScreen({ title, message }: { title: string; message: string }) {
  const tr = useT();
  const { signOut } = useAuth();
  return (
    <AuthLayout title={title}>
      <p role="status">{message}</p>
      <button type="button" className="btn ghost" onClick={signOut}>{tr('Sign out')}</button>
    </AuthLayout>
  );
}

export function SetupScreen() {
  const tr = useT();
  return (
    <AuthLayout title={tr('Connect Firebase')}>
      <p>{tr('This app is not connected to a Firebase project yet, so sign-in is switched off.')}</p>
      <p className="muted">
        {tr('Copy')} <code>{tr('.env.example')}</code> {tr('to')} <code>{tr('.env.local')}</code> {tr('and paste your project\'s public web settings, or set')}{' '}
        <code>{tr('VITE_USE_EMULATOR=true')}</code> {tr('to use the local emulator.')}
      </p>
    </AuthLayout>
  );
}
