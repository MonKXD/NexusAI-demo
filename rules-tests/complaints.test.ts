import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { arrayUnion, collection, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where, writeBatch, deleteDoc } from 'firebase/firestore';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

let env: RulesTestEnvironment;
const P = (o: Record<string, unknown>) => ({ name: 'Test Person', email: 'x@example.com', phone: '9999999999', societyId: 's1', flat: 'B-402', status: 'active', role: 'resident', ...o });
const USERS: Record<string, Record<string, unknown>> = {
  res1: P({ name: 'Rita', flat: 'A-1' }),
  res2: P({ name: 'Ravi', flat: 'A-2' }),
  resS2: P({ name: 'Remy', societyId: 's2' }),
  resPending: P({ status: 'pending' }),
  admin1: P({ role: 'societyAdmin', name: 'Asha' }),
  admin2: P({ role: 'societyAdmin', societyId: 's2' }),
  facility1: P({ role: 'facility', name: 'Farid' }),
  maint1: P({ role: 'maintenance', name: 'Manoj' }),
  maint2: P({ role: 'maintenance', name: 'Mira' }),
  maintS2: P({ role: 'maintenance', societyId: 's2', name: 'Moe' }),
  guard1: P({ role: 'guard' }),
  acct1: P({ role: 'accountant' }),
  visitor1: P({ role: 'visitor' }),
  super: P({ role: 'superAdmin' }),
};
const ctx = (u: string) => env.authenticatedContext(u, { email: `${u}@example.com` }).firestore();
const C = (u: string, id = 'c1', sid = 's1') => doc(ctx(u), `societies/${sid}/complaints/${id}`);

const newComplaint = (u: string, o: Record<string, unknown> = {}) => ({
  title: 'Lift stuck', details: 'Block B lift', category: 'lift', status: 'open', createdBy: u,
  createdByName: USERS[u]?.name ?? 'x', flat: USERS[u]?.flat ?? 'x', assignedTo: null, createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...o,
});
const seedComplaint = async (id = 'c1', o: Record<string, unknown> = {}) =>
  env.withSecurityRulesDisabled(async (c) => {
    await setDoc(doc(c.firestore(), `societies/s1/complaints/${id}`), { title: 'Water', details: '', category: 'water', status: 'open', createdBy: 'res1', createdByName: 'Rita', flat: 'A-1', assignedTo: null, createdAt: new Date(), updatedAt: new Date(), ...o });
  });
const touch = (o: Record<string, unknown>) => ({ ...o, updatedAt: serverTimestamp() });

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-nexus-rules', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
});
afterAll(async () => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore();
    await setDoc(doc(db, 'societies/s1'), { name: 'S1' });
    await setDoc(doc(db, 'societies/s2'), { name: 'S2' });
    for (const [u, d] of Object.entries(USERS)) await setDoc(doc(db, 'users', u), d);
  });
});

describe('filing a complaint', () => {
  it('a resident can file their own', async () => {
    await assertSucceeds(setDoc(C('res1'), newComplaint('res1')));
  });
  it.each(['admin1', 'facility1', 'maint1', 'guard1', 'acct1', 'visitor1', 'resPending', 'super'])('%s cannot file one', async (u) => {
    await assertFails(setDoc(C(u), newComplaint(u)));
  });
  it('signed-out people cannot', async () => {
    await assertFails(setDoc(doc(env.unauthenticatedContext().firestore(), 'societies/s1/complaints/c1'), newComplaint('res1')));
  });
  it('cannot file in another society', async () => {
    await assertFails(setDoc(C('resS2', 'c1', 's1'), newComplaint('resS2')));
  });
  it.each([
    ['as someone else', { createdBy: 'res2' }],
    ['with a forged name', { createdByName: 'Asha' }],
    ['with a forged flat', { flat: 'Z-9' }],
    ['already in progress', { status: 'inProgress' }],
    ['already assigned', { assignedTo: 'maint1' }],
    ['an unknown category', { category: 'pets' }],
    ['an empty title', { title: '' }],
    ['a huge title', { title: 'x'.repeat(101) }],
    ['a huge description', { details: 'x'.repeat(1001) }],
    ['an extra field', { priority: 'high' }],
    ['a made-up time', { createdAt: new Date(2020, 1, 1) }],
  ])('is refused %s', async (_n, o) => {
    await assertFails(setDoc(C('res1'), newComplaint('res1', o)));
  });
});

