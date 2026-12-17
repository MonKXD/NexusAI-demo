const pad = (n: number) => String(n).padStart(2, '0');

/** A safe file name such as camera-main-gate-20300102-140500.png */
export function snapshotName(cameraName: string, d: Date): string {
  const slug = cameraName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'camera';
  return `camera-${slug}-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}.png`;
}

/** Saves the picture on the screen right now to this device. Nothing is uploaded. Returns false when there is no picture yet. */
export function saveSnapshot(video: HTMLVideoElement, cameraName: string): boolean {
  if (!video.videoWidth || !video.videoHeight) return false;
  const c = document.createElement('canvas');
  c.width = video.videoWidth; c.height = video.videoHeight;
  c.getContext('2d')?.drawImage(video, 0, 0);
  c.toBlob((b) => {
    if (!b) return;
    const url = URL.createObjectURL(b);
    const a = document.createElement('a');
    a.href = url; a.download = snapshotName(cameraName, new Date());
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, 'image/png');
  return true;
}
