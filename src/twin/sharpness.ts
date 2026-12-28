/** Slower than this between frames (about 28 a second) and walking feels jerky. */
const SMOOTH_MS = 36;
const LEAST = 0.75;

/**
 * How many pixels per point to draw while a person moves. A picture's cost grows with its pixels, so a device that cannot keep up
 * gets fewer of them; the full picture comes back as soon as the person stands still. It never goes up during a visit, which would
 * make the picture flicker between two settings.
 */
export function movingRatio(now: number, gaps: number[]): number {
  const s = gaps.filter((g) => g > 0 && g < 2000).sort((a, b) => a - b); // a longer gap is a hidden tab, not a slow frame
  if (!s.length) return now;
  const mid = s[Math.floor((s.length - 1) / 2)];
  if (mid <= SMOOTH_MS) return now;
  return Math.min(now, Math.max(LEAST, Math.round(now * Math.sqrt(SMOOTH_MS / mid) * 0.95 * 20) / 20));
}
