// Simple motion watch: compare small grey copies of the picture once a second. This is NOT AI and cannot tell a person from
// a shadow, a light change or wind in a tree. It only works while the camera is open on a screen.

export type Sensitivity = 'low' | 'medium' | 'high';
/** Share of the picture that must change. High reacts to small movement, low only to big movement. */
export const THRESHOLDS: Record<Sensitivity, number> = { high: 0.01, medium: 0.03, low: 0.08 };
export const SENSITIVITY_TEXT: Record<Sensitivity, string> = { high: 'High (small movement)', medium: 'Medium', low: 'Low (big movement only)' };
/** How different (0 to 255) one grey pixel must be to count as changed. */
export const PIXEL_DELTA = 25;
export const SAMPLE_W = 64;
export const SAMPLE_H = 48;
export const SAMPLE_MS = 1000;
/** Motion must show in this many pictures in a row, so one noisy frame does not count. */
export const HITS_NEEDED = 2;
/** After one alert, wait this long before the next. */
export const COOLDOWN_MS = 60_000;

/** Grey value of every pixel from RGBA data. */
export function lumaOf(rgba: Uint8ClampedArray | Uint8Array): Uint8Array {
  const out = new Uint8Array(Math.floor(rgba.length / 4));
  for (let i = 0; i < out.length; i++) out[i] = Math.round(0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2]);
  return out;
}

/** The share (0 to 1) of pixels that changed by more than `delta`. Different sizes cannot be compared: 0. */
export function changedFraction(a: Uint8Array, b: Uint8Array, delta = PIXEL_DELTA): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let n = 0;
  for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > delta) n++;
  return n / a.length;
}

export class MotionDetector {
  private prev: Uint8Array | null = null;
  private hits = 0;
  private lastAlert = -Infinity;
  constructor(public sensitivity: Sensitivity = 'medium') {}
  /** Feed one picture. Returns the change score and whether to raise an alert now. */
  push(luma: Uint8Array, now: number): { score: number; alert: boolean } {
    const score = this.prev ? changedFraction(this.prev, luma) : 0;
    this.prev = luma;
    this.hits = score >= THRESHOLDS[this.sensitivity] ? this.hits + 1 : 0;
    if (this.hits >= HITS_NEEDED && now - this.lastAlert >= COOLDOWN_MS) { this.lastAlert = now; this.hits = 0; return { score, alert: true }; }
    return { score, alert: false };
  }
  reset() { this.prev = null; this.hits = 0; }
}
