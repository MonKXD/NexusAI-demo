import { addDoc, collection, deleteDoc, doc, getDoc, getDocs, onSnapshot, serverTimestamp, setDoc, Timestamp, updateDoc, writeBatch, type Unsubscribe } from 'firebase/firestore';
import type { Profile } from '../auth/types';
import { commitOfflineSafe } from '../data/service';
import { getFirebase } from '../firebase/config';
import { ANSWER_WAIT_MS, HEARTBEAT_MS, ICE_SERVERS, MAX_VIEWERS, PAIR_MINUTES, cleanCode, isCode, isStale, newCode, toDescription, type Camera } from './types';

const base = (me: Profile) => ['societies', me.societyId] as const;
const camsCol = (me: Profile) => collection(getFirebase().db, ...base(me), 'cameras');
const camDoc = (me: Profile, id: string) => doc(getFirebase().db, ...base(me), 'cameras', id);
const pairDoc = (me: Profile, code: string) => doc(getFirebase().db, ...base(me), 'cameraPairing', code);
const toCamera = (id: string, d: Record<string, unknown>): Camera => ({ id, name: String(d.name ?? ''), location: String(d.location ?? ''), cameraUid: String(d.cameraUid ?? ''), pairCode: String(d.pairCode ?? ''), lastSeen: d.lastSeen instanceof Timestamp ? d.lastSeen.toMillis() : null });

export function watchCameras(me: Profile, cb: (l: Camera[]) => void, onError: (e: Error) => void) {
  return onSnapshot(camsCol(me), (s) => cb(s.docs.map((d) => toCamera(d.id, d.data())).sort((a, b) => a.name.localeCompare(b.name))), onError);
}
export function watchMyCamera(me: Profile, id: string, cb: (c: Camera | null) => void, onError: (e: Error) => void) {
  return onSnapshot(camDoc(me, id), (s) => cb(s.exists() ? toCamera(s.id, s.data()) : null), onError);
}

export async function createCamera(me: Profile, name: string, location: string) {
  const batch = writeBatch(getFirebase().db);
  batch.set(doc(camsCol(me)), { name: name.trim(), location: location.trim(), cameraUid: '', pairCode: '', createdBy: me.uid, createdAt: serverTimestamp() });
  await commitOfflineSafe(batch, 'The camera could not be added');
}

/** Makes a new 6-digit code for a camera (replacing an older one) and returns it. Needs a connection. */
export async function issuePairing(me: Profile, cam: Camera): Promise<string> {
  const { db } = getFirebase();
  for (let attempt = 0; attempt < 4; attempt++) {
    const code = newCode();
    const batch = writeBatch(db);
    batch.update(camDoc(me, cam.id), { pairCode: code });
    batch.set(pairDoc(me, code), { cameraId: cam.id, expires: Timestamp.fromMillis(Date.now() + PAIR_MINUTES * 60_000), used: false, claimedBy: '', createdBy: me.uid });
    if (cam.pairCode && cam.pairCode !== code) batch.delete(pairDoc(me, cam.pairCode));
    try { await batch.commit(); return code; } catch (e) {
      if ((e as { code?: string }).code !== 'permission-denied') throw e; // a clash with an existing code looks like this: try another
    }
  }
  throw new Error('Could not make a code. Try again.');
}

export async function unpairCamera(me: Profile, cam: Camera) {
  const batch = writeBatch(getFirebase().db);
  batch.update(camDoc(me, cam.id), { cameraUid: '', pairCode: '', lastSeen: null });
  if (cam.pairCode) batch.delete(pairDoc(me, cam.pairCode));
  await commitOfflineSafe(batch, 'The camera could not be unpaired');
}
export async function removeCamera(me: Profile, cam: Camera) {
  const batch = writeBatch(getFirebase().db);
  batch.delete(camDoc(me, cam.id));
  if (cam.pairCode) batch.delete(pairDoc(me, cam.pairCode));
  await commitOfflineSafe(batch, 'The camera could not be removed');
}

export class PairingError extends Error {}
const withTimeout = <T,>(p: Promise<T>, ms: number, text: string) => Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new PairingError(text)), ms))]);

