export const MAX_ITEMS = 12;
export const IMG_PREFIX = 'data:image/jpeg;base64,';
export const IMG_MAX_CHARS = 110_000;
export const MAX_TITLE = 60;
export const MAX_CAPTION = 200;
export const MAX_LINK = 300;

export interface ShowcaseItem {
  id: string; title: string; caption: string; before: string; after: string; video: string;
  createdBy: string; createdByName: string; createdAt: number;
}

/**
 * A video link must be a plain https address (no sign-in details in it). Returns the cleaned address, '' for none, or null when it is not allowed.
 * The app never plays it inside itself: it is only shown as a link that opens in a new tab.
 */
export function cleanLink(v: string): string | null {
  const t = v.trim();
  if (!t) return '';
  if (t.length > MAX_LINK) return null;
  try {
    const u = new URL(t);
    if (u.protocol !== 'https:' || u.username || u.password || !u.hostname.includes('.')) return null;
    return u.href;
  } catch { return null; }
}

/** What is wrong with a new showcase entry, or '' if it is fine. */
export function checkShowcase(title: string, caption: string, before: string, after: string, video: string, count: number): string {
  const t = title.trim();
  if (!t) return 'Give it a title.';
  if (t.length > MAX_TITLE) return `Use at most ${MAX_TITLE} letters for the title.`;
  if (caption.trim().length > MAX_CAPTION) return `Use at most ${MAX_CAPTION} letters for the caption.`;
  if (!before.startsWith(IMG_PREFIX)) return 'Pick the "From this" picture.';
  if (!after.startsWith(IMG_PREFIX)) return 'Pick the "To this" picture.';
  if (cleanLink(video) === null) return 'The video link must start with https:// and be a plain web address.';
  if (count >= MAX_ITEMS) return `The Showcase holds at most ${MAX_ITEMS} entries. Remove one first.`;
  return '';
}
