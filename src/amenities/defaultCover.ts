// Default covers: AI-generated sample images shipped with the app (src/assets/covers/<kind>.jpg).
// They are shown only until the admin uploads a real photo, and are always labelled as AI-generated.
const files = import.meta.glob('../assets/covers/*.jpg', { eager: true, import: 'default' }) as Record<string, string>;
const byKind = new Map(Object.entries(files).map(([path, url]) => [path.replace(/^.*\//, '').replace(/\.jpg$/, ''), url]));

export type CoverKind = 'clubhouse' | 'pool' | 'gym' | 'tennis' | 'hall' | 'lounge';

/** Which sample image fits an amenity name. Unknown names get the general lounge image. */
export function coverKind(name: string): CoverKind {
  const n = name.toLowerCase();
  if (/(pool|swim)/.test(n)) return 'pool';
  if (/(gym|fitness|workout)/.test(n)) return 'gym';
  if (/(tennis|badminton|court|squash)/.test(n)) return 'tennis';
  if (/(hall|banquet|party|function)/.test(n)) return 'hall';
  if (/(club)/.test(n)) return 'clubhouse';
  return 'lounge';
}

/** The sample image for an amenity: its own kind, else the general lounge image, else null (plain placeholder). */
export function defaultCoverFor(name: string): string | null {
  return byKind.get(coverKind(name)) ?? byKind.get('lounge') ?? null;
}