/** Uses a pairing code on this phone. Returns the camera id. Needs a connection. */
export async function claimCamera(me: Profile, raw: string): Promise<string> {
  const code = cleanCode(raw);
  if (!isCode(code)) throw new PairingError('Type the 6 digits of the code.');
  const snap = await withTimeout(getDoc(pairDoc(me, code)), 15_000, 'No connection. Try again when you are online.').catch((e) => { if (e instanceof PairingError) throw e; throw new PairingError('That code was not accepted.'); });
  const d = snap.exists() ? snap.data() : null;
  if (!d || d.used === true || !(d.expires instanceof Timestamp) || d.expires.toMillis() <= Date.now()) throw new PairingError('That code is wrong, already used or has expired. Ask the admin for a new one.');
  const { db } = getFirebase();
  const batch = writeBatch(db);
  batch.update(pairDoc(me, code), { used: true, claimedBy: me.uid });
  batch.update(camDoc(me, String(d.cameraId)), { cameraUid: me.uid });
  await withTimeout(batch.commit(), 15_000, 'No connection. Try again when you are online.').catch((e) => { if (e instanceof PairingError) throw e; throw new PairingError('That code was not accepted.'); });
  return String(d.cameraId);
}

// ---------- WebRTC ----------
const candJson = (c: RTCIceCandidate) => JSON.stringify(c.toJSON());
const callsCol = (me: Profile, cid: string) => collection(getFirebase().db, ...base(me), 'cameras', cid, 'calls');
const sideCol = (me: Profile, cid: string, callId: string, side: 'viewerCandidates' | 'cameraCandidates') => collection(getFirebase().db, ...base(me), 'cameras', cid, 'calls', callId, side);
async function deleteAll(col: ReturnType<typeof collection>) { try { const s = await getDocs(col); await Promise.all(s.docs.map((d) => deleteDoc(d.ref).catch(() => undefined))); } catch { /* best effort */ } }

export interface Session { stop: () => void }
export type ViewState = 'connecting' | 'live' | 'no-answer' | 'failed' | 'ended';

/** Watches one camera. onStream gets the video; onState tells the screen what to say. */
export async function watchLive(me: Profile, cid: string, onStream: (s: MediaStream) => void, onState: (s: ViewState) => void): Promise<Session> {
  const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
  const subs: Unsubscribe[] = [];
  let stopped = false;
  pc.addTransceiver('video', { direction: 'recvonly' });
  pc.ontrack = (e) => { if (e.streams[0]) onStream(e.streams[0]); };
  const callRef = doc(callsCol(me, cid));
  const callId = callRef.id;
  pc.onicecandidate = (e) => { if (e.candidate && !stopped) void addDoc(sideCol(me, cid, callId, 'viewerCandidates'), { data: candJson(e.candidate) }).catch(() => undefined); };
  pc.onconnectionstatechange = () => {
    if (stopped) return;
    if (pc.connectionState === 'connected') onState('live');
    else if (pc.connectionState === 'failed') onState('failed');
    else if (pc.connectionState === 'disconnected') onState('connecting');
  };
  await pc.setLocalDescription(await pc.createOffer());
  await setDoc(callRef, { viewerUid: me.uid, offer: toDescription(pc.localDescription!), createdAt: serverTimestamp() });
  onState('connecting');

  const pending: RTCIceCandidateInit[] = [];
  const flush = async () => { while (pending.length && pc.remoteDescription) await pc.addIceCandidate(pending.shift()!).catch(() => undefined); };
  let answered = false;
  const timer = setTimeout(() => { if (!answered && !stopped) onState('no-answer'); }, ANSWER_WAIT_MS);
  subs.push(onSnapshot(callRef, async (s) => {
    const a = s.data()?.answer;
    if (!a || answered || stopped) return;
    answered = true;
    await pc.setRemoteDescription({ type: 'answer', sdp: String(a.sdp) }).catch(() => onState('failed'));
    await flush();
  }, () => onState('failed')));
  subs.push(onSnapshot(sideCol(me, cid, callId, 'cameraCandidates'), (s) => {
    s.docChanges().forEach((ch) => { if (ch.type === 'added') { try { pending.push(JSON.parse(String(ch.doc.data().data))); } catch { /* ignore a bad candidate */ } } });
    void flush();
  }, () => undefined));

  return {
    stop: () => {
      if (stopped) return;
      stopped = true; clearTimeout(timer);
      subs.forEach((u) => u());
      pc.close();
      void (async () => { await deleteAll(sideCol(me, cid, callId, 'viewerCandidates')); await deleteDoc(callRef).catch(() => undefined); })();
      onState('ended');
    },
  };
}

