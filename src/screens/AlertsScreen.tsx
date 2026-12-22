import { Link } from 'react-router-dom';
import { SourceChip } from '../components/LiveStatusCard';
import { useNotices } from '../data/NoticesProvider';
import { useSensors } from '../sensors/SensorProvider';
import { chooseCurrent, fireView } from '../sensors/types';
import { formatWhen } from '../data/types';
import { useMe } from './complaints/shared';
import { useT } from '../i18n/I18nProvider';
import { alertLink, canShowIn3D } from '../twin/focus';
import { ReplyBar, useSosReplies } from './sos/SosReplies';
import { useSosLocations } from './sos/SosLocation';

export function AlertsScreen() {
  const t = useT();
  const sensors = useSensors();
  const fire = fireView(sensors ?? chooseCurrent(null, null, 0));
  const ctx = useNotices();
  const me = useMe();
  const { notices, error } = ctx ?? { notices: null, error: '' };
  const hasSos = !!notices?.some((n) => n.type === 'sosAlert');
  const replies = useSosReplies(me && hasSos ? me : null);
  const locs = useSosLocations(me && hasSos ? me : null);

  // Opening a notice marks it read.
  const open = (n: NonNullable<typeof notices>[number]) => { if (me && !n.readBy.includes(me.uid)) ctx?.markRead(n); };

  return (
    <>
      <h1>{t('Alerts')}</h1>
      <section className="card" aria-labelledby="fire-h">
        <div className="row"><h2 id="fire-h">{t('Fire status')}</h2><SourceChip s={sensors} /></div>
        <strong className={`big tone-${fire.tone}`} aria-label={fire.aria}>{fire.label}</strong>
        <p className="muted small">A status is only shown from a current sensor reading. With no reading it stays "--", never "safe".</p>
        {fire.tone === 'alarm' && me && canShowIn3D('fireAlert', me.role) && <Link className="btn ghost" to={alertLink('fireAlert', new Date())}>{t('Show in 3D')}</Link>}
        <button type="button" className="btn ghost" onClick={() => sensors?.startTest()} disabled={!sensors}>{t('Run fire alarm test')}</button>
        <p className="muted small">The test only plays the alarm screen and sound on this device. It is labelled TEST and alerts nobody else.</p>
      </section>
      <section className="card" aria-labelledby="notices-h">
        <h2 id="notices-h">{t('Notices')}</h2>
        {error && <p role="alert" className="form-error">{error}</p>}
        {notices === null && <p className="muted">{t('Loading…')}</p>}
        {notices?.length === 0 && !error && <p className="muted">{t('No notices yet.')}</p>}
        <ul className="plain-list">
          {notices?.map((n) => {
            const unread = !!me && !n.readBy.includes(me.uid);
            return (
              <li key={n.id}>
                <Link to={n.type === 'leakAlert' || n.type === 'waterAlert' || n.type === 'tankSoon' ? '/water' : n.type === 'powerAlert' ? '/electricity' : n.type === 'deviceAlert' ? '/devices' : n.type === 'paymentReminder' ? '/payments' : n.type === 'fireAlert' || n.type === 'sosAlert' ? '/alerts' : n.type === 'helperArrival' ? '/helpers' : n.type === 'parcelArrived' ? '/parcels' : n.type === 'lostFoundNew' || n.type === 'lostFoundReturned' ? '/lost-found' : n.type === 'societyNotice' ? '/notices' : n.type === 'eventNew' ? '/events' : n.type === 'cameraAlert' || n.type === 'motionAlert' ? '/cameras' : `/complaint/${n.complaintId}`} className="complaint-row" onClick={() => open(n)}>
                  <span className="row">
                    <strong>{n.title}</strong>
                    {unread && <span className="chip">{t('New')}</span>}
                  </span>
                  <span className="muted small">{n.body} · {formatWhen(n.createdAt)}</span>
                </Link>
                {me && canShowIn3D(n.type, me.role) && <Link className="btn ghost" to={alertLink(n.type as 'leakAlert', n.createdAt, n.by)} onClick={() => open(n)}>{t('Show in 3D')}</Link>}
                {me && n.type === 'sosAlert' && <ReplyBar me={me} noticeId={n.id} replies={replies} locs={locs} />}
              </li>
            );
          })}
        </ul>
        {!!notices?.some((n) => me && !n.readBy.includes(me.uid)) && (
          <button type="button" className="btn ghost" onClick={() => notices.forEach(open)}>{t('Mark all as read')}</button>
        )}
      </section>
    </>
  );
}
