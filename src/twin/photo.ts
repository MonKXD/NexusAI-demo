/** Photo mode and fly-through recording: the pure parts (camera views, paths, picture sizes, file names). */

export type Vec = [number, number, number];
/** One camera position and the point it looks at. */
export interface View { pos: Vec; target: Vec }
export interface CamPath { id: string; name: string; points: View[]; seconds: number }

export const MIN_POINTS = 2;
export const MAX_POINTS = 12;
export const MAX_PATHS = 10;
export const MAX_NAME = 40;
export const MIN_SECONDS = 4;
export const MAX_SECONDS = 40;

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e5;
const vec = (v: unknown): v is Vec => Array.isArray(v) && v.length === 3 && v.every(num);
const view = (v: unknown): v is View => !!v && typeof v === 'object' && vec((v as View).pos) && vec((v as View).target);

/** Catmull-Rom between p1 and p2: smooth through every point, no overshoot at the ends (the end points repeat). */
const cr = (p0: number, p1: number, p2: number, p3: number, t: number) =>
  0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);

/** The camera at k (0 to 1) along a path, easing in and out. k = 0 is the first point, k = 1 the last. */
export function samplePath(points: View[], k: number): View {
  const n = points.length;
  if (n === 0) return { pos: [0, 0, 0], target: [0, 0, 0] };
  if (n === 1) return points[0];
  const c = Math.min(1, Math.max(0, k));
  const e = c * c * (3 - 2 * c);
  const u = e * (n - 1), i = Math.min(Math.floor(u), n - 2), t = u - i;
  const a = points[Math.max(i - 1, 0)], b = points[i], d = points[i + 1], z = points[Math.min(i + 2, n - 1)];
  const at = (f: 'pos' | 'target'): Vec => [0, 1, 2].map((j) => cr(a[f][j], b[f][j], d[f][j], z[f][j], t)) as Vec;
  return { pos: at('pos'), target: at('target') };
}

/** The built-in path "Tower top to front": from high above and behind, down to the resting view, then to street level in front. */
export function builtInPath(restPos: Vec, center: Vec): CamPath {
  const dx = restPos[0] - center[0], dy = restPos[1] - center[1], dz = restPos[2] - center[2];
  const D = Math.max(8, Math.hypot(dx, dy, dz));
  return {
    id: 'builtin',
    name: 'Tower top to front',
    seconds: 8,
    points: [
      { pos: [center[0] - D * 0.5, center[1] + D * 1.05, center[2] - D * 0.35], target: [center[0], center[1], center[2]] },
      { pos: [restPos[0], restPos[1], restPos[2]], target: [center[0], center[1], center[2]] },
      { pos: [center[0], Math.max(2, center[1] * 0.35), center[2] + D * 0.7], target: [center[0], center[1] * 0.85, center[2]] },
    ],
  };
}

export type SizeChoice = '1x' | '2x' | 'max';
export const SIZE_LABEL: Record<SizeChoice, string> = { '1x': 'Screen size (1x)', '2x': 'Sharp (2x)', max: 'Largest (up to 4096 px wide)' };

/**
 * The picture size for a screen of cw by ch pixels: 1x, 2x or the largest allowed. `limit` is the biggest side this device can draw
 * (never above 4096). The shape of the screen is kept. `capped` says the wish was cut down.
 */
export function photoSize(choice: SizeChoice, cw: number, ch: number, limit: number): { w: number; h: number; capped: boolean } {
  const lim = Math.max(256, Math.min(4096, Math.floor(limit)));
  const W = Math.max(1, Math.round(cw)), H = Math.max(1, Math.round(ch));
  const factor = (choice === '1x' ? W : choice === '2x' ? W * 2 : 4096) / W;
  let w = Math.round(W * factor), h = Math.round(H * factor);
  const long = Math.max(w, h);
  if (long <= lim) return { w: Math.max(1, w), h: Math.max(1, h), capped: false };
  const s = lim / long;
  w = Math.round(w * s); h = Math.round(h * s);
  return { w: Math.max(1, w), h: Math.max(1, h), capped: true };
}

const pad = (n: number) => String(n).padStart(2, '0');
const stamp = (d: Date) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
/** A safe file name such as nexus-3d-20300102-140500.png */
export const photoName = (d: Date) => `nexus-3d-${stamp(d)}.png`;
export const videoName = (d: Date, ext: 'webm' | 'mp4') => `nexus-flythrough-${stamp(d)}.${ext}`;

/** The video types to try, in order: WebM first, then MP4 for browsers (such as Safari) that only make that. */
export const VIDEO_TYPES: { mime: string; ext: 'webm' | 'mp4' }[] = [
  { mime: 'video/webm;codecs=vp9', ext: 'webm' }, { mime: 'video/webm;codecs=vp8', ext: 'webm' }, { mime: 'video/webm', ext: 'webm' },
  { mime: 'video/mp4;codecs=avc1', ext: 'mp4' }, { mime: 'video/mp4', ext: 'mp4' },
];

// ---- paths saved on this device (nothing is uploaded) ----
export const PATHS_KEY = 'nexus.twin.paths';

/** Reads saved paths from text, dropping anything that is not a valid path. Never throws. */
export function parsePaths(raw: string | null | undefined): CamPath[] {
  if (!raw) return [];
  let data: unknown;
  try { data = JSON.parse(raw); } catch { return []; }
  if (!Array.isArray(data)) return [];
  const out: CamPath[] = [];
  for (const p of data) {
    if (!p || typeof p !== 'object') continue;
    const { id, name, points, seconds } = p as CamPath;
    if (typeof id !== 'string' || !id || typeof name !== 'string' || !name.trim() || !Array.isArray(points) || points.length < MIN_POINTS || points.length > MAX_POINTS || !points.every(view)) continue;
    out.push({ id, name: name.trim().slice(0, MAX_NAME), points, seconds: num(seconds) ? Math.min(MAX_SECONDS, Math.max(MIN_SECONDS, seconds)) : 8 });
    if (out.length >= MAX_PATHS) break;
  }
  return out;
}

/** What is wrong with a new path, or '' if it is fine. */
export function checkPath(name: string, points: View[], existing: CamPath[]): string {
  const n = name.trim();
  if (!n) return 'Give the path a name.';
  if (n.length > MAX_NAME) return `Use at most ${MAX_NAME} letters for the name.`;
  if (points.length < MIN_POINTS) return 'Add at least 2 camera points.';
  if (points.length > MAX_POINTS) return `Use at most ${MAX_POINTS} camera points.`;
  if (existing.length >= MAX_PATHS) return `This device keeps at most ${MAX_PATHS} paths. Delete one first.`;
  if (existing.some((p) => p.name.toLowerCase() === n.toLowerCase())) return 'A path with that name already exists.';
  return '';
}

export function addPath(existing: CamPath[], name: string, points: View[], seconds: number, id: string): CamPath[] {
  return [...existing, { id, name: name.trim(), points, seconds: Math.min(MAX_SECONDS, Math.max(MIN_SECONDS, seconds)) }];
}
