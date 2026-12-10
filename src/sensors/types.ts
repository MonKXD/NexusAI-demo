// The sensor data format is fixed in docs/SENSORS.md. null means "no valid reading": never replace it with a default.
export interface Reading {
  deviceId: string;
  uptimeMs: number;
  demo: boolean;
  voltage: number | null;
  current: number | null;
  power: number | null;
  energy: number | null;
  flowRate: number | null;
  totalWater: number | null;
  pressure: number | null;
  tankLevel: number | null;
  turbidityVoltage: number | null;
  fireDetected: boolean | null;
}

export const NUMBER_FIELDS = [
  'voltage', 'current', 'power', 'energy', 'flowRate', 'totalWater', 'pressure', 'tankLevel', 'turbidityVoltage',
] as const;

/** Reads a device payload. Anything that is not a clean number becomes null; a payload with no usable uptime is refused. */
export function parseReading(raw: unknown): Reading | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.uptimeMs !== 'number' || !Number.isFinite(r.uptimeMs) || r.uptimeMs < 0) return null; // freshness cannot be judged
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  return {
    deviceId: typeof r.deviceId === 'string' && r.deviceId ? r.deviceId : 'unknown',
    uptimeMs: r.uptimeMs,
    demo: r.demo === true,
    voltage: num(r.voltage),
    current: num(r.current),
    power: num(r.power),
    energy: num(r.energy),
    flowRate: num(r.flowRate),
    totalWater: num(r.totalWater),
    pressure: num(r.pressure),
    tankLevel: num(r.tankLevel),
    turbidityVoltage: num(r.turbidityVoltage),
    fireDetected: typeof r.fireDetected === 'boolean' ? r.fireDetected : null,
  };
}

/** A reading plus when this app last saw it make progress. */
export interface Sample {
  reading: Reading;
  /** Our clock, in ms: when uptimeMs last changed (or, for the first cloud reading, when the server stamped it). */
  progressedAt: number;
}

/** Local Wi-Fi is polled every 2.5 s, so 10 s without progress means offline (docs/SENSORS.md). */
export const LOCAL_STALE_MS = 10_000;
/** The cloud copy is uploaded every 15 s to stay inside the free plan, so it is offline after 45 s. */
export const CLOUD_STALE_MS = 45_000;
export const LOCAL_POLL_MS = 2_500;

/**
 * A repeated reading with the same uptimeMs is not new data (the device or the link is stuck),
 * so it does not refresh the clock. A changed uptimeMs (including a reboot) does.
 */
export function nextSample(prev: Sample | null, reading: Reading, now: number, serverTime?: number | null): Sample {
  if (!prev) return { reading, progressedAt: serverTime ?? now };
  const moved = reading.uptimeMs !== prev.reading.uptimeMs || reading.deviceId !== prev.reading.deviceId;
  return { reading, progressedAt: moved ? (serverTime ?? now) : prev.progressedAt };
}

export type Freshness = 'none' | 'live' | 'offline';
export const freshness = (s: Sample | null, now: number, staleMs: number): Freshness =>
  !s ? 'none' : now - s.progressedAt <= staleMs ? 'live' : 'offline';

export type Source = 'local' | 'cloud';
export interface Current {
  state: Freshness;
  /** Only set while live. Stale values are never exposed as if they were current. */
  reading: Reading | null;
  source: Source | null;
  /** When data was last seen to move, even if it is now stale. */
  lastSeen: number | null;
}

/** Picks the freshest live source. If none is live but one was seen, the state is "offline". */
export function chooseCurrent(local: Sample | null, cloud: Sample | null, now: number): Current {
  const l = freshness(local, now, LOCAL_STALE_MS);
  const c = freshness(cloud, now, CLOUD_STALE_MS);
  const liveOnes: [Source, Sample][] = [];
  if (l === 'live' && local) liveOnes.push(['local', local]);
  if (c === 'live' && cloud) liveOnes.push(['cloud', cloud]);
  if (liveOnes.length) {
    liveOnes.sort((a, b) => b[1].progressedAt - a[1].progressedAt);
    const [source, s] = liveOnes[0];
    return { state: 'live', reading: s.reading, source, lastSeen: s.progressedAt };
  }
  const seen = [local, cloud].filter((s): s is Sample => !!s).map((s) => s.progressedAt);
  if (seen.length) return { state: 'offline', reading: null, source: null, lastSeen: Math.max(...seen) };
  return { state: 'none', reading: null, source: null, lastSeen: null };
}

// ---- Display helpers: one place that decides what text the person sees ----
export const fmt = (v: number | null | undefined, digits = 1, unit = '') =>
  v === null || v === undefined ? '--' : `${Number(v.toFixed(digits))}${unit ? ` ${unit}` : ''}`;

export type FireView = { label: string; aria: string; tone: 'alarm' | 'ok' | 'none' | 'offline' };
export function fireView(c: Current): FireView {
  if (c.state === 'offline') return { label: 'Sensor offline', aria: 'Fire: sensor offline', tone: 'offline' };
  const f = c.reading?.fireDetected;
  if (f === true) return { label: 'FIRE DETECTED', aria: 'Fire: detected', tone: 'alarm' };
  // "No fire detected" is only ever shown for a current reading that explicitly says false.
  if (f === false) return { label: 'No fire detected', aria: 'Fire: none detected', tone: 'ok' };
  return { label: '--', aria: 'Fire: no reading', tone: 'none' };
}

/** Value text for one metric card. Offline beats everything, so stale numbers never look current. */
export function metricText(c: Current, pick: (r: Reading) => number | null, digits: number, unit: string, noun: string) {
  if (c.state === 'offline') return { text: 'Sensor offline', aria: `${noun}: sensor offline` };
  const v = c.reading ? pick(c.reading) : null;
  const text = fmt(v, digits, unit);
  return { text, aria: v === null ? `${noun}: no reading` : `${noun}: ${text}` };
}
