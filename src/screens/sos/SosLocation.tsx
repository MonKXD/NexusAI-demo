import { useEffect, useState } from 'react';
import type { Profile } from '../../auth/types';
import { useT } from '../../i18n/I18nProvider';
import { logLocationView, shareLocation, stopSharing, watchSosLocations } from '../../sos/service';
import { accParts, agoParts, locationFor, mapLink, parseSosId, type SosLocation } from '../../sos/types';

/** Locations of the last hour. `null` while loading. Pass null for `me` to stay off. */
export function useSosLocations(me: Profile | null): SosLocation[] | null {
  const [list, setList] = useState<SosLocation[] | null>(null);
  useEffect(() => { if (!me) return; return watchSosLocations(me, setList, () => setList([])); }, [me?.uid, me?.societyId, me?.role]);
  return list;
}

function here(): Promise<GeolocationPosition> {
  return new Promise((ok, no) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return no(new Error('unsupported'));
    navigator.geolocation.getCurrentPosition(ok, no, { enableHighAccuracy: true, timeout: 12_000, maximumAge: 30_000 });
  });
}

type Step = 'ask' | 'locating' | 'shared' | 'skipped' | 'failed';

/** Shown after an SOS was sent. Asks every time; the default is to skip. Sending the SOS never waits for this. */
export function ShareLocation({ me, slot }: { me: Profile; slot: number }) {
  const t = useT();
  const [step, setStep] = useState<Step>('ask');
  const [why, setWhy] = useState('');
  const share = async () => {
    setStep('locating'); setWhy('');
    try {
      const p = await here();
      await shareLocation(me, slot, p.coords.latitude, p.coords.longitude, p.coords.accuracy);
      setStep('shared');
    } catch (e) {
      const code = (e as { code?: number }).code;
      setWhy(code === 1 ? t('Location is blocked for this app. You can allow it in your phone or browser settings.') : t('Could not find your location. Tell the responders where you are when they call.'));
      setStep('failed');
    }
  };
  const stop = async () => { try { await stopSharing(me, slot); setStep('skipped'); } catch { setWhy(t('Could not stop sharing. Try again.')); } };
  return (
    <section className="card sos-loc" aria-labelledby="sos-loc-h">
      <h2 id="sos-loc-h">{t('Share your location?')}</h2>
      {step === 'ask' && <>
        <p className="muted small">{t('Optional. Only your admin, facility manager and guard can see it, for one hour, so they can find you if you are outdoors. Your SOS has already been sent.')}</p>
        <div className="row">
          <button type="button" className="btn ghost" onClick={() => setStep('skipped')}>{t('Skip')}</button>
          <button type="button" className="btn" onClick={() => void share()}>{t('Share my location')}</button>
        </div>
      </>}
      {step === 'locating' && <p role="status">{t('Finding your location…')}</p>}
      {step === 'shared' && <>
        <p role="status"><strong>{t('Location shared with responders for 1 hour.')}</strong></p>
        <button type="button" className="btn ghost" onClick={() => void stop()}>{t('Stop sharing')}</button>
      </>}
      {step === 'skipped' && <p role="status" className="muted">{t('Location not shared.')}</p>}
      {step === 'failed' && <>
        <p role="alert" className="form-error">{why}</p>
        <div className="row"><button type="button" className="btn ghost" onClick={() => setStep('skipped')}>{t('Skip')}</button><button type="button" className="btn" onClick={() => void share()}>{t('Try again')}</button></div>
      </>}
      {step !== 'failed' && why && <p role="alert" className="form-error">{why}</p>}
    </section>
  );
}

/** Under an SOS notice for responders: the shared location, or a clear "not shared". Opening the map is recorded in the audit log. */
export function LocationLine({ me, noticeId, locs }: { me: Profile; noticeId: string; locs: SosLocation[] | null }) {
  const t = useT();
  const p = parseSosId(noticeId);
  if (!p || locs === null) return null;
  const loc = locationFor(locs, p.senderUid, p.slot);
  if (!loc) return <p className="muted small sos-locline">{t('Location not shared. Call them.')}</p>;
  return (
    <p className="small sos-locline">
      <a className="btn ghost" href={mapLink(loc.lat, loc.lng)} target="_blank" rel="noopener noreferrer" onClick={() => { void logLocationView(me).catch(() => undefined); }}>{t('Show location on map')}</a>{' '}
      <span className="muted">{t('{acc} accuracy · shared {ago}', { acc: t(accParts(loc.accM).text, { n: accParts(loc.accM).n }), ago: t(agoParts(loc.atMs).text, { n: agoParts(loc.atMs).n }) })}</span>
    </p>
  );
}
