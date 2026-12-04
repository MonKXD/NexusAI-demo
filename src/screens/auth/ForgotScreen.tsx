import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { friendlyError, sendReset } from '../../auth/service';
import { AuthLayout } from './AuthLayout';

export function ForgotScreen() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (!email.trim()) return setError('Please enter your email.');
    setBusy(true);
    try {
      await sendReset(email);
      setSent(true);
    } catch (err) {
      const code = (err as { code?: string }).code;
      // Do not reveal whether an email has an account.
      if (code === 'auth/user-not-found' || code === 'auth/invalid-email') setSent(true);
      else setError(friendlyError(err));
    }
    setBusy(false);
  }

  return (
    <AuthLayout title="Reset your password">
      {sent ? (
        <p role="status">If an account exists for that email, a reset link is on its way. Check your inbox and spam folder.</p>
      ) : (
        <form onSubmit={submit} className="form" noValidate>
          <p className="muted">Enter your email and we will send you a link to choose a new password.</p>
          <label className="field">
            <span>Email</span>
            <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          {error && <p role="alert" className="form-error">{error}</p>}
          <button type="submit" className="btn" disabled={busy}>{busy ? 'Sending…' : 'Send reset link'}</button>
        </form>
      )}
      <p className="muted"><Link to="/signin">Back to sign in</Link></p>
    </AuthLayout>
  );
}
