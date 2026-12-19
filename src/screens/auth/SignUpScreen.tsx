import { useT } from '../../i18n/I18nProvider';
import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { friendlyError, listSocieties, signUp } from '../../auth/service';
import { STAFF_ROLES, type AccountRole, type Society } from '../../auth/types';
import { AuthLayout } from './AuthLayout';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateSignUp(v: { name: string; email: string; phone: string; password: string; societyId: string; flat: string; requestedRole: string }) {
  const e: Partial<Record<keyof typeof v, string>> = {};
  if (!v.name.trim()) e.name = 'Please enter your name.';
  else if (v.name.trim().length > 80) e.name = 'Name is too long.';
  if (!EMAIL.test(v.email.trim())) e.email = 'Please enter a valid email.';
  const digits = v.phone.replace(/[\s()+-]/g, '');
  if (!/^\d{7,15}$/.test(digits) || v.phone.trim().length > 20) e.phone = 'Please enter a valid phone number.';
  if (v.password.length < 8) e.password = 'Use at least 8 characters.';
  if (!v.societyId) e.societyId = 'Please choose your society.';
  if (!v.flat.trim()) e.flat = 'Please enter your flat, for example B-402.';
  else if (v.flat.trim().length > 20) e.flat = 'Flat is too long.';
  if (!STAFF_ROLES.some((r) => r.id === v.requestedRole)) e.requestedRole = 'Please choose a role.';
  return e;
}

export function SignUpScreen() {
  const tr = useT();
  const [societies, setSocieties] = useState<Society[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [v, setV] = useState({ name: '', email: '', phone: '', password: '', societyId: '', flat: '', requestedRole: 'resident' });
  const [errors, setErrors] = useState<ReturnType<typeof validateSignUp>>({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    listSocieties().then(setSocieties).catch((e) => { setLoadError(friendlyError(e)); setSocieties([]); });
  }, []);

  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((p) => ({ ...p, [k]: e.target.value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setFormError('');
    const errs = validateSignUp(v);
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      await signUp({ ...v, requestedRole: v.requestedRole as AccountRole }); // on success the app moves to "Waiting for approval" by itself
    } catch (err) {
      setFormError(friendlyError(err));
      setBusy(false);
    }
  }

  const err = (k: keyof typeof v) => errors[k] && <span role="alert" className="form-error">{errors[k]}</span>;

  return (
    <AuthLayout title={tr('Create your account')}>
      <form onSubmit={submit} className="form" noValidate>
        <label className="field"><span>{tr('Full name')}</span>
          <input autoComplete="name" value={v.name} onChange={set('name')} />{err('name')}</label>
        <label className="field"><span>{tr('Email')}</span>
          <input type="email" autoComplete="email" value={v.email} onChange={set('email')} />{err('email')}</label>
        <label className="field"><span>{tr('Phone')}</span>
          <input type="tel" autoComplete="tel" value={v.phone} onChange={set('phone')} />{err('phone')}</label>
        <label className="field"><span>{tr('Password')}</span>
          <input type="password" autoComplete="new-password" value={v.password} onChange={set('password')} />{err('password')}</label>
        <label className="field"><span>{tr('Society')}</span>
          <select value={v.societyId} onChange={set('societyId')} disabled={societies === null}>
            <option value="">{societies === null ? tr('Loading…') : tr('Choose your society')}</option>
            {societies?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>{err('societyId')}</label>
        {societies?.length === 0 && (
          <p className="muted">{loadError || tr('No societies are set up yet. Ask your society admin to add yours.')}</p>
        )}
        <label className="field"><span>{tr('Flat')}</span>
          <input placeholder={tr('For example B-402')} value={v.flat} onChange={set('flat')} />{err('flat')}</label>
        <label className="field"><span>{tr('I am joining as')}</span>
          <select value={v.requestedRole} onChange={set('requestedRole')}>
            {STAFF_ROLES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
          </select>{err('requestedRole')}</label>
        <p className="muted small">{tr('Your society admin checks your account and confirms your role before you can use the app. Until then you have no access.')}</p>
        {formError && <p role="alert" className="form-error">{formError}</p>}
        <button type="submit" className="btn" disabled={busy}>{busy ? tr('Creating…') : tr('Create account')}</button>
      </form>
      <p className="muted">{tr('Already have an account?')} <Link to="/signin">{tr('Sign in')}</Link></p>
    </AuthLayout>
  );
}
