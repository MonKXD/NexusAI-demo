import { fitSize } from '../amenities/types';

export const MAX_UPLOAD_BYTES = 12 * 1024 * 1024;
export const STORE_PREFIX = 'data:image/jpeg;base64,';
export const STORE_MAX_CHARS = 110_000;
export const AI_MAX_WIDTH = 1600;
export const AI_MAX_CHARS = 1_500_000;
export const MAX_PDF_PAGE = 200;
export type Kind = 'image' | 'pdf';

export const kindOf = (f: { type: string; name: string }): Kind | null => {
  if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) return 'pdf';
  if (f.type === 'image/png' || f.type === 'image/jpeg') return 'image';
  return null;
};
export const checkUpload = (f: { type: string; name: string; size: number }): string | null => {
  if (!kindOf(f)) return 'Pick a PNG or JPEG picture, or a PDF.';
  if (f.size > MAX_UPLOAD_BYTES) return 'That file is bigger than 12 MB. Try a smaller one.';
  if (f.size === 0) return 'That file is empty.';
  return null;
};

export interface Prepared { ai: string; store: string; aspect: number; width: number; height: number }
type Drawable = { source: CanvasImageSource; width: number; height: number; close?: () => void };

let pdfLib: Promise<typeof import('pdfjs-dist')> | null = null;
async function pdfjs() {
  pdfLib ??= (async () => {
    const lib = await import('pdfjs-dist');
    const worker = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
    lib.GlobalWorkerOptions.workerSrc = worker;
    return lib;
  })();
  return pdfLib;
}

/** How many pages a PDF has (so the admin can choose one). Rendered here in the browser; nothing is uploaded. */
export async function pdfPages(file: File): Promise<number> {
  const lib = await pdfjs();
  const task = lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  const doc = await task.promise.catch(() => { throw new Error('That PDF could not be read. Try another file.'); });
  const n = doc.numPages; void task.destroy();
  return Math.min(n, MAX_PDF_PAGE);
}

async function draw(file: File, page: number): Promise<Drawable> {
  if (kindOf(file) === 'pdf') {
    const lib = await pdfjs();
    const task = lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
    const doc = await task.promise.catch(() => { throw new Error('That PDF could not be read. Try another file.'); });
    try {
      const pg = await doc.getPage(Math.min(Math.max(1, page), doc.numPages));
      const base = pg.getViewport({ scale: 1 });
      const viewport = pg.getViewport({ scale: Math.min(4, AI_MAX_WIDTH / base.width) });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(viewport.width)); canvas.height = Math.max(1, Math.round(viewport.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('This device cannot prepare pictures.');
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
      await pg.render({ canvasContext: ctx, canvas, viewport }).promise;
      return { source: canvas, width: canvas.width, height: canvas.height };
    } finally { void task.destroy(); }
  }
  const bmp = await createImageBitmap(file).catch(() => { throw new Error('That picture could not be read. Try another one.'); });
  return { source: bmp, width: bmp.width, height: bmp.height, close: () => bmp.close() };
}

function toJpeg(src: Drawable, maxW: number, maxChars: number, qualities: number[], prefix: boolean): string {
  const { w, h } = fitSize(src.width, src.height, maxW);
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This device cannot prepare pictures.');
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h); // transparent PNGs become white, so black lines stay visible to the reader
  ctx.drawImage(src.source, 0, 0, w, h);
  for (const q of qualities) {
    const url = canvas.toDataURL('image/jpeg', q);
    if (url.startsWith(STORE_PREFIX) && url.length <= maxChars + STORE_PREFIX.length) return prefix ? url : url.slice(STORE_PREFIX.length);
  }
  throw new Error('That picture is too detailed to shrink enough. Try a simpler one.');
}

/** Two small copies of the picked picture (or PDF page): a sharper one for the reader (never stored) and a small one kept with the plan. */
export async function preparePlan(file: File, page = 1): Promise<Prepared> {
  const bad = checkUpload(file);
  if (bad) throw new Error(bad);
  const src = await draw(file, page);
  try {
    return {
      ai: toJpeg(src, AI_MAX_WIDTH, AI_MAX_CHARS, [0.85, 0.7, 0.55], false),
      store: toJpeg(src, 1000, STORE_MAX_CHARS, [0.7, 0.55, 0.4, 0.3, 0.2], true),
      aspect: src.height / src.width, width: src.width, height: src.height,
    };
  } finally { src.close?.(); }
}
