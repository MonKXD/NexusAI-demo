import { useT } from '../../i18n/I18nProvider';
import { SourceChip } from '../../components/LiveStatusCard';
import type { Profile } from '../../auth/types';
import { metricText } from '../../sensors/types';
import { useState, type FormEvent } from 'react';
import { saveLimits, WATER_KEYS } from '../../utilities/service';
import { DEFAULT_LIMITS, NIGHT_FLOW_MINUTES, TANK_DROP_MINUTES, dailyUse, dayKey, formOf, lineOf, readAlertForm, type Limits } from '../../utilities/types';
import { useMe } from '../complaints/shared';
import { AlertLog, ExportCsv, DayBars, LineChart, Metric, TankForecast, UseForecast, useCurrent, useHistory, useLimits } from './shared';

export function WaterScreen() {
  const me = useMe();
  if (!me) return null;
  return <Inner me={me} />;
}

const hh = (h: number) => `${String(h % 24).padStart(2, '0')}:00`;

function AlertSettings({ me, limits }: { me: Profile; limits: Limits }) {
  const tr = useT();
  const [f, setF] = useState(() => formOf(limits));
  const [touched, setTouched] = useState(false);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const shown = touched ? f : formOf(limits); // follow the saved values until the admin starts typing
  const set = (k: keyof typeof f, v: string) => { setTouched(true); setF({ ...shown, [k]: v }); };
  const save = async (e: FormEvent) => {
    e.preventDefault(); setMsg('');
    const r = readAlertForm(shown, limits);
    if ('error' in r) { setErr(r.error); return; }
    setErr('');
    try { await saveLimits(me, r.limits, WATER_KEYS); setMsg(tr('Alert settings saved.')); setTouched(false); } catch { setErr(tr('Could not save. Try again.')); }
  };
  const reset = async () => { setErr(''); try { await saveLimits(me, DEFAULT_LIMITS, WATER_KEYS); setMsg(tr('Alert settings set back to the defaults.')); setTouched(false); } catch { setErr(tr('Could not save. Try again.')); } };
  return (
    <form className="card" onSubmit={(e) => void save(e)} aria-label={tr('Water alert settings')}>
      <h2>{tr('Alert settings')}</h2>
      <p className="muted small">{tr('Only the society admin can change these. Leave the tank levels empty to switch those alerts off.')}</p>
      <label className="field"><span>{tr('Tank low alert at (%)')}</span><input inputMode="numeric" value={shown.tankLow} onChange={(e) => set('tankLow', e.target.value)} placeholder={tr('Off')} /></label>
      <label className="field"><span>{tr('Tank full alert at (%)')}</span><input inputMode="numeric" value={shown.tankFull} onChange={(e) => set('tankFull', e.target.value)} placeholder={tr('Off')} /></label>
      <label className="field"><span>{tr('Fast fall size (points in 10 minutes)')}</span><input inputMode="numeric" value={shown.drop} onChange={(e) => set('drop', e.target.value)} /></label>
      <label className="field"><span>{tr('Night flow limit (L/min)')}</span><input inputMode="decimal" value={shown.flow} onChange={(e) => set('flow', e.target.value)} /></label>
      <label className="field"><span>{tr('Quiet hours start (0 to 23)')}</span><input inputMode="numeric" value={shown.qStart} onChange={(e) => set('qStart', e.target.value)} /></label>
      <label className="field"><span>{tr('Quiet hours end (1 to 24)')}</span><input inputMode="numeric" value={shown.qEnd} onChange={(e) => set('qEnd', e.target.value)} /></label>
      {err && <p role="alert" className="form-error">{err}</p>}
      {msg && <p role="status" className="muted">{msg}</p>}
      <div className="chips"><button type="submit" className="btn">{tr('Save alert settings')}</button><button type="button" className="btn ghost" onClick={() => void reset()}>{tr('Back to defaults')}</button></div>
    </form>
  );
}

