import { useT } from '../../i18n/I18nProvider';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { friendlyError } from '../../auth/service';
import * as data from '../../data/service';
import { CATEGORIES, type ComplaintCategory } from '../../data/types';
import { useMe } from './shared';

export function NewComplaintScreen() {
  const tr = useT();
  const me = useMe();
  const nav = useNavigate();
  const [category, setCategory] = useState<ComplaintCategory | ''>('');
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [errors, setErrors] = useState<{ category?: string; title?: string; details?: string }>({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setFormError('');
    const errs: typeof errors = {};
    if (!category) errs.category = 'Please choose a category.';
    if (!title.trim()) errs.title = 'Please give your complaint a short title.';
    else if (title.trim().length > 100) errs.title = 'Title is too long (100 characters at most).';
    if (details.length > 1000) errs.details = 'Description is too long (1000 characters at most).';
    setErrors(errs);
    if (Object.keys(errs).length || !me || !category) return;
    setBusy(true);
    try {
      const id = await data.createComplaint(me, { category, title, details });
      nav(`/complaint/${id}`, { replace: true });
    } catch (err) {
      setFormError(friendlyError(err));
      setBusy(false);
    }
  }

  return (
    <>
      <p className="muted"><Link to="/complaints">{tr('← Complaints')}</Link></p>
      <h1>{tr('New complaint')}</h1>
      <form onSubmit={submit} className="card form" noValidate>
        <label className="field"><span>{tr('Category')}</span>
          <select value={category} onChange={(e) => setCategory(e.target.value as ComplaintCategory | '')}>
            <option value="">{tr('Choose a category')}</option>
            {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
          {errors.category && <span role="alert" className="form-error">{errors.category}</span>}
        </label>
        <label className="field"><span>{tr('Title')}</span>
          <input value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder={tr('For example: Lift in Block B is stuck')} />
          {errors.title && <span role="alert" className="form-error">{errors.title}</span>}
        </label>
        <label className="field"><span>{tr('Details (optional)')}</span>
          <textarea rows={4} value={details} onChange={(e) => setDetails(e.target.value)} />
          {errors.details && <span role="alert" className="form-error">{errors.details}</span>}
        </label>
        <p className="muted small">{tr('Your name and flat are sent with the complaint. Photos can be added in a later update.')}</p>
        {formError && <p role="alert" className="form-error">{formError}</p>}
        <button type="submit" className="btn" disabled={busy}>{busy ? tr('Sending…') : tr('Send complaint')}</button>
      </form>
    </>
  );
}