export interface HostHandle { stream: MediaStream; stop: () => void }

/** Shares this phone's camera with whoever asks. onViewers gets the number of people watching. No sound is captured. */
export async function hostCamera(me: Profile, cid: string, onViewers: (n: number) => void, facing: 'environment' | 'user' = 'environment'): Promise<HostHandle> {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('This device cannot open a camera here.');
  const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: facing } }, audio: false });
  const peers = new Map<string, { pc: RTCPeerConnection; unsub: Unsubscribe }>();
  let stopped = false;
  const report = () => onViewers([...peers.values()].filter((p) => p.pc.connectionState === 'connected').length);
  const drop = (callId: string) => {
    const p = peers.get(callId);
    if (!p) return;
    p.unsub(); p.pc.close(); peers.delete(callId); report();
    void deleteAll(sideCol(me, cid, callId, 'cameraCandidates'));
  };
  const beat = (v: unknown) => updateDoc(camDoc(me, cid), { lastSeen: v }).catch(() => undefined);
  void beat(serverTimestamp());
  const heart = setInterval(() => { void beat(serverTimestamp()); }, HEARTBEAT_MS);
  const unsubCalls = onSnapshot(callsCol(me, cid), (snap) => {
    snap.docChanges().forEach((ch) => {
      const callId = ch.doc.id;
      if (ch.type === 'removed') { drop(callId); return; }
      const d = ch.doc.data({ serverTimestamps: 'estimate' });
      if (ch.type !== 'added' || d.answer || peers.has(callId) || stopped) return;
      const created = d.createdAt instanceof Timestamp ? d.createdAt.toMillis() : null;
      if (isStale(created, Date.now())) { void deleteDoc(ch.doc.ref).catch(() => undefined); return; }
      if (peers.size >= MAX_VIEWERS) return;
      void answer(callId, String(d.offer?.sdp ?? ''));
    });
  }, () => undefined);

  async function answer(callId: string, sdp: string) {
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    stream.getTracks().forEach((t) => pc.addTrack(t, stream));
    const pending: RTCIceCandidateInit[] = [];
    const flush = async () => { while (pending.length && pc.remoteDescription) await pc.addIceCandidate(pending.shift()!).catch(() => undefined); };
    const unsub = onSnapshot(sideCol(me, cid, callId, 'viewerCandidates'), (s) => {
      s.docChanges().forEach((ch) => { if (ch.type === 'added') { try { pending.push(JSON.parse(String(ch.doc.data().data))); } catch { /* ignore */ } } });
      void flush();
    }, () => undefined);
    peers.set(callId, { pc, unsub });
    pc.onicecandidate = (e) => { if (e.candidate && !stopped) void addDoc(sideCol(me, cid, callId, 'cameraCandidates'), { data: candJson(e.candidate) }).catch(() => undefined); };
    pc.onconnectionstatechange = () => { report(); if (pc.connectionState === 'failed' || pc.connectionState === 'closed') drop(callId); };
    try {
      await pc.setRemoteDescription({ type: 'offer', sdp });
      await pc.setLocalDescription(await pc.createAnswer());
      await updateDoc(doc(callsCol(me, cid), callId), { answer: toDescription(pc.localDescription!) });
      await flush();
    } catch { drop(callId); }
  }

  return {
    stream,
    stop: () => {
      stopped = true;
      clearInterval(heart);
      void beat(null);
      unsubCalls();
      [...peers.keys()].forEach(drop);
      stream.getTracks().forEach((t) => t.stop());
      onViewers(0);
    },
  };
}
