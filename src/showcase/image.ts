import { fitSize } from '../amenities/types';
import { IMG_MAX_CHARS, IMG_PREFIX } from './types';

/**
 * Shrinks a picture picked on this device to a JPEG about 1000 px wide that fits in a Showcase entry.
 * Tries lower quality until it is small enough. Throws a plain message if it cannot.
 */
export async function photoToShowcase(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Pick an image file (PNG or JPEG).');
  const bmp = await createImageBitmap(file).catch(() => { throw new Error('That image could not be read. Try another one.'); });
  const { w, h } = fitSize(bmp.width, bmp.height, 1000);
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This device cannot prepare pictures.');
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h); // a PNG with see-through parts gets a white back
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  for (const q of [0.8, 0.65, 0.5, 0.35, 0.25]) {
    const url = canvas.toDataURL('image/jpeg', q);
    if (url.startsWith(IMG_PREFIX) && url.length <= IMG_MAX_CHARS) return url;
  }
  throw new Error('That picture is too detailed to shrink enough. Try a simpler one.');
}