describe('who can read complaints', () => {
  beforeEach(async () => { await seedComplaint(); await seedComplaint('c2', { createdBy: 'res2', createdByName: 'Ravi', assignedTo: 'maint1', assignedToName: 'Manoj' }); });
  it('the owner reads theirs', async () => { await assertSucceeds(getDoc(C('res1'))); });
  it('another resident cannot read it', async () => {
    await assertFails(getDoc(C('res2')));
    await assertFails(getDocs(collection(ctx('res2'), 'societies/s1/complaints')));
  });
  it('a resident can list only their own', async () => {
    await assertSucceeds(getDocs(query(collection(ctx('res1'), 'societies/s1/complaints'), where('createdBy', '==', 'res1'))));
    await assertFails(getDocs(query(collection(ctx('res1'), 'societies/s1/complaints'), where('createdBy', '==', 'res2'))));
  });
  it('the admin and facility manager of that society read all', async () => {
    for (const u of ['admin1', 'facility1']) await assertSucceeds(getDocs(collection(ctx(u), 'societies/s1/complaints')));
  });
  it('the super admin reads all', async () => { await assertSucceeds(getDocs(collection(ctx('super'), 'societies/s1/complaints'))); });
  it('another society cannot read', async () => {
    for (const u of ['admin2', 'maintS2', 'resS2']) await assertFails(getDoc(C(u)));
  });
  it('maintenance sees only what is assigned to them', async () => {
    await assertSucceeds(getDoc(C('maint1', 'c2')));
    await assertFails(getDoc(C('maint1', 'c1')));
    await assertFails(getDoc(C('maint2', 'c2')));
    await assertSucceeds(getDocs(query(collection(ctx('maint1'), 'societies/s1/complaints'), where('assignedTo', '==', 'maint1'))));
    await assertFails(getDocs(collection(ctx('maint1'), 'societies/s1/complaints')));
  });
  it.each(['guard1', 'acct1', 'visitor1', 'resPending'])('%s cannot read any', async (u) => {
    await assertFails(getDoc(C(u)));
  });
});

describe('the resident changing their own complaint', () => {
  beforeEach(async () => { await seedComplaint(); });
  it('can withdraw an open complaint', async () => { await assertSucceeds(updateDoc(C('res1'), touch({ status: 'closed' }))); });
  it('can close or reopen once resolved', async () => {
    await seedComplaint('r1', { status: 'resolved' });
    await assertSucceeds(updateDoc(C('res1', 'r1'), touch({ status: 'closed' })));
    await seedComplaint('r2', { status: 'resolved' });
    await assertSucceeds(updateDoc(C('res1', 'r2'), touch({ status: 'open' })));
  });
  it('cannot resolve, progress, assign or edit text', async () => {
    await assertFails(updateDoc(C('res1'), touch({ status: 'resolved' })));
    await assertFails(updateDoc(C('res1'), touch({ status: 'inProgress' })));
    await assertFails(updateDoc(C('res1'), touch({ assignedTo: 'maint1', assignedToName: 'Manoj' })));
    await assertFails(updateDoc(C('res1'), touch({ title: 'Changed' })));
    await assertFails(updateDoc(C('res1'), touch({ createdBy: 'res2' })));
  });
  it('cannot reopen one that is only open or in progress', async () => {
    await seedComplaint('p1', { status: 'inProgress' });
    await assertFails(updateDoc(C('res1', 'p1'), touch({ status: 'open' })));
    await assertFails(updateDoc(C('res1', 'p1'), touch({ status: 'closed' })));
  });
  it('cannot change someone else\'s', async () => { await assertFails(updateDoc(C('res2'), touch({ status: 'closed' }))); });
  it('must stamp the server time', async () => { await assertFails(updateDoc(C('res1'), { status: 'closed', updatedAt: new Date() })); });
});

