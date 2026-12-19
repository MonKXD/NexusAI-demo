import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where, addDoc, deleteDoc } from 'firebase/firestore';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

let env: RulesTestEnvironment;

const base = (o: Record<string, unknown>) => ({
  name: 'Test Person',
  email: 'x@example.com',
  phone: '9999999999',
  societyId: 's1',
  flat: 'B-402',
  status: 'active',
  role: 'resident',
  ...o,
});

const USERS: Record<string, Record<string, unknown>> = {
  super: base({ role: 'superAdmin', societyId: 's1' }),
  admin1: base({ role: 'societyAdmin', societyId: 's1' }),
  admin2: base({ role: 'societyAdmin', societyId: 's2' }),
  resident1: base({ role: 'resident' }),
  guard1: base({ role: 'guard' }),
  facility1: base({ role: 'facility' }),
  accountant1: base({ role: 'accountant' }),
  maintenance1: base({ role: 'maintenance' }),
  visitor1: base({ role: 'visitor' }),
  pendingAdmin: base({ role: 'societyAdmin', status: 'pending' }),
  rejectedAdmin: base({ role: 'societyAdmin', status: 'rejected' }),
  pending1: base({ status: 'pending' }),
  pending2: base({ status: 'pending', societyId: 's2' }),
  rejected1: base({ status: 'rejected' }),
};

const ctx = (uid: string) => env.authenticatedContext(uid, { email: `${uid}@example.com` }).firestore();
const approve = (role: string, status = 'active') => ({ status, role, approvedBy: '', approvedAt: serverTimestamp() });
const decision = (uid: string, role: string, status = 'active') => ({ status, role, approvedBy: uid, approvedAt: serverTimestamp() });

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-nexus-rules',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
});
afterAll(async () => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore();
    await setDoc(doc(db, 'societies/s1'), { name: 'Sunrise Heights' });
    await setDoc(doc(db, 'societies/s2'), { name: 'Lakeview' });
    for (const [uid, d] of Object.entries(USERS)) await setDoc(doc(db, 'users', uid), d);
  });
});

describe('societies', () => {
  it('names are readable by anyone, even signed out', async () => {
    await assertSucceeds(getDocs(collection(env.unauthenticatedContext().firestore(), 'societies')));
  });
  it('the super admin can add a society with a name and address', async () => {
    await assertSucceeds(setDoc(doc(ctx('super'), 'societies/s4'), { name: 'Hillside', address: '1 Hill Rd' }));
  });
  it('bad society data is refused, even from the super admin', async () => {
    await assertFails(setDoc(doc(ctx('super'), 'societies/s5'), { name: '' }));
    await assertFails(setDoc(doc(ctx('super'), 'societies/s5'), { name: 'X', admins: ['evil'] }));
    await assertFails(deleteDoc(doc(ctx('super'), 'societies/s1')));
  });
  it('only the super admin can write', async () => {
    await assertSucceeds(setDoc(doc(ctx('super'), 'societies/s3'), { name: 'New' }));
    for (const u of ['admin1', 'resident1', 'guard1', 'pending1'])
      await assertFails(setDoc(doc(ctx(u), 'societies/s3'), { name: 'New' }));
    await assertFails(setDoc(doc(env.unauthenticatedContext().firestore(), 'societies/s3'), { name: 'New' }));
  });
});

