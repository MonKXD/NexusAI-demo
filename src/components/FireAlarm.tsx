import { useEffect, useMemo, useState } from 'react';
import { desktop } from '../desktop/bridge';
import { createAlarm } from '../sensors/alarmSound';
import { useSensors } from '../sensors/SensorProvider';
import { fireView } from '../sensors/types';

/**
 * Full-screen fire alarm. Shows only for a CURRENT reading that says fire, or for a clearly labelled local test.
 * Stale or missing data never raises it and never clears it by pretending things are safe: if the sensor goes
 * offline mid-alarm the alarm stays up and says the sensor is offline.
 */
export function FireAlarm() {
  const s = useSensors();
  const alarm = useMemo(() => createAlarm(), []);
  const [silenced, setSilenced] = useState(false);
  const [minimised, setMinimised] = useState(false);
  const [needsTap, setNeedsTap] = useState(false);

  const real = !!s && fireView(s).tone === 'alarm';
  const test = !!s?.testActive;
  const active = real || test;
  // Keep a real alarm visible even if the data goes stale after it started.
  const [latched, setLatched] = useState(false);
  useEffect(() => { if (real) { setLatched(true); desktop()?.raiseWindow(); } }, [real]); // bring a hidden desktop window forward
  useEffect(() => { if (!real && s?.state === 'live') setLatched(false); }, [real, s?.state]);
  const showReal = real || latched;
  const show = showReal || test;

  useEffect(() => {
    if (!show) { setSilenced(false); setMinimised(false); }
  }, [show]);

  useEffect(() => {
    if (show && !silenced) {
      alarm.start();
      setNeedsTap(alarm.blocked());
    } else alarm.stop();
    return () => alarm.stop();
  }, [show, silenced, alarm]);

  useEffect(() => {
    if (!show) return;
    const unlock = () => { alarm.unlock(); setNeedsTap(false); };
    window.addEventListener('pointerdown', unlock, { once: true });
    return () => window.removeEventListener('pointerdown', unlock);
  }, [show, alarm]);

  if (!s || !(active || latched)) return null;
  const sensorOffline = showReal && !real && s.state === 'offline';
  const isTestOnly = test && !showReal;
  const title = isTestOnly ? 'FIRE ALARM TEST' : 'FIRE DETECTED';

  if (minimised)
    return (
      <button type="button" className="fire-bar" onClick={() => setMinimised(false)} aria-label={`${title}. Open alarm`}>
        {isTestOnly ? 'TEST: fire alarm test running' : 'FIRE DETECTED. Tap to open'}
      </button>
    );

  return (
    <div className="fire-overlay" role="alertdialog" aria-modal="true" aria-labelledby="fire-title" aria-describedby="fire-desc">
      <div className="fire-card">
        {isTestOnly && <span className="chip warn">TEST ONLY. This is not a real fire.</span>}
        <h2 id="fire-title">{title}</h2>
        <p id="fire-desc">
          {isTestOnly
            ? 'This is a test of the alarm screen and sound on this device. No sensor was triggered and nobody else is alerted.'
            : sensorOffline
              ? 'The fire sensor has gone offline after reporting fire. Treat this as a real fire until someone checks.'
              : 'The fire sensor is reporting fire now. If you smell smoke or see flames, leave the building and call the fire brigade on 101.'}
        </p>
        {needsTap && !silenced && <p className="muted small">Tap anywhere on the screen to turn the alarm sound on.</p>}
        <div className="row">
          <button type="button" className="btn" onClick={() => setSilenced((v) => !v)}>{silenced ? 'Sound on' : 'Silence sound'}</button>
          {isTestOnly ? (
            <button type="button" className="btn ghost" onClick={s.endTest}>End test</button>
          ) : (
            <button type="button" className="btn ghost" onClick={() => setMinimised(true)}>Minimise</button>
          )}
        </div>
        {!isTestOnly && <p className="muted small">The alarm clears itself only when the sensor reports no fire again. An app on a sleeping or closed phone cannot sound an alarm, so a real fire alarm device is still needed.</p>}
      </div>
    </div>
  );
}
