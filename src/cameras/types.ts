// Camera feeds (Phase 10a). A phone shares live video straight to the watching phone or laptop (WebRTC).
// Nothing is recorded or stored. Only the connection set-up messages pass through the database and they are deleted afterwards.

export interface Camera { id: string; name: string; location: string; cameraUid: string; pairCode: string; lastSeen: number | null }

/** The camera phone says "still here" this often while it shares. */
export const HEARTBEAT_MS = 2 * 60_000;
/** A camera counts as online while its last sign of life is newer than this (two missed beats). */
export const ONLINE_MS = 5 * 60_000;
/** The dashboard connects this many cameras at once by itself; the rest wait for a tap. */
export const MAX_TILES = 6;

/** Online needs a paired phone and a recent sign of life. Anything else is offline: never guessed. */
export const cameraOnline = (c: Pick<Camera, 'cameraUid' | 'lastSeen'>, now: number) => c.cameraUid !== '' && c.lastSeen !== null && now - c.lastSeen <= ONLINE_MS;
/** Paired cameras that were sending and went quiet. A camera that was stopped on purpose (no time) or never started is left out. */
export const quietCameras = (cams: Camera[], now: number) => cams.filter((c) => c.cameraUid !== '' && c.lastSeen !== null && now - c.lastSeen > ONLINE_MS);

/** A pairing code lasts 8 minutes (the rules allow up to 11, which leaves room for a clock that is a little off). */
export const PAIR_MINUTES = 8;
/** At most this many people watch one camera at the same time, so a phone is not overloaded. */
export const MAX_VIEWERS = 3;
/** A call that nobody answered within this time is treated as left behind. */
export const STALE_CALL_MS = 2 * 60_000;
/** The viewer gives up when the camera has not answered in this time. */
export const ANSWER_WAIT_MS = 20_000;

/** Public STUN server, used only to find the phone's public address. There is no relay (TURN), so a strict network can block the video. */
export const ICE_SERVERS: RTCIceServer[] = [{ urls: 'stun:stun.l.google.com:19302' }];

export const isCode = (v: string) => /^\d{6}$/.test(v);
export const cleanCode = (v: string) => v.replace(/\D/g, '').slice(0, 6);

/** Six random digits (leading zeros kept). */
export function newCode(random: (a: Uint32Array<ArrayBuffer>) => Uint32Array = (a) => { crypto.getRandomValues(a); return a; }): string {
  // Reject values that would make some digits more likely than others.
  const limit = 4_294_967_296 - (4_294_967_296 % 1_000_000);
  for (;;) {
    const n = random(new Uint32Array(new ArrayBuffer(4)))[0];
    if (n < limit) return String(n % 1_000_000).padStart(6, '0');
  }
}

export const isStale = (createdAtMs: number | null, now: number) => createdAtMs !== null && now - createdAtMs > STALE_CALL_MS;

export interface Description { type: 'offer' | 'answer'; sdp: string }
export const toDescription = (d: RTCSessionDescriptionInit | RTCSessionDescription): Description => ({ type: d.type as 'offer' | 'answer', sdp: d.sdp ?? '' });

/** One notice for all quiet cameras (like the board notice). Null when none. */
export function offlineCameraAlert(cams: Camera[], now: number): { kind: 'cameraOffline'; type: 'cameraAlert'; title: string; body: string } | null {
  const quiet = quietCameras(cams, now);
  if (!quiet.length) return null;
  const names = quiet.map((c) => `${c.name || 'Unnamed camera'} (${Math.round((now - (c.lastSeen as number)) / 60_000)} min)`).join(', ');
  return { kind: 'cameraOffline', type: 'cameraAlert', title: quiet.length === 1 ? 'A camera is offline' : `${quiet.length} cameras are offline`, body: `No sign of life for more than ${ONLINE_MS / 60_000} minutes: ${names}.` };
}
