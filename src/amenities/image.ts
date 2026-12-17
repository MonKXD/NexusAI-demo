import { COVER_MAX_CHARS, COVER_PREFIX, fitSize } from './types';

/**
 * Shrinks a photo picked on the device to a small JPEG (about 800 px wide) that fits in the amenity record.
 * Tries lower quality until it is small enough. Throws a plain message if it cannot.
 */
export async function photoToCover(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Pick an image file (JPEG or PNG).');
  const bmp = await createImageBitmap(file).catch(() => { throw new Error('That image could not be read. Try another photo.'); });
  const { w, h } = fitSize(bmp.width, bmp.height, 800);
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This device cannot prepare photos.');
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  for (const q of [0.75, 0.6, 0.45, 0.3]) {
    const url = canvas.toDataURL('image/jpeg', q);
    if (url.startsWith(COVER_PREFIX) && url.length <= COVER_MAX_CHARS) return url;
  }
  throw new Error('That photo is too detailed to shrink enough. Try a simpler photo.');
}
