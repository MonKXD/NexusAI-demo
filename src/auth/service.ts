import {
  createUserWithEmailAndPassword,
  deleteUser,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut as fbSignOut,
  type User,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { getFirebase } from '../firebase/config';
import type { AccountRole, Profile, Society } from './types';

export interface SignUpInput {
  name: string;
  email: string;
  phone: string;
  password: string;
  societyId: string;
  flat: string;
  requestedRole: AccountRole;
}

const clean = (s: string) => s.trim();
const normEmail = (s: string) => s.trim().toLowerCase();

export function watchAuth(cb: (user: User | null) => void) {
  return onAuthStateChanged(getFirebase().auth, cb);
}

export async function signIn(email: string, password: string) {
  await signInWithEmailAndPassword(getFirebase().auth, normEmail(email), password);
}

export async function signOut() {
  await fbSignOut(getFirebase().auth);
}

export async function sendReset(email: string) {
  await sendPasswordResetEmail(getFirebase().auth, normEmail(email));
}

export async function signUp(input: SignUpInput) {
  const { auth, db } = getFirebase();
  const email = normEmail(input.email);
  const cred = await createUserWithEmailAndPassword(auth, email, input.password);
  try {
    // Always a pending resident. The rules refuse anything else; an admin changes it later.
    await setDoc(doc(db, 'users', cred.user.uid), {
      name: clean(input.name),
      email,
      phone: clean(input.phone),
      societyId: input.societyId,
      flat: clean(input.flat),
      status: 'pending',
      role: 'resident',
      requestedRole: input.requestedRole,
      createdAt: serverTimestamp(),
    });
  } catch (e) {
    await deleteUser(cred.user).catch(() => {}); // do not leave a login with no profile
    throw e;
  }
}

function toProfile(uid: string, d: Record<string, unknown>): Profile {
  return {
    uid,
    name: String(d.name ?? ''),
    email: String(d.email ?? ''),
    phone: String(d.phone ?? ''),
    societyId: String(d.societyId ?? ''),
    flat: String(d.flat ?? ''),
    status: d.status as Profile['status'],
    role: d.role as Profile['role'],
    requestedRole: d.requestedRole as Profile['requestedRole'],
  };
}

export function watchProfile(uid: string, cb: (p: Profile | null) => void, onError: (e: Error) => void) {
  return onSnapshot(
    doc(getFirebase().db, 'users', uid),
    (snap) => cb(snap.exists() ? toProfile(snap.id, snap.data()) : null),
    onError,
  );
}

export async function listSocieties(): Promise<Society[]> {
  const snap = await getDocs(query(collection(getFirebase().db, 'societies'), orderBy('name')));
  return snap.docs.map((d) => ({ id: d.id, name: String(d.data().name ?? d.id), address: d.data().address ? String(d.data().address) : undefined }));
}

export function watchSocieties(cb: (s: Society[]) => void, onError: (e: Error) => void) {
  return onSnapshot(
    query(collection(getFirebase().db, 'societies'), orderBy('name')),
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, name: String(d.data().name ?? d.id), address: d.data().address ? String(d.data().address) : undefined }))),
    onError,
  );
}

export async function addSociety(name: string, address: string) {
  await addDoc(collection(getFirebase().db, 'societies'), { name: name.trim(), address: address.trim() });
}

/** Pending people the signed-in admin may decide on. */
export function watchPending(me: Profile, cb: (list: Profile[]) => void, onError: (e: Error) => void) {
  const users = collection(getFirebase().db, 'users');
  const q =
    me.role === 'superAdmin'
      ? query(users, where('status', '==', 'pending'))
      : query(users, where('societyId', '==', me.societyId), where('status', '==', 'pending'));
  return onSnapshot(q, (snap) => cb(snap.docs.map((d) => toProfile(d.id, d.data()))), onError);
}

export async function decide(me: Profile, target: Profile, outcome: 'active' | 'rejected', role: AccountRole) {
  const { db } = getFirebase();
  const batch = writeBatch(db);
  batch.update(doc(db, 'users', target.uid), {
    status: outcome,
    role,
    approvedBy: me.uid,
    approvedAt: serverTimestamp(),
  });
  // The society directory: names and flats for neighbours, phone and email only for admin, facility and guard.
  // Visitors are not listed. Rejected people get no entry.
  if (outcome === 'active' && role !== 'visitor') {
    batch.set(doc(db, 'societies', target.societyId, 'directory', target.uid), { name: target.name, flat: target.flat, role });
    batch.set(doc(db, 'societies', target.societyId, 'contacts', target.uid), { phone: target.phone, email: target.email });
  }
  batch.set(doc(collection(db, 'auditLog')), {
    actor: me.uid,
    societyId: target.societyId,
    action: outcome === 'active' ? 'approve' : 'reject',
    targetUid: target.uid,
    role,
    detail: `${target.name || target.email}${target.flat ? `, flat ${target.flat}` : ''} as ${role}`.slice(0, 200),
    at: serverTimestamp(),
  });
  await batch.commit();
}

/** Plain-language messages. Sign-in errors never say which of email or password was wrong. */
export function friendlyError(e: unknown): string {
  const code = (e as { code?: string })?.code ?? '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
    case 'auth/invalid-email':
      return 'That email and password do not match. Please try again.';
    case 'auth/email-already-in-use':
      return 'This email already has an account. Try signing in instead.';
    case 'auth/weak-password':
      return 'Please choose a longer password (at least 8 characters).';
    case 'auth/too-many-requests':
      return 'Too many tries. Please wait a few minutes and try again.';
    case 'auth/network-request-failed':
    case 'unavailable':
      return 'No internet connection. Please check your connection and try again.';
    case 'permission-denied':
      return 'You are not allowed to do that.';
    default:
      return 'Something went wrong. Please try again.';
  }
}
