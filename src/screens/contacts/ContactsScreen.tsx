import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Profile } from '../../auth/types';
import { useT } from '../../i18n/I18nProvider';
import { canEditContacts, removeContact, saveContact, watchContacts } from '../../contacts/service';
import { CATEGORIES, CATEGORY_LABEL, MAX_CONTACTS, checkContact, filterContacts, type Category, type Contact } from '../../contacts/types';
import { telHref } from '../../sos/types';
import { useMe } from '../complaints/shared';

export function ContactsScreen() {
  const me = useMe();
  return me ? <Inner me={me} /> : null;
}

function Inner({ me }: { me: Profile }) {
  const t = useT();
  const [list, setList] = useState<Contact[] | null>(null);
  const [text, setText] = useState('');
  const [cat, setCat] = useState<Category | 'all'>('all');
  const [edit, setEdit] = useState<Contact | null>(null);
  useEffect(() => watchContacts(me, setList, () => setList([])), [me.uid, me.societyId]);
  const shown = useMemo(() => filterContacts(list ?? [], text, cat), [list, text, cat]);
  const editor = canEditContacts(me);
  return (
    <div className="stack">
      <h1>{t('Contacts')}</h1>
      <p className="muted small">{t('Doctors, plumbers and other useful numbers added by your society. In an emergency use the SOS screen.')} <Link to="/sos">{t('SOS · Emergency')}</Link></p>
      <section className="card" aria-labelledby="ct-h">
        <h2 id="ct-h">{t('Find a contact')}</h2>
        <label className="field"><span>{t('Search')}</span><input value={text} onChange={(e) => setText(e.target.value)} placeholder={t('Name, note or number')} /></label>
        <label className="field"><span>{t('Category')}</span>
          <select value={cat} onChange={(e) => setCat(e.target.value as Category | 'all')}>
            <option value="all">{t('All')}</option>
            {CATEGORIES.map((c) => <option key={c} value={c}>{t(CATEGORY_LABEL[c])}</option>)}
          </select></label>
        {list === null && <p className="muted">{t('Loading…')}</p>}
        {list?.length === 0 && <p className="muted">{t('No contacts yet.')}{editor ? ` ${t('Add the first one below.')}` : ''}</p>}
        {list && list.length > 0 && shown.length === 0 && <p className="muted">{t('Nothing matches your search.')}</p>}
        <ul className="plain-list contact-list">
          {shown.map((c) => (
            <li key={c.id} className="contact-row">
              <div>
                <strong>{c.name}</strong> <span className="chip">{t(CATEGORY_LABEL[c.category])}</span>
                {c.note && <p className="muted small">{c.note}</p>}
              </div>
              <div className="chips">
                <a className="btn ghost" href={telHref(c.phone)} aria-label={`${t('Call')} ${c.name} ${c.phone}`}>{c.phone}</a>
                {editor && <button type="button" className="btn ghost" aria-label={`${t('Edit')} ${c.name}`} onClick={() => setEdit(c)}>{t('Edit')}</button>}
                {editor && <button type="button" className="btn ghost" aria-label={`${t('Remove')} ${c.name}`} onClick={() => { if (window.confirm(`${t('Remove')} ${c.name}?`)) void removeContact(me, c); }}>{t('Remove')}</button>}
              </div>
            </li>
          ))}
        </ul>
      </section>
      {editor && <Form key={edit?.id ?? 'new'} me={me} edit={edit} count={list?.length ?? 0} done={() => setEdit(null)} />}
      <p className="muted small">{t('Numbers are typed in by your society and not checked by Nexus. Call to confirm before you rely on them.')}</p>
    </div>
  );
}

function Form({ me, edit, count, done }: { me: Profile; edit: Contact | null; count: number; done: () => void }) {
  const t = useT();
  const [name, setName] = useState(edit?.name ?? '');
  const [category, setCategory] = useState<Category>(edit?.category ?? 'doctor');
  const [phone, setPhone] = useState(edit?.phone ?? '');
  const [note, setNote] = useState(edit?.note ?? '');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    const bad = checkContact(name, phone, note);
    if (bad) { setErr(t(bad)); return; }
    if (!edit && count >= MAX_CONTACTS) { setErr(t('The directory is full (100 contacts). Remove one first.')); return; }
    setBusy(true); setErr('');
    const entry = { name, category, phone, note };
    setName(''); setPhone(''); setNote(''); // clear at once so a quick second entry is not wiped when the save finishes
    try {
      await saveContact(me, edit?.id ?? null, entry);
      done();
    } catch { setName(entry.name); setPhone(entry.phone); setNote(entry.note); setErr(t('Could not save. Try again.')); } finally { setBusy(false); }
  };
  return (
    <section className="card" aria-labelledby="cf-h">
      <h2 id="cf-h">{edit ? t('Change contact') : t('Add a contact')}</h2>
      <label className="field"><span>{t('Name')}</span><input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} /></label>
      <label className="field"><span>{t('Category')}</span>
        <select value={category} onChange={(e) => setCategory(e.target.value as Category)}>{CATEGORIES.map((c) => <option key={c} value={c}>{t(CATEGORY_LABEL[c])}</option>)}</select></label>
      <label className="field"><span>{t('Phone')}</span><input value={phone} maxLength={20} inputMode="tel" onChange={(e) => setPhone(e.target.value)} /></label>
      <label className="field"><span>{t('Note (optional)')}</span><input value={note} maxLength={120} onChange={(e) => setNote(e.target.value)} placeholder={t('Hours, area, language…')} /></label>
      <div className="chips">
        <button type="button" className="btn" disabled={busy} onClick={save}>{edit ? t('Save changes') : t('Add contact')}</button>
        {edit && <button type="button" className="btn ghost" onClick={done}>{t('Cancel')}</button>}
      </div>
      {err && <p role="alert" className="error">{err}</p>}
    </section>
  );
}
