import { useState, type FormEvent } from 'react';
import { SourceChip } from '../../components/LiveStatusCard';
import type { Profile } from '../../auth/types';
import { POWER_KEYS, saveLimits } from '../../utilities/service';
import { checkLimit, DEFAULT_LIMITS, dailyUse, dayKey, lineOf } from '../../utilities/types';
import { useMe } from '../complaints/shared';
import { AlertLog, ExportCsv, DayBars, LineChart, Metric, UseForecast, useCurrent, useHistory, useLimits } from './shared';

export function ElectricityScreen() {
  const me = useMe();
  if (!me) return null;
  return <Inner me={me} />;
}

function Inner({ me }: { me: Profile }) {
  const c = useCurrent();
  const hist = useHistory(me);
  const lims = useLimits(me);
  const limit = lims === null ? undefined : lims.powerLimitW;
  const [val, setVal] = useState('');
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const isAdmin = me.role === 'societyAdmin';
  const power = c.state === 'live' ? c.reading?.power ?? null : null;
  const status = limit === undefined ? 'Loading…' : limit === null ? 'No limit set' : c.state !== 'live' || power === null ? '--' : power > limit ? 'Over the limit' : 'Within the limit';
  const last24 = hist?.filter((p) => p.t >= Date.now() - 24 * 3_600_000) ?? [];
  const save = async (e: FormEvent) => {
    e.preventDefault(); setMsg('');
    const bad = checkLimit(val); setErr(bad); if (bad) return;
    try { await saveLimits(me, { ...DEFAULT_LIMITS, powerLimitW: Number(val) }, POWER_KEYS); setMsg('Power limit saved.'); setVal(''); } catch { setErr('Could not save. Try again.'); }
  };
  return (
    <>
      <div className="row"><h1>Electricity</h1><SourceChip s={c} /></div>
      <section className="card" aria-labelledby="live-h">
        <h2 id="live-h">Right now</h2>
        <div className="grid2">
          <Metric c={c} label="Power" pick={(r) => r.power} digits={0} unit="W" />
          <Metric c={c} label="Voltage" pick={(r) => r.voltage} digits={1} unit="V" />
          <Metric c={c} label="Current" pick={(r) => r.current} digits={2} unit="A" />
          <Metric c={c} label="Energy" pick={(r) => r.energy} digits={2} unit="kWh" />
        </div>
      </section>
      <section className="card" aria-labelledby="lim-h">
        <h2 id="lim-h">Power limit</h2>
        <p>Limit: <strong>{limit === undefined ? 'Loading…' : limit === null ? 'none set' : `${limit} W`}</strong> · Status: <strong aria-label="Limit status">{status}</strong></p>
        <p className="muted small">When live power stays over the limit for three readings in a row, the admin and the facility manager get a notice. It can only be sent while someone has the app open, and never from DEMO data.</p>
        {isAdmin && (
          <form onSubmit={(e) => void save(e)} className="stack" aria-label="Set power limit">
            <label className="field"><span>Power limit (W)</span><input inputMode="numeric" value={val} onChange={(e) => setVal(e.target.value.replace(/[^0-9]/g, ''))} maxLength={7} /></label>
            {err && <p role="alert" className="form-error">{err}</p>}
            {msg && <p role="status" className="muted">{msg}</p>}
            <div className="chips">
              <button type="submit" className="btn">Save limit</button>
              {limit !== null && limit !== undefined && <button type="button" className="btn ghost" onClick={() => { void saveLimits(me, DEFAULT_LIMITS, POWER_KEYS).then(() => setMsg('Power limit removed.'), () => setErr('Could not remove it. Try again.')); }}>Remove limit</button>}
            </div>
          </form>
        )}
      </section>
      <section className="card" aria-labelledby="hist-h">
        <h2 id="hist-h">Power, last 24 hours</h2>
        {hist === null ? <p className="muted">Loading…</p> : <LineChart points={lineOf(last24, 'power')} label="Power" unit="W" min={0} />}
      </section>
      <section className="card" aria-labelledby="days-h">
        <h2 id="days-h">Energy used per day</h2>
        {hist === null ? <p className="muted">Loading…</p> : <DayBars days={dailyUse(hist, 'energy', dayKey(Date.now()), 7)} label="Energy used" unit="kWh" digits={1} />}
        <p className="muted small">Worked out from the energy counter. A day with no records shows "--".</p>
      </section>
      {(me.role === 'societyAdmin' || me.role === 'facility') && <AlertLog me={me} types={['powerAlert']} title="Power alert log" empty="No power alerts yet." />}
      <UseForecast hist={hist} field="energy" label="Electricity use is" unit="kWh" digits={1} />
      {(me.role === 'societyAdmin' || me.role === 'facility') && <ExportCsv hist={hist} />}
    </>
  );
}
