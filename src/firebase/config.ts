import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, type Auth } from 'firebase/auth';
import {
  connectFirestoreEmulator,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';

const env = import.meta.env;

/** True when the app should talk to the local emulator (demo project, no real accounts). */
export const useEmulator = env.VITE_USE_EMULATOR === 'true';

// The emulator needs no real keys, so these placeholders are not secrets.
const emulatorConfig = {
  apiKey: 'demo-emulator-key',
  authDomain: 'demo-nexus.firebaseapp.com',
  projectId: 'demo-nexus',
  appId: 'demo-emulator-app',
};

const realConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  appId: env.VITE_FIREBASE_APP_ID as string | undefined,
};

/** False until the owner pastes the public Firebase settings (or turns the emulator on). */
export const firebaseConfigured = useEmulator || Boolean(realConfig.apiKey && realConfig.projectId && realConfig.appId);

/**
 * Firestore keeps a copy of everything the person has opened on the device (IndexedDB), so screens
 * still show data with no internet, and writes made offline are sent when the connection returns.
 * If the browser has no IndexedDB (private mode, very old browser) it falls back to memory only.
 */
function openFirestore(app: FirebaseApp): Firestore {
  try {
    return initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
  } catch {
    return getFirestore(app);
  }
}

let cached: { app: FirebaseApp; auth: Auth; db: Firestore } | null = null;

export function getFirebase() {
  if (cached) return cached;
  if (!firebaseConfigured) throw new Error('Firebase is not configured.');
  const app = getApps()[0] ?? initializeApp(useEmulator ? emulatorConfig : (realConfig as Required<typeof realConfig>));
  const auth = getAuth(app);
  const db = openFirestore(app);
  if (useEmulator) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(db, '127.0.0.1', 8081);
  }
  cached = { app, auth, db };
  return cached;
}
