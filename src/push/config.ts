const env = import.meta.env;
/** The owner's push sender address (public). Empty until the owner sets it up (docs/PUSH.md). */
export const pushWorkerUrl = (): string => String(env.VITE_PUSH_WORKER_URL ?? '').trim().replace(/\/+$/, '');
/** The VAPID public key (public, not a secret). */
export const vapidPublicKey = (): string => String(env.VITE_VAPID_PUBLIC_KEY ?? '').trim();
export const pushConfigured = (): boolean => /^https:\/\//.test(pushWorkerUrl()) && vapidPublicKey().length > 40;
