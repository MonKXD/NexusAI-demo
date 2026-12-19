import { useT } from '../../i18n/I18nProvider';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ROLE_LABEL, type AccountRole } from '../../auth/types';
import { addMember, canSeeContacts, removeMember, watchBlocks, watchContacts, watchDirectory, watchFlats, watchMembers } from '../../society/service';
import { RELATIONS, checkMember, filterDirectory, groupFlats, membersByOwner, type Block, type Contact, type DirEntry, type Flat, type Member, type Relation } from '../../society/types';
import { useMe } from '../complaints/shared';

const roleLabel = (r: string) => ROLE_LABEL[r as AccountRole] ?? r;

/** Floor plans, flats and the residents explorer. Neighbours see names and flats; admin, facility and guard also see phone numbers. */
export function SocietyScreen() {
  const tr = useT();
  const me = useMe();
  const [blocks, setBlocks] = useState<Block[] | null>(null);
  const [flats, setFlats] = useState<Flat[] | null>(null);
  const [people, setPeople] = useState<DirEntry[] | null>(null);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [q, setQ] = useState('');
  const [members, setMembers] = useState<Member[]>([]);
  const [mName, setMName] = useState('');
  const [mRel, setMRel] = useState<Relation>('Spouse');
  const [mErr, setMErr] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    if (!me) return;
    const fail = () => setError(tr('Could not load. Check your connection.'));
    const stops = [watchBlocks(me, setBlocks, fail), watchFlats(me, setFlats, fail), watchDirectory(me, setPeople, fail)];
    stops.push(watchMembers(me, setMembers, () => setMembers([])));
    if (canSeeContacts(me)) stops.push(watchContacts(me, setContacts, () => setContacts([])));
    return () => stops.forEach((f) => f());
  }, [me?.uid]);
  const phone = useMemo(() => new Map(contacts.map((c) => [c.uid, c])), [contacts]);
  const byOwner = useMemo(() => membersByOwner(members), [members]);
  if (!me) return null;
  const addOne = async (e: FormEvent) => { e.preventDefault(); const p = checkMember(mName); if (p) return setMErr(p); setMErr(''); try { await addMember(me, mName, mRel); setMName(''); } catch { setMErr('Could not save. Try again.'); } };
  const mine = byOwner.get(me.uid) ?? [];
  const shown = people ? filterDirectory(people, q, roleLabel) : [];
  const groups = blocks && flats ? groupFlats(blocks, flats) : [];
  return (
    <>
      <h1>{tr('Society')}</h1>
      {error && <p role="alert" className="form-error">{error}</p>}
      <section className="card" aria-labelledby="plans-h">
        <h2 id="plans-h">{tr('Floor plans')}</h2>
        {blocks === null && <p className="muted">{tr('Loading…')}</p>}
        {blocks && blocks.length === 0 && <p className="muted">{tr('No blocks added yet.')}{me.role === 'societyAdmin' ? tr(' Add them under "Manage blocks and flats".') : tr(' Your society admin can add them.')}</p>}
        <ul className="plain-list">
          {blocks?.map((b) => (
            <li key={b.id} className="row">
              <strong>{b.name}</strong>
              {b.floorPlanUrl
                ? <a href={b.floorPlanUrl} target="_blank" rel="noopener noreferrer" aria-label={tr('Open floor plan for {name}', { name: b.name })}>{tr('Open floor plan')}</a>
                : <span className="muted small">{tr('No floor plan link')}</span>}
            </li>
          ))}
        </ul>
        {me.role === 'societyAdmin' && <Link to="/society/manage" className="btn ghost">{tr('Manage blocks and flats')}</Link>}
      </section>

      <section className="card" aria-labelledby="flats-h">
        <h2 id="flats-h">{tr('Blocks and flats')}</h2>
        {flats === null && <p className="muted">{tr('Loading…')}</p>}
        {flats && flats.length === 0 && <p className="muted">{tr('No flats listed yet.')}</p>}
        {groups.filter((g) => g.floors.length).map((g) => (
          <div key={g.name}>
            <h3>{g.name}</h3>
            {g.floors.map((f) => (
              <p key={f.floor} className="small"><span className="muted">{tr('Floor')} {f.floor}: </span>{f.flats.map((x) => x.number).join(', ')}</p>
            ))}
          </div>
        ))}
      </section>

      {me.role === 'resident' && (
        <section className="card" aria-labelledby="hh-h">
          <h2 id="hh-h">{tr('My household')}</h2>
          <p className="muted small">{tr('People who live with you in flat')} {me.flat}{tr('. Neighbours see names and relations only.')}</p>
          <ul className="plain-list">
            {mine.map((m) => <li key={m.id} className="row"><span><strong>{m.name}</strong> <span className="muted small">({m.relation})</span></span><button type="button" className="btn ghost" onClick={() => void removeMember(me, m)}>{tr('Remove')} {m.name}</button></li>)}
            {mine.length === 0 && <li className="muted">{tr('No one added yet.')}</li>}
          </ul>
          <form onSubmit={addOne} className="stack" aria-label={tr('Add household member')}>
            {mErr && <p role="alert" className="form-error">{mErr}</p>}
            <label className="field"><span>{tr('Member name')}</span><input value={mName} onChange={(e) => setMName(e.target.value)} maxLength={60} /></label>
            <label className="field"><span>{tr('Relation')}</span><select value={mRel} onChange={(e) => setMRel(e.target.value as Relation)}>{RELATIONS.map((r) => <option key={r}>{r}</option>)}</select></label>
            <button type="submit" className="btn">{tr('Add member')}</button>
          </form>
        </section>
      )}

      <section className="card" aria-labelledby="people-h">
        <h2 id="people-h">{tr('Residents and staff')}</h2>
        <label className="field"><span>{tr('Search by name, flat or role')}</span>
          <input value={q} onChange={(e) => setQ(e.target.value)} type="search" /></label>
        {!canSeeContacts(me) && <p className="muted small">{tr('Phone numbers and emails are private. Only the admin, facility manager and guard see them.')}</p>}
        {people === null && <p className="muted">{tr('Loading…')}</p>}
        {people && shown.length === 0 && <p className="muted">{q ? tr('No one matches.') : tr('No one is listed yet.')}</p>}
        <ul className="plain-list">
          {shown.map((p) => {
            const c = phone.get(p.uid);
            return (
              <li key={p.uid}>
                <strong>{p.name}</strong><br />
                <span className="muted small">{tr('Flat')} {p.flat} · {roleLabel(p.role)}{c?.phone ? ` · ${c.phone}` : ''}</span>
                {(byOwner.get(p.uid) ?? []).length > 0 && (
                  <ul className="members" aria-label={tr('Household of {name}', { name: p.name })}>
                    {byOwner.get(p.uid)!.map((m) => <li key={m.id} className="chip">{m.name} ({m.relation})</li>)}
                  </ul>)}
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}
