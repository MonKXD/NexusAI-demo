import { useEffect, useState } from 'react';
import type { Profile } from '../../auth/types';
import { useT } from '../../i18n/I18nProvider';
import { replyOnIt, resolveReply, undoReply, watchSosReplies } from '../../sos/service';
import { LocationLine } from './SosLocation';
import { REPLY_SLOTS, ROLE_WORD, SOS_ROLES, parseSosId, replyId, sosSlot, whoIsComing, type SosLocation, type SosReply } from '../../sos/types';

/** Replies of the last hour. `null` while loading. Pass null for `me` to stay off. */
export function useSosReplies(me: Profile | null): SosReply[] | null {
  const [list, setList] = useState<SosReply[] | null>(null);
  useEffect(() => { if (!me) return; return watchSosReplies(me, setList, () => setList([])); }, [me?.uid, me?.societyId, me?.role]);
  return list;
}

const who = (r: SosReply) => `${r.responderName} (${ROLE_WORD[r.responderRole] ?? 'Staff'})`;

/** For the person who pressed SOS: who said they are on it. Shows nothing until someone has. */
export function WhoIsComing({ replies }: { replies: SosReply[] | null }) {
  const t = useT();
  if (!replies || replies.length === 0) return null;
  const slot = Math.max(...replies.map((r) => r.slot));
  const senderUid = replies[0].senderUid;
  const w = whoIsComing(replies, senderUid, slot);
  return (
    <section className="card sos-coming" aria-labelledby="sos-coming-h" role="status">
      <h2 id="sos-coming-h">{w.coming.length ? t('Help is on the way') : t('Your SOS was answered')}</h2>
      <ul className="plain-list">
        {w.coming.map((r) => <li key={r.id}><strong>{who(r)}</strong> {t('is on it')}</li>)}
        {w.resolvedBy.map((r) => <li key={r.id}>{t('Marked resolved by {name}', { name: who(r) })}</li>)}
      </ul>
      <p className="muted small">{t('Keep calling the emergency numbers if you are in danger.')}</p>
    </section>
  );
}

/** Under an SOS notice for staff: say "I'm on it", take it back, or mark it resolved, and see who else is on it. */
export function ReplyBar({ me, noticeId, replies, locs = null }: { me: Profile; noticeId: string; replies: SosReply[] | null; locs?: SosLocation[] | null }) {
  const t = useT();
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const p = parseSosId(noticeId);
  if (!p || !(SOS_ROLES as readonly string[]).includes(me.role) || p.role !== me.role) return null;
  if (sosSlot(Date.now()) - p.slot > REPLY_SLOTS - 1) return null; // too old to answer
  const mineId = replyId(p.senderUid, p.slot, me.uid);
  const all = (replies ?? []).filter((r) => r.senderUid === p.senderUid && r.slot === p.slot);
  const mine = all.find((r) => r.id === mineId);
  const others = all.filter((r) => r.id !== mineId);
  const act = async (fn: () => Promise<void>) => { setErr(''); setBusy(true); try { await fn(); } catch { setErr(t('Could not save your reply. Try again.')); } finally { setBusy(false); } };
  return (
    <div className="sos-reply" aria-label={t('Answer this SOS')}>
      {others.length > 0 && <ul className="plain-list small">{others.map((r) => <li key={r.id}>{r.status === 'resolved' ? t('Marked resolved by {name}', { name: who(r) }) : <>{who(r)} {t('is on it')}</>}</li>)}</ul>}
      <div className="row">
        {!mine && <button type="button" className="btn" disabled={busy || replies === null} onClick={() => void act(() => replyOnIt(me, noticeId))}>{t("I'm on it")}</button>}
        {mine?.status === 'onit' && <><span className="chip">{t("You said you're on it")}</span>
          <button type="button" className="btn ghost" disabled={busy} onClick={() => void act(() => resolveReply(me, mine))}>{t('Mark resolved')}</button>
          <button type="button" className="btn ghost" disabled={busy} onClick={() => void act(() => undoReply(me, mine))}>{t('Take back')}</button></>}
        {mine?.status === 'resolved' && <><span className="chip">{t('You marked it resolved')}</span>
          <button type="button" className="btn ghost" disabled={busy} onClick={() => void act(() => undoReply(me, mine))}>{t('Take back')}</button></>}
      </div>
      {err && <p role="alert" className="form-error">{err}</p>}
      <LocationLine me={me} noticeId={noticeId} locs={locs} />
    </div>
  );
}
