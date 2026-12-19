import { useT } from '../i18n/I18nProvider';
import { SourceChip } from '../components/LiveStatusCard';
import { useSensors } from '../sensors/SensorProvider';
import { chooseCurrent, fireView, metricText, type Current, type Reading } from '../sensors/types';

const NONE: Current = chooseCurrent(null, null, 0);

function ageText(now: number, at: number | null) {
  if (at === null) return 'never';
  const s = Math.max(0, Math.round((now - at) / 1000));
  return s < 60 ? `${s} s ago` : `${Math.round(s / 60)} min ago`;
}

function Metric({ c, label, pick, digits, unit }: { c: Current; label: string; pick: (r: Reading) => number | null; digits: number; unit: string }) {
  const m = metricText(c, pick, digits, unit, label);
  return (
    <div>
      <span className="muted small">{label}</span>
      <strong className={`val ${m.text === 'Sensor offline' ? 'tone-offline small-val' : m.text === '--' ? 'tone-none' : ''}`} aria-label={m.aria}>{m.text}</strong>
    </div>
  );
}

export function SensorsScreen({ title }: { title: string }) {
  const tr = useT();
  const s = useSensors();
  const c = s ?? NONE;
  const now = s?.now ?? Date.now();
  const fire = fireView(c);
  const level = c.reading?.tankLevel ?? null;
  const tank = metricText(c, (r) => r.tankLevel, 0, '%', 'Water tank');

  return (
    <>
      <div className="row"><h1>{title}</h1><SourceChip s={c} /></div>
      {c.state === 'none' && (
        <section className="card"><p>{tr('No sensor has reported yet.')}</p><p className="muted small">{tr('Set up the sensor connection under More, or switch on your ESP32. Values stay "--" until a current reading arrives.')}</p></section>
      )}
      {c.state === 'offline' && (
        <section className="card" role="status"><p><strong>{tr('Sensor offline.')}</strong> {tr('Last data')} {ageText(now, c.lastSeen)}{tr('. Old numbers are hidden so they are not mistaken for current ones.')}</p></section>
      )}

      <section className={`card fire-card-s tone-border-${fire.tone}`} aria-labelledby="fire-h">
        <h2 id="fire-h">{tr('Fire')}</h2>
        <strong className={`big tone-${fire.tone}`} aria-label={fire.aria}>{fire.label}</strong>
        <p className="muted small">{tr('A flame sensor is an aid, not a fire alarm system. Keep your normal smoke detectors and alarms.')}</p>
      </section>

      <section className="card" aria-labelledby="elec-h">
        <h2 id="elec-h">{tr('Electricity')}</h2>
        <div className="grid2">
          <Metric c={c} label="Power" pick={(r) => r.power} digits={0} unit="W" />
          <Metric c={c} label="Voltage" pick={(r) => r.voltage} digits={1} unit="V" />
          <Metric c={c} label="Current" pick={(r) => r.current} digits={2} unit="A" />
          <Metric c={c} label="Energy" pick={(r) => r.energy} digits={2} unit="kWh" />
        </div>
      </section>

      <section className="card" aria-labelledby="tank-h">
        <h2 id="tank-h">{tr('Water tank')}</h2>
        <strong className="big" aria-label={tank.aria}>{tank.text}</strong>
        <div
          className="meter"
          role={c.state === 'live' && level !== null ? 'meter' : 'img'} // with no reading it is a plain picture, never a meter with a made-up value
          aria-label={tr('Water tank level')}
          aria-valuemin={c.state === 'live' && level !== null ? 0 : undefined}
          aria-valuemax={c.state === 'live' && level !== null ? 100 : undefined}
          aria-valuenow={c.state === 'live' && level !== null ? level : undefined}
          aria-valuetext={c.state === 'live' && level !== null ? tank.text : undefined}
          aria-description={c.state === 'live' && level !== null ? undefined : tank.text}
        >
          <div className="meter-fill" style={{ width: c.state === 'live' && level !== null ? `${Math.min(100, Math.max(0, level))}%` : '0%' }} />
        </div>
      </section>

      <section className="card" aria-labelledby="water-h">
        <h2 id="water-h">{tr('Water use and quality')}</h2>
        <div className="grid2">
          <Metric c={c} label="Flow" pick={(r) => r.flowRate} digits={1} unit="L/min" />
          <Metric c={c} label="Total used" pick={(r) => r.totalWater} digits={0} unit="L" />
          <Metric c={c} label="Pressure" pick={(r) => r.pressure} digits={2} unit="bar" />
          <Metric c={c} label="Water clarity sensor" pick={(r) => r.turbidityVoltage} digits={2} unit="V" />
        </div>
        <p className="muted small">{tr('The clarity value is the raw sensor voltage. It is not a drinking-water test.')}</p>
      </section>

      <section className="card" aria-labelledby="health-h">
        <h2 id="health-h">{tr('Sensor health')}</h2>
        <ul className="plain-list">
          <li>{tr('Source:')} <strong>{c.state === 'live' ? (c.source === 'local' ? tr('Local Wi-Fi') : tr('Cloud')) : c.state === 'offline' ? tr('Offline') : tr('None yet')}</strong></li>
          <li>{tr('Last new reading:')} <strong>{ageText(now, c.lastSeen)}</strong></li>
          <li>{tr('Wi-Fi address:')} <strong>{s?.address || tr('not set (cloud only)')}</strong></li>
          {c.reading && <li>{tr('Device:')} <strong>{c.reading.deviceId}</strong>{c.reading.demo ? tr(' · DEMO data, not real sensors') : ''}</li>}
        </ul>
      </section>
    </>
  );
}
