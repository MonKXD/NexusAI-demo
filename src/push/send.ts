import { getFirebase } from '../firebase/config';
import { pushConfigured, pushWorkerUrl } from './config';

/**
 * Asks the owner's push sender to deliver a notice that was JUST written to Firestore. Fire and forget: the in-app notice is
 * already saved, so a failure here (offline, sender not set up, sender down) only means the phone alert is missing.
 * The sender checks the notice itself with this person's own sign-in token; nothing here is trusted.
 */
export async function sendPush(societyId: string, notificationId: string): Promise<void> {
  if (!pushConfigured()) return;
  try {
    const token = await getFirebase().auth.currentUser?.getIdToken();
    if (!token) return;
    let from = 0;
    for (let i = 0; i < 50; i++) { // 50 pieces of 40 devices is far more than a society needs
      const r = await fetch(`${pushWorkerUrl()}/send`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ societyId, notificationId, from }) });
      if (!r.ok) return;
      const next = ((await r.json()) as { next: number | null }).next;
      if (next === null || next === undefined) return;
      from = next;
    }
  } catch { /* see above */ }
}
export const sendPushAll = (societyId: string, ids: string[]) => { for (const id of ids) void sendPush(societyId, id); };
