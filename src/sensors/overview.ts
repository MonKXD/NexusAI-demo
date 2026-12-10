import { CLOUD_STALE_MS, parseReading } from './types';

export interface DeviceDoc {
  societyId: string;
  data: Record<string, unknown>;
  /** Server time the board's reading was stored, in ms. Null if the server has not stamped it yet. */
  receivedAt: number | null;
}

export interface SensorOverview {
  /** Devices whose last upload is recent enough to count as live. */
  live: number;
  /** Devices that reported before but are now stale. They are never counted as safe or as fire. */
  offline: number;
  /** Live devices that currently report fire = true. A stale or null reading never counts. */
  fire: number;
}

/** Super admin summary across societies. Pure so it can be tested without Firebase. */
export function summariseDevices(docs: DeviceDoc[], now: number): SensorOverview {
  const out: SensorOverview = { live: 0, offline: 0, fire: 0 };
  for (const d of docs) {
    const r = parseReading(d.data);
    if (!r || d.receivedAt === null) continue;
    if (now - d.receivedAt <= CLOUD_STALE_MS) {
      out.live += 1;
      if (r.fireDetected === true) out.fire += 1;
    } else {
      out.offline += 1;
    }
  }
  return out;
}
