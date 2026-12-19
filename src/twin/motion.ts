// Pure movement maths for the 3D view's decoration (cars, people, birds, clouds, fountain).
// None of this is real data. It only makes the picture feel lived in.
export type Pt = [number, number];

/** Total length of a closed loop of points. */
export function loopLength(path: Pt[]): number {
  let n = 0;
  for (let i = 0; i < path.length; i++) { const a = path[i], b = path[(i + 1) % path.length]; n += Math.hypot(b[0] - a[0], b[1] - a[1]); }
  return n;
}

/** Position and heading (radians, 0 = towards +x) at a distance along a closed loop. Wraps round. */
export function onLoop(path: Pt[], dist: number): { x: number; z: number; heading: number } {
  const total = loopLength(path);
  let d = ((dist % total) + total) % total;
  for (let i = 0; i < path.length; i++) {
    const a = path[i], b = path[(i + 1) % path.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (d <= len) { const k = len ? d / len : 0; return { x: a[0] + (b[0] - a[0]) * k, z: a[1] + (b[1] - a[1]) * k, heading: Math.atan2(-(b[1] - a[1]), b[0] - a[0]) }; }
    d -= len;
  }
  return { x: path[0][0], z: path[0][1], heading: 0 };
}

/** Walk to the end of a line and back. Returns the fraction along it (0..1) and whether heading back. */
export function pingPong(length: number, dist: number): { k: number; back: boolean } {
  const span = length * 2, d = ((dist % span) + span) % span;
  return d <= length ? { k: length ? d / length : 0, back: false } : { k: length ? (span - d) / length : 0, back: true };
}

/** One water drop of the fountain: where it is at time t (seconds), rising and falling in an arc. */
export function drop(t: number, phase: number, reach: number, rise: number, period = 1.5): { r: number; y: number } {
  const k = (((t / period) + phase) % 1 + 1) % 1; // 0..1 through one arc
  return { r: reach * k, y: rise * 4 * k * (1 - k) };
}

/** Movement is off in Light mode and for people who ask their device for less motion. */
export function motionAllowed(light: boolean, reducedMotion: boolean): boolean { return !light && !reducedMotion; }
