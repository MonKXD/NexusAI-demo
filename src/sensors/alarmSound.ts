/**
 * Fire alarm tone made with the browser's audio engine (no sound files).
 * Browsers only allow sound after the person has touched the page once, so `unlock()` is called on any tap.
 * A phone that is asleep or has the app closed will NOT play this: a real fire alarm device is still needed.
 */
export interface Alarm {
  start: () => void;
  stop: () => void;
  /** True if the browser is currently blocking sound until the person taps. */
  blocked: () => boolean;
  unlock: () => void;
}

export function createAlarm(): Alarm {
  const AC = typeof window !== 'undefined' ? ((window as unknown as { AudioContext?: typeof AudioContext }).AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext) : undefined;
  let ctx: AudioContext | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;

  const ensure = () => (ctx ??= AC ? new AC() : null);
  const beep = () => {
    const c = ensure();
    if (!c || c.state !== 'running') return;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'square';
    o.frequency.value = 880;
    g.gain.setValueAtTime(0.0001, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.25, c.currentTime + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.4);
    o.connect(g).connect(c.destination);
    o.start();
    o.stop(c.currentTime + 0.45);
  };

  return {
    start() {
      if (timer || !ensure()) return;
      void ctx?.resume?.();
      beep();
      timer = setInterval(beep, 700);
    },
    stop() {
      if (timer) clearInterval(timer);
      timer = null;
    },
    blocked: () => !!ctx && ctx.state !== 'running',
    unlock() {
      const c = ensure();
      if (c && c.state !== 'running') void c.resume();
    },
  };
}