describe('admin and facility manager', () => {
  beforeEach(async () => { await seedComplaint(); });
  it.each(['admin1', 'facility1'])('%s can move status and assign maintenance staff', async (u) => {
    await assertSucceeds(updateDoc(C(u), touch({ status: 'inProgress', assignedTo: 'maint1', assignedToName: 'Manoj' })));
    await assertSucceeds(updateDoc(C(u), touch({ status: 'resolved' })));
  });
  it('cannot assign to a resident, a guard, someone in another society, or with a forged name', async () => {
    for (const bad of [['res2', 'Ravi'], ['guard1', 'Test Person'], ['maintS2', 'Moe'], ['maint1', 'Someone Else']])
      await assertFails(updateDoc(C('admin1'), touch({ assignedTo: bad[0], assignedToName: bad[1] })));
  });
  it('cannot edit the text, owner or flat', async () => {
    await assertFails(updateDoc(C('admin1'), touch({ title: 'Edited' })));
    await assertFails(updateDoc(C('admin1'), touch({ createdBy: 'admin1' })));
    await assertFails(updateDoc(C('admin1'), touch({ flat: 'Z-1' })));
  });
  it('cannot set an unknown status', async () => { await assertFails(updateDoc(C('admin1'), touch({ status: 'fixed' }))); });
  it('the other society\'s admin cannot touch it', async () => { await assertFails(updateDoc(C('admin2'), touch({ status: 'closed' }))); });
  it('nobody can delete a complaint', async () => {
    for (const u of ['admin1', 'super', 'res1']) await assertFails(deleteDoc(C(u)));
  });
});

describe('maintenance staff', () => {
  beforeEach(async () => { await seedComplaint('c1', { assignedTo: 'maint1', assignedToName: 'Manoj' }); });
  it('can start and finish their own job', async () => {
    await assertSucceeds(updateDoc(C('maint1'), touch({ status: 'inProgress' })));
    await assertSucceeds(updateDoc(C('maint1'), touch({ status: 'resolved' })));
  });
  it('cannot close, reopen, reassign or touch other jobs', async () => {
    await assertFails(updateDoc(C('maint1'), touch({ status: 'closed' })));
    await assertFails(updateDoc(C('maint1'), touch({ status: 'open' })));
    await assertFails(updateDoc(C('maint1'), touch({ assignedTo: 'maint2', assignedToName: 'Mira' })));
    await assertFails(updateDoc(C('maint2'), touch({ status: 'resolved' })));
  });
});

describe('facility manager listing maintenance staff', () => {
  it('can list active maintenance staff in their society only', async () => {
    const q = (sid: string) => query(collection(ctx('facility1'), 'users'), where('societyId', '==', sid), where('role', '==', 'maintenance'), where('status', '==', 'active'));
    await assertSucceeds(getDocs(q('s1')));
    await assertFails(getDocs(q('s2')));
    await assertFails(getDocs(query(collection(ctx('facility1'), 'users'), where('societyId', '==', 's1'))));
    await assertFails(getDoc(doc(ctx('facility1'), 'users/res1')));
  });
});

