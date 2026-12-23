/** Saves a file to this device through the browser's download. Nothing is uploaded. */
export function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** Burns a small label into the bottom-left of a PNG so a shared picture is never mistaken for a real photo. */
export async function addWatermark(blob: Blob, text: string): Promise<Blob> {
  const bmp = await createImageBitmap(blob);
  const c = document.createElement('canvas');
  c.width = bmp.width; c.height = bmp.height;
  const x = c.getContext('2d');
  if (!x) return blob;
  x.drawImage(bmp, 0, 0);
  const px = Math.max(12, Math.round(bmp.width / 70)), pad = Math.round(px * 0.6);
  x.font = `600 ${px}px system-ui, sans-serif`;
  const w = x.measureText(text).width;
  x.fillStyle = 'rgba(0,0,0,0.55)';
  x.fillRect(pad, bmp.height - px - pad * 3, w + pad * 2, px + pad * 2);
  x.fillStyle = '#ffffff'; x.textBaseline = 'top';
  x.fillText(text, pad * 2, bmp.height - px - pad * 2);
  bmp.close?.();
  return await new Promise<Blob>((ok) => c.toBlob((b) => ok(b ?? blob), 'image/png'));
}

/** True when this device can hand a picture file to its Share sheet. */
export function canShareFile(blob: Blob, name: string): boolean {
  try { return typeof navigator.share === 'function' && !!navigator.canShare?.({ files: [new File([blob], name, { type: 'image/png' })] }); } catch { return false; }
}