describe('sign-up (creating your own profile)', () => {
  const mine = (o: Record<string, unknown> = {}) => ({
    name: 'Rohan', email: 'new1@example.com', phone: '9876543210', societyId: 's1', flat: 'B-402',
    status: 'pending', role: 'resident', requestedRole: 'guard', createdAt: serverTimestamp(), ...o,
  });
  it('works as a pending resident for yourself', async () => {
    await assertSucceeds(setDoc(doc(ctx('new1'), 'users/new1'), mine()));
  });
  it('signed-out people cannot create', async () => {
    await assertFails(setDoc(doc(env.unauthenticatedContext().firestore(), 'users/new1'), mine()));
  });
  it('cannot create a profile for someone else', async () => {
    await assertFails(setDoc(doc(ctx('new1'), 'users/other'), mine()));
  });
  it.each([
    ['active status', { status: 'active' }],
    ['admin role', { role: 'societyAdmin' }],
    ['super admin role', { role: 'superAdmin' }],
    ['guard role', { role: 'guard' }],
    ['someone else\'s email', { email: 'other@example.com' }],
    ['an unknown society', { societyId: 'nope' }],
    ['an extra field', { isAdmin: true }],
    ['an empty name', { name: '' }],
    ['requesting admin', { requestedRole: 'societyAdmin' }],
    ['requesting super admin', { requestedRole: 'superAdmin' }],
    ['an invalid requested role', { requestedRole: 'god' }],
    ['a made-up timestamp', { createdAt: new Date(2020, 1, 1) }],
  ])('is refused with %s', async (_n, o) => {
    await assertFails(setDoc(doc(ctx('new1'), 'users/new1'), mine(o)));
  });
  it('cannot overwrite an existing profile with a new sign-up', async () => {
    await assertFails(setDoc(doc(ctx('resident1'), 'users/resident1'), mine({ email: 'resident1@example.com' })));
  });
});

describe('reading profiles', () => {
  it('everyone can read their own, including pending and rejected people', async () => {
    for (const u of ['pending1', 'rejected1', 'resident1', 'guard1', 'visitor1']) await assertSucceeds(getDoc(doc(ctx(u), 'users', u)));
  });
  it('signed-out people read nothing', async () => {
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'users/resident1')));
  });
  it.each(['resident1', 'guard1', 'facility1', 'accountant1', 'maintenance1', 'visitor1', 'pending1', 'pendingAdmin', 'rejectedAdmin', 'rejected1'])(
    '%s cannot read anyone else',
    async (u) => {
      await assertFails(getDoc(doc(ctx(u), 'users/admin1')));
      await assertFails(getDocs(query(collection(ctx(u), 'users'), where('societyId', '==', 's1'))));
    },
  );
  it('a society admin reads their own society only', async () => {
    await assertSucceeds(getDocs(query(collection(ctx('admin1'), 'users'), where('societyId', '==', 's1'))));
    await assertFails(getDocs(query(collection(ctx('admin1'), 'users'), where('societyId', '==', 's2'))));
    await assertFails(getDoc(doc(ctx('admin1'), 'users/pending2')));
  });
  it('the super admin reads everyone', async () => {
    await assertSucceeds(getDocs(collection(ctx('super'), 'users')));
  });
});

describe('editing your own profile', () => {
  it('contact details can change', async () => {
    await assertSucceeds(updateDoc(doc(ctx('resident1'), 'users/resident1'), { phone: '1111111111', name: 'New Name' }));
  });
  it.each([
    ['role', { role: 'societyAdmin' }],
    ['super admin role', { role: 'superAdmin' }],
    ['society', { societyId: 's2' }],
    ['email', { email: 'evil@example.com' }],
    ['approvedBy', { approvedBy: 'resident1' }],
  ])('cannot change %s', async (_n, patch) => {
    await assertFails(updateDoc(doc(ctx('resident1'), 'users/resident1'), patch));
    await assertFails(updateDoc(doc(ctx('pending1'), 'users/pending1'), patch));
  });
  it('nobody can change their own status (pending cannot go active, active cannot go anywhere)', async () => {
    await assertFails(updateDoc(doc(ctx('pending1'), 'users/pending1'), { status: 'active' }));
    await assertFails(updateDoc(doc(ctx('rejected1'), 'users/rejected1'), { status: 'active' }));
    await assertFails(updateDoc(doc(ctx('resident1'), 'users/resident1'), { status: 'pending' }));
  });
  it('a pending person cannot approve themselves', async () => {
    await assertFails(updateDoc(doc(ctx('pending1'), 'users/pending1'), decision('pending1', 'resident')));
  });
  it('nobody can delete a profile', async () => {
    for (const u of ['super', 'admin1', 'resident1']) await assertFails(deleteDoc(doc(ctx(u), `users/${u}`)));
  });
});