describe('notifications', () => {
  const N = (u: string, id = 'n1') => doc(ctx(u), `societies/s1/notifications/${id}`);
  const note = (by: string, o: Record<string, unknown> = {}) => ({ audience: 'role:societyAdmin', type: 'complaintNew', title: 'New complaint: Lift', body: 'Rita, A-1', complaintId: 'c1', by, readBy: [], createdAt: serverTimestamp(), ...o });

  it('a resident files a complaint and tells the admin and facility manager in one batch', async () => {
    const db = ctx('res1');
    const b = writeBatch(db);
    b.set(doc(db, 'societies/s1/complaints/c1'), newComplaint('res1'));
    b.set(doc(db, 'societies/s1/notifications/n1'), note('res1'));
    b.set(doc(db, 'societies/s1/notifications/n2'), note('res1', { audience: 'role:facility' }));
    await assertSucceeds(b.commit());
  });
  it('cannot notify about a complaint that is not theirs, or address someone directly', async () => {
    await seedComplaint('c9', { createdBy: 'res2' });
    await assertFails(setDoc(N('res1'), note('res1', { complaintId: 'c9' })));
    await seedComplaint();
    await assertFails(setDoc(N('res1'), note('res1', { audience: 'uid:res2' })));
    await assertFails(setDoc(N('res1'), note('res1', { audience: 'role:resident' })));
  });
  it('cannot forge the sender, a read mark, a made-up time or an unknown complaint', async () => {
    await seedComplaint();
    await assertFails(setDoc(N('res1'), note('admin1')));
    await assertFails(setDoc(N('res1'), note('res1', { readBy: ['res1'] })));
    await assertFails(setDoc(N('res1'), note('res1', { createdAt: new Date(2020, 1, 1) })));
    await assertFails(setDoc(N('res1'), note('res1', { complaintId: 'nope' })));
  });
  it('guard, accountant and pending people cannot create notifications', async () => {
    await seedComplaint();
    for (const u of ['guard1', 'acct1', 'resPending']) await assertFails(setDoc(N(u), note(u)));
  });
  it('staff tell the resident about an update and the assignee about new work', async () => {
    await seedComplaint();
    const db = ctx('admin1');
    const b = writeBatch(db);
    b.update(doc(db, 'societies/s1/complaints/c1'), touch({ status: 'inProgress', assignedTo: 'maint1', assignedToName: 'Manoj' }));
    b.set(doc(db, 'societies/s1/notifications/n1'), note('admin1', { type: 'complaintUpdate', audience: 'uid:res1' }));
    b.set(doc(db, 'societies/s1/notifications/n2'), note('admin1', { type: 'complaintAssigned', audience: 'uid:maint1' }));
    await assertSucceeds(b.commit());
  });
  it('staff cannot message other people through the update type', async () => {
    await seedComplaint();
    await assertFails(setDoc(N('admin1'), note('admin1', { type: 'complaintUpdate', audience: 'uid:res2' })));
  });
  it('the assigned maintenance person can tell the resident, an unassigned one cannot', async () => {
    await seedComplaint('c1', { assignedTo: 'maint1', assignedToName: 'Manoj' });
    await assertSucceeds(setDoc(N('maint1'), note('maint1', { type: 'complaintUpdate', audience: 'uid:res1' })));
    await assertFails(setDoc(N('maint2', 'n2'), note('maint2', { type: 'complaintUpdate', audience: 'uid:res1' })));
  });

  describe('reading and marking read', () => {
    beforeEach(async () => {
      await seedComplaint();
      await env.withSecurityRulesDisabled(async (c) => {
        const db = c.firestore();
        await setDoc(doc(db, 'societies/s1/notifications/forAdmin'), { ...note('res1'), createdAt: new Date() });
        await setDoc(doc(db, 'societies/s1/notifications/forRes1'), { ...note('admin1', { type: 'complaintUpdate', audience: 'uid:res1' }), createdAt: new Date() });
      });
    });
    it('people read only what is addressed to them or their role', async () => {
      await assertSucceeds(getDoc(N('admin1', 'forAdmin')));
      await assertSucceeds(getDoc(N('res1', 'forRes1')));
      await assertFails(getDoc(N('res2', 'forRes1')));
      // Phase 19: the author can read back what they wrote (the push sender needs it); other residents still cannot.
      await assertSucceeds(getDoc(N('res1', 'forAdmin')));
      await assertFails(getDoc(N('res2', 'forAdmin')));
      await assertFails(getDoc(N('admin2', 'forAdmin')));
      await assertFails(getDoc(N('guard1', 'forAdmin')));
    });
    it('a person can list their own audience with an in-query', async () => {
      await assertSucceeds(getDocs(query(collection(ctx('res1'), 'societies/s1/notifications'), where('audience', 'in', ['uid:res1', 'role:resident']))));
      await assertFails(getDocs(collection(ctx('res1'), 'societies/s1/notifications')));
      await assertFails(getDocs(query(collection(ctx('res1'), 'societies/s1/notifications'), where('audience', '==', 'uid:res2'))));
    });
    it('can add only their own id to readBy', async () => {
      await assertSucceeds(updateDoc(N('res1', 'forRes1'), { readBy: arrayUnion('res1') }));
      await assertFails(updateDoc(N('res1', 'forRes1'), { readBy: arrayUnion('someone-else') }));
      await assertFails(updateDoc(N('res1', 'forRes1'), { readBy: [] }));
      await assertFails(updateDoc(N('res1', 'forRes1'), { title: 'Edited' }));
      await assertFails(updateDoc(N('res2', 'forRes1'), { readBy: arrayUnion('res2') }));
    });
    it('cannot be deleted', async () => { await assertFails(deleteDoc(N('res1', 'forRes1'))); });
  });
});
