import { deleteDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import type { Profile } from '../auth/types';
import { desktop } from '../desktop/bridge';
import { getFirebase } from '../firebase/config';
import { pushConfigured, vapidPublicKey } from './config';
import { unb64u } from './worker/webpush';

/** Why phone alerts can or cannot be turned on here. */
export type PushSupport = 'ready' | 'not-set-up' | 'app' | 'install-first' | 'unsupported';

const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isInstalled = () => window.matchMedia?.('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;

export function pushSupport(): PushSupport {
  if (typeof window === 'undefined') return 'unsupported';
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  if (desktop() || cap?.isNativePlatform?.()) return 'app'; // the Windows/Mac/Android/iPhone apps cannot receive web push
  if (!pushConfigured()) return 'not-set-up';
  if (isIos() && !isInstalled()) return 'install-first';
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported';
  return 'ready';
}

/** A random id for this browser, so one person can turn alerts on for several devices. */
export function deviceId(): string {
  const k = 'nexus.push.device';
  let v = localStorage.getItem(k) ?? '';
  if (!/^[a-f0-9]{16}$/.test(v)) { v = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join(''); localStorage.setItem(k, v); }
  return v;
}
export const subDocId = (uid: string) => `${uid}_${deviceId()}`;

const registration = async () => (await navigator.serviceWorker.register('/sw.js')) && navigator.serviceWorker.ready;

export type PushState = 'on' | 'off' | 'blocked';
export async function pushState(): Promise<PushState> {
  if (pushSupport() !== 'ready') return 'off';
  if (Notification.permission === 'denied') return 'blocked';
  if (Notification.permission !== 'granted') return 'off';
  const sub = await (await registration()).pushManager.getSubscription();
  return sub ? 'on' : 'off';
}

/** Asks permission (must follow a tap), subscribes this browser and saves the address where the sender can find it. */
export async function enablePush(me: Profile): Promise<PushState> {
  if (pushSupport() !== 'ready') return 'off';
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return perm === 'denied' ? 'blocked' : 'off';
  const reg = await registration();
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: unb64u(vapidPublicKey()) }));
  const j = sub.toJSON();
  if (!j.endpoint || !j.keys?.p256dh || !j.keys.auth) throw new Error('This browser gave no push address.');
  await setDoc(doc(getFirebase().db, 'societies', me.societyId, 'pushSubs', subDocId(me.uid)), {
    uid: me.uid, role: me.role, endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, updatedAt: serverTimestamp(),
  });
  return 'on';
}

export async function disablePush(me: Profile): Promise<void> {
  try { await deleteDoc(doc(getFirebase().db, 'societies', me.societyId, 'pushSubs', subDocId(me.uid))); } catch { /* offline: the sender drops dead addresses anyway */ }
  const sub = await (await registration()).pushManager.getSubscription();
  await sub?.unsubscribe();
}

/** Shows a notification made on this device only, to prove the phone lets Nexus AI show alerts. Nothing is sent anywhere. */
export async function localTest(): Promise<void> {
  const reg = await registration();
  await reg.showNotification('Nexus AI test', { body: 'LOCAL TEST on this device only. No alert was sent to anyone.', tag: 'nexus-test', icon: '/icon-512.png' });
}