describe('approvals by a society admin', () => {
  it('can approve a pending person in their society with an allowed role', async () => {
    for (const role of ['resident', 'guard', 'facility', 'accountant', 'maintenance', 'visitor'])
      await assertSucceeds(updateDoc(doc(ctx('admin1'), 'users/pending1'), decision('admin1', role)));
  });
  it('can reject', async () => {
    await assertSucceeds(updateDoc(doc(ctx('admin1'), 'users/pending1'), decision('admin1', 'resident', 'rejected')));
  });
  it('cannot approve in another society', async () => {
    await assertFails(updateDoc(doc(ctx('admin1'), 'users/pending2'), decision('admin1', 'resident')));
    await assertFails(updateDoc(doc(ctx('admin2'), 'users/pending1'), decision('admin2', 'resident')));
  });
  it('cannot create admins or super admins', async () => {
    await assertFails(updateDoc(doc(ctx('admin1'), 'users/pending1'), decision('admin1', 'societyAdmin')));
    await assertFails(updateDoc(doc(ctx('admin1'), 'users/pending1'), decision('admin1', 'superAdmin')));
  });
  it('cannot change an existing admin or super admin', async () => {
    await assertFails(updateDoc(doc(ctx('admin1'), 'users/pendingAdmin'), decision('admin1', 'resident')));
    await assertFails(updateDoc(doc(ctx('admin1'), 'users/super'), decision('admin1', 'resident', 'rejected')));
  });
  it('cannot approve themselves', async () => {
    await assertFails(updateDoc(doc(ctx('admin1'), 'users/admin1'), decision('admin1', 'resident')));
  });
  it('must put their own id and the server time on the decision', async () => {
    await assertFails(updateDoc(doc(ctx('admin1'), 'users/pending1'), decision('someone-else', 'resident')));
    await assertFails(updateDoc(doc(ctx('admin1'), 'users/pending1'), { status: 'active', role: 'resident', approvedBy: 'admin1', approvedAt: new Date(2020, 1, 1) }));
  });
  it('cannot change other fields while approving', async () => {
    await assertFails(updateDoc(doc(ctx('admin1'), 'users/pending1'), { ...decision('admin1', 'resident'), societyId: 's2' }));
    await assertFails(updateDoc(doc(ctx('admin1'), 'users/pending1'), { ...decision('admin1', 'resident'), email: 'x@evil.com' }));
  });
  it('cannot set an in-between status', async () => {
    await assertFails(updateDoc(doc(ctx('admin1'), 'users/pending1'), decision('admin1', 'resident', 'pending')));
  });
});

describe('who can approve', () => {
  it.each(['resident1', 'guard1', 'facility1', 'accountant1', 'maintenance1', 'visitor1', 'pending1', 'pendingAdmin', 'rejectedAdmin', 'rejected1'])(
    '%s cannot approve anyone',
    async (u) => {
      await assertFails(updateDoc(doc(ctx(u), 'users/pending1'), decision(u, 'resident')));
      await assertFails(updateDoc(doc(ctx(u), 'users/pending2'), decision(u, 'resident')));
    },
  );
  it('a signed-out person cannot', async () => {
    await assertFails(updateDoc(doc(env.unauthenticatedContext().firestore(), 'users/pending1'), decision('x', 'resident')));
  });
});

describe('super admin', () => {
  it('can approve a person as society admin, in any society', async () => {
    await assertSucceeds(updateDoc(doc(ctx('super'), 'users/pending1'), decision('super', 'societyAdmin')));
    await assertSucceeds(updateDoc(doc(ctx('super'), 'users/pending2'), decision('super', 'societyAdmin')));
    await assertSucceeds(updateDoc(doc(ctx('super'), 'users/pendingAdmin'), decision('super', 'societyAdmin')));
  });
  it('cannot make another super admin or touch one', async () => {
    await assertFails(updateDoc(doc(ctx('super'), 'users/pending1'), decision('super', 'superAdmin')));
    await assertFails(updateDoc(doc(ctx('super'), 'users/super'), decision('super', 'resident')));
  });
});

