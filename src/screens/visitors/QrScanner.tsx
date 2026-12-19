import { useT } from '../../i18n/I18nProvider';
import { useEffect, useRef, useState } from 'react';

/** Camera QR scanner. Starts only after a tap (browsers and phones ask for camera permission then). */
export function QrScanner({ onCode }: { onCode: (text: string) => void }) {
  const tr = useT();
  const video = useRef<HTMLVideoElement>(null);
  const [on, setOn] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!on) return;
    let stream: MediaStream | null = null;
    let timer = 0;
    let stopped = false;
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('no camera api');
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
        if (stopped) { stream.getTracks().forEach((t) => t.stop()); return; }
        const v = video.current!;
        v.srcObject = stream;
        await v.play();
        const { default: jsQR } = await import('jsqr');
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
        timer = window.setInterval(() => {
          if (!v.videoWidth) return;
          canvas.width = v.videoWidth; canvas.height = v.videoHeight;
          ctx.drawImage(v, 0, 0);
          const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const hit = jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' });
          if (hit?.data) { setOn(false); onCode(hit.data); }
        }, 250);
      } catch {
        setError(tr('The camera could not start. Allow camera access, or type the pass code below.'));
        setOn(false);
      }
    })();
    return () => { stopped = true; window.clearInterval(timer); stream?.getTracks().forEach((t) => t.stop()); };
  }, [on]);
  return (
    <div className="stack">
      {on ? <video ref={video} className="scan-video" playsInline muted aria-label={tr('Camera view for scanning a visitor pass')} /> : null}
      <button type="button" className="btn" onClick={() => { setError(''); setOn((v) => !v); }}>{on ? tr('Stop camera') : tr('Scan pass with camera')}</button>
      {error && <p role="alert" className="form-error">{error}</p>}
    </div>
  );
}
