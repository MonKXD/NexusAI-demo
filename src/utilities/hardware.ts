import type { Reading } from '../sensors/types';

export const CHECKLIST: { id: string; text: string }[] = [
  { id: 'arduino', text: 'Install Arduino IDE 2, the "esp32 by Espressif" board package and the PZEM004Tv30 library.' },
  { id: 'secrets', text: 'Copy secrets.example.h to secrets.h and fill it in. Never commit secrets.h.' },
  { id: 'account', text: 'Create the board\'s own sign-in in the Firebase console (see docs/FIREBASE-SETUP.md).' },
  { id: 'wiring', text: 'Wire the sensors with an electrician for the mains side, using dividers for 5 V outputs.' },
  { id: 'upload', text: 'Select "ESP32 Dev Module", pick the COM port and upload the firmware.' },
  { id: 'local', text: 'Join the NexusAI-Sensors Wi-Fi and open http://192.168.4.1/readings to see the JSON.' },
  { id: 'cloud', text: 'Check this screen shows the board as Live and the Devices screen lists it.' },
  { id: 'fire', text: 'Test the flame sensor and keep your certified smoke alarms in place.' },
];

export type SensorKey = 'voltage' | 'current' | 'power' | 'energy' | 'tankLevel' | 'flowRate' | 'totalWater' | 'pressure' | 'turbidityVoltage' | 'fireDetected';

const GROUPS: { keys: SensorKey[]; all: string; one: string }[] = [
  { keys: ['voltage', 'current', 'power', 'energy'], all: 'No electricity values at all: check the PZEM-004T wiring (RX 16 / TX 17), its supply and that mains is on.', one: 'Only this value is missing: the PZEM may be mid-read. Wait a minute, then check its wiring.' },
  { keys: ['tankLevel'], all: 'No tank level: check the ultrasonic sensor, its trigger and echo wires and the divider on the echo pin.', one: '' },
  { keys: ['flowRate', 'totalWater'], all: 'No flow values: check the flow sensor signal wire on pin 27 and its supply.', one: '' },
  { keys: ['pressure'], all: 'No pressure value: check the pressure sensor on pin 34 and keep its signal below 3.3 V.', one: '' },
  { keys: ['turbidityVoltage'], all: 'No clarity value: check the turbidity sensor on pin 35 and keep its signal below 3.3 V.', one: '' },
  { keys: ['fireDetected'], all: 'No flame reading: check the flame sensor on pin 14.', one: '' },
];

/**
 * A plain hint per missing sensor value. Only given for a live board: with no board or an offline one there is nothing to compare,
 * and the hint would be a guess. It never supplies a value.
 */
export function sensorHints(reading: Reading | null, live: boolean): Partial<Record<SensorKey, string>> {
  const out: Partial<Record<SensorKey, string>> = {};
  if (!live || !reading) return out;
  for (const g of GROUPS) {
    const missing = g.keys.filter((k) => reading[k] === null);
    if (missing.length === 0) continue;
    const msg = missing.length === g.keys.length ? g.all : g.one;
    if (msg) for (const k of missing) out[k] = msg;
  }
  return out;
}