describe('audit log', () => {
  const entry = (actor: string, societyId = 's1') => ({ actor, societyId, action: 'approve', targetUid: 'pending1', role: 'resident', at: serverTimestamp() });
  it('admins can append, as themselves, in their own society', async () => {
    await assertSucceeds(addDoc(collection(ctx('admin1'), 'auditLog'), entry('admin1')));
    await assertSucceeds(addDoc(collection(ctx('super'), 'auditLog'), entry('super', 's2')));
  });
  it('others cannot, and nobody can forge another actor or society', async () => {
    for (const u of ['resident1', 'guard1', 'pendingAdmin']) await assertFails(addDoc(collection(ctx(u), 'auditLog'), entry(u)));
    await assertFails(addDoc(collection(ctx('admin1'), 'auditLog'), entry('super')));
    await assertFails(addDoc(collection(ctx('admin1'), 'auditLog'), entry('admin1', 's2')));
  });
  it('the accountant may record bookkeeping actions only, with a short detail and nothing extra', async () => {
    const row = (action: string, extra: Record<string, unknown> = {}) => ({ actor: 'accountant1', societyId: 's1', action, detail: 'Flat A-1, rent, ₹100', at: serverTimestamp(), ...extra });
    for (const a of ['mark-paid', 'mark-unpaid', 'remove-bill', 'create-bills']) await assertSucceeds(addDoc(collection(ctx('accountant1'), 'auditLog'), row(a)));
    await assertFails(addDoc(collection(ctx('accountant1'), 'auditLog'), row('limits-power')));
    await assertFails(addDoc(collection(ctx('accountant1'), 'auditLog'), row('approve')));
    await assertFails(addDoc(collection(ctx('accountant1'), 'auditLog'), row('mark-paid', { societyId: 's2' })));
    await assertFails(addDoc(collection(ctx('accountant1'), 'auditLog'), row('mark-paid', { detail: 'x'.repeat(201) })));
    await assertFails(addDoc(collection(ctx('accountant1'), 'auditLog'), row('mark-paid', { extra: 1 })));
    await assertFails(addDoc(collection(ctx('resident1'), 'auditLog'), { ...row('mark-paid'), actor: 'resident1' }));
  });
  it('an admin may record limits and bill actions with a detail', async () => {
    await assertSucceeds(addDoc(collection(ctx('admin1'), 'auditLog'), { actor: 'admin1', societyId: 's1', action: 'limits-power', detail: 'Power limit set to 5000 W', at: serverTimestamp() }));
    await assertFails(addDoc(collection(ctx('admin1'), 'auditLog'), { actor: 'admin1', societyId: 's1', detail: 'no action', at: serverTimestamp() }));
  });
  it('cannot be edited or deleted, even by the super admin', async () => {
    let id = '';
    await env.withSecurityRulesDisabled(async (c) => { const r = await addDoc(collection(c.firestore(), 'auditLog'), { ...entry('admin1'), at: new Date() }); id = r.id; });
    await assertFails(updateDoc(doc(ctx('super'), 'auditLog', id), { action: 'x' }));
    await assertFails(deleteDoc(doc(ctx('super'), 'auditLog', id)));
  });
  it('is readable only by admins of that society', async () => {
    await env.withSecurityRulesDisabled(async (c) => { await setDoc(doc(c.firestore(), 'auditLog/a1'), { ...entry('admin1'), at: new Date() }); });
    await assertSucceeds(getDoc(doc(ctx('admin1'), 'auditLog/a1')));
    await assertFails(getDoc(doc(ctx('admin2'), 'auditLog/a1')));
    await assertFails(getDoc(doc(ctx('resident1'), 'auditLog/a1')));
  });
});

it('sanity: the helper really sets approvedBy', () => { expect(approve('resident').approvedBy).toBe(''); });
