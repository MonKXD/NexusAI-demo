import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { friendlyError, signIn } from '../../auth/service';
import { AuthLayout } from './AuthLayout';
import { useT } from '../../i18n/I18nProvider';

export function SignInScreen() {
  const t = useT();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) return setError(t('Please enter your email and password.'));
    setBusy(true);
    try {
      await signIn(email, password);
    } catch (err) {
      setError(friendlyError(err));
      setBusy(false);
    }
  }

  return (
    <AuthLayout title="Sign in">
      <form onSubmit={submit} className="form" noValidate>
        <label className="field">
          <span>{t('Email')}</span>
          <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="field">
          <span>{t('Password')}</span>
          <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {error && <p role="alert" className="form-error">{error}</p>}
        <button type="submit" className="btn" disabled={busy}>{busy ? t('Signing in…') : t('Sign in')}</button>
      </form>
      <p className="muted"><Link to="/forgot">{t('Forgot password?')}</Link></p>
      <p className="muted">{t('New here?')} <Link to="/signup">{t('Create an account')}</Link></p>
    </AuthLayout>
  );
}