function Inner({ me }: { me: Profile }) {
  const tr = useT();
  const c = useCurrent();
  const hist = useHistory(me);
  const limits = useLimits(me) ?? DEFAULT_LIMITS;
  const level = c.reading?.tankLevel ?? null;
  const tank = metricText(c, (r) => r.tankLevel, 0, '%', 'Water tank');
  const day = hist ? 24 * 3_600_000 : 0;
  const last24 = hist?.filter((p) => p.t >= Date.now() - day) ?? [];
  const demo = c.reading?.demo === true;
  const watch = c.state !== 'live' ? 'No live reading, so leak checks are not running.' : demo ? 'The readings are DEMO data, so leak alerts are switched off.' : 'Leak watch is on while this app is open.';
  return (
    <>
      <div className="row"><h1>{tr('Water')}</h1><SourceChip s={c} /></div>
      <section className="card" aria-labelledby="tank-h">
        <h2 id="tank-h">{tr('Water tank')}</h2>
        <strong className="big" aria-label={tank.aria}>{tank.text}</strong>
        <div className="meter" role={c.state === 'live' && level !== null ? 'meter' : 'img'} aria-label={tr('Water tank level')} aria-valuemin={c.state === 'live' && level !== null ? 0 : undefined} aria-valuemax={c.state === 'live' && level !== null ? 100 : undefined} aria-valuenow={c.state === 'live' && level !== null ? level : undefined} aria-valuetext={c.state === 'live' && level !== null ? tank.text : undefined} aria-description={c.state === 'live' && level !== null ? undefined : tank.text}>
          <div className="meter-fill" style={{ width: c.state === 'live' && level !== null ? `${Math.min(100, Math.max(0, level))}%` : '0%' }} />
        </div>
      </section>
      <section className="card" aria-labelledby="use-h">
        <h2 id="use-h">{tr('Flow and quality')}</h2>
        <div className="grid2">
          <Metric c={c} label="Flow" pick={(r) => r.flowRate} digits={1} unit="L/min" />
          <Metric c={c} label="Total used" pick={(r) => r.totalWater} digits={0} unit="L" />
          <Metric c={c} label="Pressure" pick={(r) => r.pressure} digits={2} unit="bar" />
          <Metric c={c} label="Water clarity sensor" pick={(r) => r.turbidityVoltage} digits={2} unit="V" />
        </div>
        <p className="muted small">{tr('The clarity value is the raw sensor voltage. It is not a drinking-water test.')}</p>
      </section>
      <section className="card" aria-labelledby="leak-h">
        <h2 id="leak-h">{tr('Leak watch')}</h2>
        <p role="status"><strong>{watch}</strong></p>
        <ul className="plain-list small">
          <li>{tr('The tank falls by')} {limits.dropPoints} {tr('points or more within about')} {TANK_DROP_MINUTES} {tr('minutes.')}</li>
          <li>{tr('Flow stays above')} {limits.nightFlowLpm} {tr('L/min for about')} {NIGHT_FLOW_MINUTES} {tr('minutes between')} {hh(limits.quietStart)} {tr('and')} {hh(limits.quietEnd)}.</li>
          <li>{limits.tankLowPct === null ? tr('Tank low alert: off.') : `The tank is below ${limits.tankLowPct}%.`} {limits.tankFullPct === null ? tr('Tank full alert: off.') : `The tank is at ${limits.tankFullPct}% or more.`}</li>
        </ul>
        <p className="muted small">{tr('The admin and the facility manager get a notice. It can only be sent while someone has the app open (there is no server on the free plan), and it is a hint, not proof of a leak.')}</p>
      </section>
      {me.role === 'societyAdmin' && <AlertSettings me={me} limits={limits} />}
      <section className="card" aria-labelledby="hist-h">
        <h2 id="hist-h">{tr('Tank level, last 24 hours')}</h2>
        {hist === null ? <p className="muted">{tr('Loading…')}</p> : <LineChart points={lineOf(last24, 'tankLevel')} label="Tank level" unit="%" min={0} max={100} />}
      </section>
      <section className="card" aria-labelledby="days-h">
        <h2 id="days-h">{tr('Water used per day')}</h2>
        {hist === null ? <p className="muted">{tr('Loading…')}</p> : <DayBars days={dailyUse(hist, 'totalWater', dayKey(Date.now()), 7)} label="Water used" unit="L" />}
        <p className="muted small">{tr('Worked out from the water total counter. A day with no records shows "--".')}</p>
      </section>
      <TankForecast hist={hist} lowPct={limits.tankLowPct} />
      <UseForecast hist={hist} field="totalWater" label="Water use is" unit="L" />
      {(me.role === 'societyAdmin' || me.role === 'facility') && <AlertLog me={me} types={['leakAlert', 'waterAlert', 'tankSoon']} title={tr('Water alert log')} empty="No water alerts yet." />}
      {(me.role === 'societyAdmin' || me.role === 'facility') && <ExportCsv hist={hist} />}
    </>
  );
}
