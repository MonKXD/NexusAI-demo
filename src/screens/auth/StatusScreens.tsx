import { useAuth } from '../../auth/AuthProvider';
import type { Profile } from '../../auth/types';
import { AuthLayout } from './AuthLayout';

export function WaitingScreen({ profile }: { profile: Profile }) {
  const { signOut } = useAuth();
  return (
    <AuthLayout title="Waiting for approval">
      <p>Thanks, {profile.name}. Your society admin needs to approve your account before you can use Nexus AI.</p>
      <p className="muted">This page updates by itself when you are approved. You can close the app and come back later.</p>
      <button type="button" className="btn ghost" onClick={signOut}>Sign out</button>
    </AuthLayout>
  );
}

export function RejectedScreen() {
  const { signOut } = useAuth();
  return (
    <AuthLayout title="Account not approved">
      <p>Your society admin did not approve this account. If you think this is a mistake, please speak to your admin.</p>
      <button type="button" className="btn ghost" onClick={signOut}>Sign out</button>
    </AuthLayout>
  );
}

export function NoticeScreen({ title, message }: { title: string; message: string }) {
  const { signOut } = useAuth();
  return (
    <AuthLayout title={title}>
      <p role="status">{message}</p>
      <button type="button" className="btn ghost" onClick={signOut}>Sign out</button>
    </AuthLayout>
  );
}

export function SetupScreen() {
  return (
    <AuthLayout title="Connect Firebase">
      <p>This app is not connected to a Firebase project yet, so sign-in is switched off.</p>
      <p className="muted">
        Copy <code>.env.example</code> to <code>.env.local</code> and paste your project's public web settings, or set{' '}
        <code>VITE_USE_EMULATOR=true</code> to use the local emulator.
      </p>
    </AuthLayout>
  );
}
