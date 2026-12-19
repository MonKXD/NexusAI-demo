import { useEffect, useState } from 'react';
import { useAuthOptional } from '../auth/AuthProvider';
import { useT } from '../i18n/I18nProvider';
import { disablePush, enablePush, localTest, pushState, pushSupport, type PushState } from './subscribe';

/** A card on the More screen: turn phone alerts on or off for THIS device. */
export function PushSettings() {
  const t = useT();
  const auth = useAuthOptional();
  const me = auth?.state.phase === 'in' && auth.state.profile.status === 'active' ? auth.state.profile : null;
  const support = pushSupport();
  const [state, setState] = useState<PushState>('off');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { void pushState().then(setState).catch(() => setState('off')); }, [support]);
  if (!me) return null;

  const run = async (f: () => Promise<PushState | void>) => {
    setBusy(true); setMsg('');
    try { const r = await f(); if (r) setState(r); } catch (e) { setMsg((e as Error).message || t('Something went wrong')); } finally { setBusy(false); }
  };
  return (
    <section className="card" aria-labelledby="push-h">
      <h2 id="push-h">{t('Phone alerts')}</h2>
      <p className="muted small">{t('Get fire, water, power, complaint and payment alerts on this device even when the app is closed. Beta: not yet tested on real phones.')}</p>
      {support === 'not-set-up' && <p className="muted" role="status">{t('Not set up yet. The owner must set up the free push sender first (docs/PUSH.md).')}</p>}
      {support === 'app' && <p className="muted" role="status">{t('Phone alerts work in the web app in Chrome or Edge, not in the installed Android, Windows or Mac app yet.')}</p>}
      {support === 'install-first' && <p className="muted" role="status">{t('On iPhone, first open this page in Safari, tap Share, choose Add to Home Screen, then open Nexus AI from the home screen.')}</p>}
      {support === 'unsupported' && <p className="muted" role="status">{t('This browser cannot show phone alerts.')}</p>}
      {support === 'ready' && (
        <>
          <p role="status"><strong>{state === 'on' ? t('Alerts are ON for this device.') : state === 'blocked' ? t('Alerts are blocked in this browser. Allow notifications for this site in the browser settings.') : t('Alerts are OFF for this device.')}</strong></p>
          <div className="chips">
            {state === 'on'
              ? <button type="button" className="btn ghost" disabled={busy} onClick={() => run(async () => { await disablePush(me); return 'off'; })}>{t('Turn off')}</button>
              : <button type="button" className="btn" disabled={busy || state === 'blocked'} onClick={() => run(() => enablePush(me))}>{t('Turn on phone alerts')}</button>}
            {state === 'on' && <button type="button" className="btn ghost" disabled={busy} onClick={() => run(localTest)}>{t('Show a test alert on this device')}</button>}
          </div>
          <p className="muted small">{t('Alerts are sent by a Nexus AI app that is open on someone\'s phone or computer when the problem is seen (the free plan has no server watching). If every app is closed, nothing is sent. Not a certified fire alarm.')}</p>
        </>
      )}
      {msg && <p role="alert" className="error">{msg}</p>}
    </section>
  );
}
