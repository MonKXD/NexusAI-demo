import { useT } from '../../i18n/I18nProvider';
import { useState } from 'react';
import { SourceChip } from '../../components/LiveStatusCard';
import { metricText, type Reading } from '../../sensors/types';
import { useMe } from '../complaints/shared';
import { CHECKLIST, sensorHints, type SensorKey } from '../../utilities/hardware';
import { useCurrent } from './shared';

interface Row { key: SensorKey; sensor: string; part: string; pin: string; pick: (r: Reading) => number | null; digits: number; unit: string }

// Pins are copied from firmware/nexus_esp32/config.h. They are placeholders until the real board is wired and tested.
const ROWS: Row[] = [
  { key: 'voltage', sensor: 'Voltage', part: 'PZEM-004T v3 (mains side: electrician only)', pin: 'RX 16 / TX 17', pick: (r) => r.voltage, digits: 1, unit: 'V' },
  { key: 'current', sensor: 'Current', part: 'PZEM-004T v3', pin: 'RX 16 / TX 17', pick: (r) => r.current, digits: 2, unit: 'A' },
  { key: 'power', sensor: 'Power', part: 'PZEM-004T v3', pin: 'RX 16 / TX 17', pick: (r) => r.power, digits: 0, unit: 'W' },
  { key: 'energy', sensor: 'Energy', part: 'PZEM-004T v3', pin: 'RX 16 / TX 17', pick: (r) => r.energy, digits: 2, unit: 'kWh' },
  { key: 'tankLevel', sensor: 'Tank level', part: 'Ultrasonic JSN-SR04T / HC-SR04', pin: 'Trig 5 / Echo 18 (divider)', pick: (r) => r.tankLevel, digits: 0, unit: '%' },
  { key: 'flowRate', sensor: 'Water flow', part: 'Flow sensor (e.g. YF-S201)', pin: '27 (divider if 5 V)', pick: (r) => r.flowRate, digits: 1, unit: 'L/min' },
  { key: 'totalWater', sensor: 'Water total', part: 'Flow sensor counter', pin: '27', pick: (r) => r.totalWater, digits: 0, unit: 'L' },
  { key: 'pressure', sensor: 'Pressure', part: 'Pressure sensor', pin: '34 (analog, divider)', pick: (r) => r.pressure, digits: 2, unit: 'bar' },
  { key: 'turbidityVoltage', sensor: 'Water clarity', part: 'Turbidity sensor (rough number, not a drinking-water test)', pin: '35 (analog, divider)', pick: (r) => r.turbidityVoltage, digits: 2, unit: 'V' },
];

const KEY = 'nexus.hardwareChecklist';
const loadTicks = (): string[] => { try { const v = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []; } catch { return []; } };

function Checklist() {
  const tr = useT();
  const [done, setDone] = useState<string[]>(loadTicks);
  const toggle = (id: string) => {
    const next = done.includes(id) ? done.filter((x) => x !== id) : [...done, id];
    setDone(next);
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* storage full or blocked: the ticks just stay on screen */ }
  };
  return (
    <section className="card" aria-labelledby="hw-list">
      <h2 id="hw-list">{tr('Setup checklist')}</h2>
      <p className="muted small">{done.length} {tr('of')} {CHECKLIST.length} {tr('done. Ticks are kept on this device only.')}</p>
      <ul className="plain-list" aria-label={tr('Setup checklist')}>
        {CHECKLIST.map((c) => (
          <li key={c.id} className="hw-row"><label className="row"><input type="checkbox" checked={done.includes(c.id)} onChange={() => toggle(c.id)} /> <span>{c.text}</span></label></li>
        ))}
      </ul>
    </section>
  );
}

export function HardwareScreen() {
  const tr = useT();
  const me = useMe();
  const c = useCurrent();
  if (!me) return null;
  const r = c.reading;
  const hints = sensorHints(r, c.state === 'live');
  const flame = c.state === 'offline' ? 'Sensor offline' : r?.fireDetected === true ? 'Flame seen' : r?.fireDetected === false ? 'No flame seen right now' : '--';
  const uptime = r ? `${Math.floor(r.uptimeMs / 3_600_000)} h ${Math.floor((r.uptimeMs % 3_600_000) / 60_000)} min` : '--';
  return (
    <>
      <h1>{tr('Hardware prototype')}</h1>
      <p className="muted small">{tr('What the ESP32 board should have connected, and what it is sending right now. Values are the live readings only: a missing value shows "--" and a stale one shows "Sensor offline".')}</p>
      <section className="card" aria-labelledby="hw-board">
        <h2 id="hw-board">{tr('Board right now')}</h2>
        <div className="row"><SourceChip s={c} />{r?.demo && <span className="chip warn">{tr('DEMO data')}</span>}</div>
        <p className="small">{tr('Board id:')} <code>{r?.deviceId ?? '--'}</code> {tr('· Running for:')} {uptime}</p>
      </section>
      <section className="card" aria-labelledby="hw-sensors">
        <h2 id="hw-sensors">{tr('Sensors')}</h2>
        <ul className="plain-list" aria-label={tr('Sensor list')}>
          {ROWS.map((s) => {
            const m = metricText(c, s.pick, s.digits, s.unit, s.sensor);
            return (
              <li key={s.sensor} className="hw-row">
                <div className="row"><strong>{s.sensor}</strong><span className={`val ${m.text === 'Sensor offline' ? 'tone-offline small-val' : m.text === '--' ? 'tone-none' : ''}`} aria-label={m.aria}>{m.text}</span></div>
                <span className="muted small">{s.part} {tr('· pin')} {s.pin}</span>
                {hints[s.key] && <span className="small hint" role="note">{hints[s.key]}</span>}
              </li>
            );
          })}
          <li className="hw-row">
            <div className="row"><strong>{tr('Flame')}</strong><span className="val" aria-label={tr('Flame sensor: {flame}', { flame })}>{flame}</span></div>
            <span className="muted small">{tr('Flame sensor · pin 14 · NOT a fire alarm; keep your certified smoke alarms')}</span>
            {hints.fireDetected && <span className="small hint" role="note">{hints.fireDetected}</span>}
          </li>
        </ul>
        <p className="muted small">{tr('Pins are placeholders from the firmware file and are not tested on a real board yet.')}</p>
      </section>
      <Checklist />
      <section className="card" aria-labelledby="hw-safe">
        <h2 id="hw-safe">{tr('Before you wire it')}</h2>
        <ul className="plain-list small">
          <li>{tr('The PZEM-004T measures mains voltage (230 V). Only a qualified electrician should wire its mains side, with a fuse or breaker and an enclosure.')}</li>
          <li>{tr('5 V sensor outputs (ultrasonic echo, flow, pressure, turbidity) need a divider before the ESP32 pins.')}</li>
          <li>{tr('The board\'s sign-in is created in the Firebase console, never typed into this app.')}</li>
          <li>{tr('The firmware has not been compiled or run on a real board yet. Full steps are in docs/HARDWARE.md.')}</li>
        </ul>
      </section>
    </>
  );
}
