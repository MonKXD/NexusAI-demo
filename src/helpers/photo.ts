/** Phase 30: a small face photo for a helper's pass. Kept as a tiny JPEG in its own record, matched to firestore.rules. */
export const PHOTO_PREFIX = 'data:image/jpeg;base64,';
export const PHOTO_MAX_CHARS = 40_000;
export const PHOTO_SIDE = 240;
export const isHelperPhoto = (v: unknown): v is string => typeof v === 'string' && v.startsWith(PHOTO_PREFIX) && v.length <= PHOTO_MAX_CHARS && /^[A-Za-z0-9+/=]+$/.test(v.slice(PHOTO_PREFIX.length));

/** The centred square to cut from a w x h picture, and the size to draw it at (never larger than the picture itself). */
export function squareCrop(w: number, h: number, max = PHOTO_SIDE): { sx: number; sy: number; side: number; out: number } {
  if (!(w > 0) || !(h > 0)) return { sx: 0, sy: 0, side: 0, out: 0 };
  const side = Math.min(w, h);
  return { sx: Math.floor((w - side) / 2), sy: Math.floor((h - side) / 2), side, out: Math.max(1, Math.min(max, side)) };
}

/** Shrinks a picked or taken photo to a small square JPEG. Throws a plain message if it cannot. */
export async function photoToHelper(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Pick an image file (JPEG or PNG).');
  const bmp = await createImageBitmap(file).catch(() => { throw new Error('That image could not be read. Try another photo.'); });
  const c = squareCrop(bmp.width, bmp.height);
  const canvas = document.createElement('canvas');
  canvas.width = c.out; canvas.height = c.out;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This device cannot prepare photos.');
  ctx.drawImage(bmp, c.sx, c.sy, c.side, c.side, 0, 0, c.out, c.out);
  bmp.close();
  for (const q of [0.8, 0.65, 0.5, 0.35]) {
    const url = canvas.toDataURL('image/jpeg', q);
    if (isHelperPhoto(url)) return url;
  }
  throw new Error('That photo is too detailed to shrink enough. Try a simpler photo.');
}
