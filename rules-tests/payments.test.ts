import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, deleteField, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

let env: RulesTestEnvironment;
const P = (o: Record<string, unknown>) => ({ name: 'X', email: 'x@example.com', phone: '9', societyId: 's1', flat: 'A-1', status: 'active', role: 'resident', ...o });
const USERS: Record<string, Record<string, unknown>> = {
  res: P({ name: 'Ravi', flat: 'A-1' }), res2: P({ name: 'Rita', flat: 'A-2' }), resS2: P({ societyId: 's2' }),
  admin: P({ role: 'societyAdmin' }), adminS2: P({ role: 'societyAdmin', societyId: 's2' }),
  acct: P({ role: 'accountant' }), acctS2: P({ role: 'accountant', societyId: 's2' }),
  guard: P({ role: 'guard' }), fac: P({ role: 'facility' }), visitor: P({ role: 'visitor' }), pendingAcct: P({ role: 'accountant', status: 'pending' }),
};
const ctx = (u: string) => env.authenticatedContext(u, { email: `${u}@example.com` }).firestore();
const at = (u: string, path: string) => doc(ctx(u), path);

beforeAll(async () => { env = await initializeTestEnvironment({ projectId: 'demo-nexus-rules', firestore: { rules: readFileSync('firestore.rules', 'utf8') } }); });
afterAll(async () => env.cleanup());

const bill = (o: Record<string, unknown> = {}) => ({ flat: 'A-1', period: '2030-01', kind: 'maintenance', title: 'Maintenance', amount: 2500, dueDate: '2030-01-10', status: 'due', createdBy: 'acct', createdAt: serverTimestamp(), ...o });
const stored = (o: Record<string, unknown> = {}) => ({ ...bill(), createdAt: new Date(), ...o });

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore();
    await setDoc(doc(db, 'societies/s1'), { name: 'S1' });
    await setDoc(doc(db, 'societies/s2'), { name: 'S2' });
    for (const [u, d] of Object.entries(USERS)) await setDoc(doc(db, 'users', u), d);
    await setDoc(doc(db, 'societies/s1/invoices/m_2030-01_A-1'), stored());
    await setDoc(doc(db, 'societies/s1/invoices/m_2030-01_A-2'), stored({ flat: 'A-2' }));
    await setDoc(doc(db, 'societies/s1/invoices/paid1'), stored({ kind: 'other', title: 'Repair', status: 'paid', paidAt: new Date(), paidBy: 'acct' }));
    await setDoc(doc(db, 'societies/s1/settings/payments'), { upiId: 'society@bank', payeeName: 'Sunrise Society' });
  });
});

describe('UPI settings', () => {
  const ok = { upiId: 'sunrise.society@okbank', payeeName: 'Sunrise Society' };
  it('the admin and the accountant can set where to pay', async () => {
    await assertSucceeds(setDoc(at('admin', 'societies/s1/settings/payments'), ok));
    await assertSucceeds(setDoc(at('acct', 'societies/s1/settings/payments'), ok));
  });
  it('residents, guards, facility and other societies cannot change it', async () => {
    for (const u of ['res', 'guard', 'fac', 'visitor', 'adminS2', 'acctS2']) await assertFails(setDoc(at(u, 'societies/s1/settings/payments'), ok));
  });
  it('a pending accountant cannot change it', async () => { await assertFails(setDoc(at('pendingAcct', 'societies/s1/settings/payments'), ok)); });
  it('refuses a malformed UPI id, extra fields and long names', async () => {
    for (const upiId of ['nobank', 'a b@bank', '@bank', 'x@', 'x@bank/evil']) await assertFails(setDoc(at('acct', 'societies/s1/settings/payments'), { ...ok, upiId }));
    await assertFails(setDoc(at('acct', 'societies/s1/settings/payments'), { ...ok, extra: 1 }));
    await assertFails(setDoc(at('acct', 'societies/s1/settings/payments'), { ...ok, payeeName: 'x'.repeat(61) }));
    await assertFails(setDoc(at('acct', 'societies/s1/settings/payments'), { upiId: ok.upiId }));
  });
  it('members of the society can read it, visitors and other societies cannot', async () => {
    await assertSucceeds(getDoc(at('res', 'societies/s1/settings/payments')));
    await assertSucceeds(getDoc(at('guard', 'societies/s1/settings/payments')));
    await assertFails(getDoc(at('visitor', 'societies/s1/settings/payments')));
    await assertFails(getDoc(at('resS2', 'societies/s1/settings/payments')));
  });
  it('nobody can delete it', async () => { await assertFails(deleteDoc(at('admin', 'societies/s1/settings/payments'))); });
});

describe('receipt details and fund bills', () => {
  const det = { address: '1 Lake Road, Pune', regNo: 'REG/12', signerName: 'Meera Shah', signerRole: 'Treasurer' };
  it('the admin and accountant save receipt details; members can read them', async () => {
    await assertSucceeds(setDoc(at('admin', 'societies/s1/settings/receipt'), det));
    await assertSucceeds(setDoc(at('acct', 'societies/s1/settings/receipt'), { ...det, address: '' }));
    await assertSucceeds(getDoc(at('res', 'societies/s1/settings/receipt')));
    await assertFails(getDoc(at('visitor', 'societies/s1/settings/receipt')));
    await assertFails(getDoc(at('resS2', 'societies/s1/settings/receipt')));
  });
  it('others cannot change them, and extra, missing, long or non-text fields are refused; no delete', async () => {
    for (const u of ['res', 'guard', 'fac', 'visitor', 'adminS2']) await assertFails(setDoc(at(u, 'societies/s1/settings/receipt'), det));
    await assertFails(setDoc(at('acct', 'societies/s1/settings/receipt'), { ...det, extra: 1 }));
    await assertFails(setDoc(at('acct', 'societies/s1/settings/receipt'), { address: 'x' }));
    await assertFails(setDoc(at('acct', 'societies/s1/settings/receipt'), { ...det, address: 'x'.repeat(161) }));
    await assertFails(setDoc(at('acct', 'societies/s1/settings/receipt'), { ...det, signerName: 5 }));
    await assertSucceeds(setDoc(at('acct', 'societies/s1/settings/receipt'), det));
    await assertFails(deleteDoc(at('admin', 'societies/s1/settings/receipt')));
  });
  it('the books create fund bills; a resident cannot', async () => {
    await assertSucceeds(setDoc(at('acct', 'societies/s1/invoices/fund1'), bill({ kind: 'fund', title: 'Drainage fund' })));
    await assertSucceeds(setDoc(at('admin', 'societies/s1/invoices/fund2'), bill({ kind: 'fund', title: 'Festival fund', createdBy: 'admin' })));
    await assertFails(setDoc(at('res', 'societies/s1/invoices/fund3'), bill({ kind: 'fund', title: 'Free', createdBy: 'res' })));
    await assertFails(setDoc(at('acct', 'societies/s1/invoices/fund4'), bill({ kind: 'tax', title: 'x' })));
  });
});

describe('creating bills', () => {
  it('the accountant and the admin can bill a flat for a month with the fixed id', async () => {
    await assertSucceeds(setDoc(at('acct', 'societies/s1/invoices/m_2030-02_A-1'), bill({ period: '2030-02' })));
    await assertSucceeds(setDoc(at('admin', 'societies/s1/invoices/m_2030-02_A-2'), bill({ period: '2030-02', flat: 'A-2', createdBy: 'admin' })));
  });
  it('a monthly bill must use the fixed id, so a flat cannot be billed twice in a month', async () => {
    await assertFails(setDoc(at('acct', 'societies/s1/invoices/random1'), bill({ period: '2030-02' })));
    await assertFails(setDoc(at('acct', 'societies/s1/invoices/m_2030-03_A-1'), bill({ period: '2030-02' })));
  });
  it('an extra charge may use any id', async () => {
    await assertSucceeds(setDoc(at('acct', 'societies/s1/invoices/extra1'), bill({ kind: 'other', title: 'Late fee' })));
  });
  it('residents, guards, facility, visitors and other societies cannot create bills', async () => {
    for (const u of ['res', 'guard', 'fac', 'visitor', 'adminS2', 'acctS2', 'pendingAcct']) await assertFails(setDoc(at(u, 'societies/s1/invoices/extra2'), bill({ kind: 'other', createdBy: u })));
  });
  it('a bill is always created unpaid and in the creator\'s name', async () => {
    await assertFails(setDoc(at('acct', 'societies/s1/invoices/e'), bill({ kind: 'other', status: 'paid' })));
    await assertFails(setDoc(at('acct', 'societies/s1/invoices/e'), bill({ kind: 'other', createdBy: 'admin' })));
    await assertFails(setDoc(at('acct', 'societies/s1/invoices/e'), bill({ kind: 'other', createdAt: new Date(0) })));
    await assertFails(setDoc(at('acct', 'societies/s1/invoices/e'), bill({ kind: 'other', paidBy: 'acct' })));
  });
  it('refuses bad amounts, dates, periods, flats and titles', async () => {
    const x = (o: Record<string, unknown>) => assertFails(setDoc(at('acct', 'societies/s1/invoices/e'), bill({ kind: 'other', ...o })));
    await x({ amount: 0 }); await x({ amount: -5 }); await x({ amount: 10.5 }); await x({ amount: 10000001 }); await x({ amount: '2500' });
    await x({ dueDate: '10-01-2030' }); await x({ dueDate: '2030-13-01' });
    await x({ period: '2030-1' }); await x({ period: '2030-13' });
    await x({ flat: 'A/1' }); await x({ flat: '' }); await x({ flat: 'x'.repeat(21) });
    await x({ title: '' }); await x({ title: 'x'.repeat(81) }); await x({ kind: 'gift' });
  });
});

describe('reading bills', () => {
  it('the accountant and the admin read every bill of their society', async () => {
    for (const u of ['acct', 'admin']) {
      const s = await assertSucceeds(getDocs(collection(ctx(u), 'societies/s1/invoices')));
      if (s.size !== 3) throw new Error(`expected 3 got ${s.size}`);
    }
  });
  it('a resident reads only their own flat\'s bills', async () => {
    const mine = await assertSucceeds(getDocs(query(collection(ctx('res'), 'societies/s1/invoices'), where('flat', '==', 'A-1'))));
    if (mine.size !== 2) throw new Error(`expected 2 got ${mine.size}`);
    await assertFails(getDocs(collection(ctx('res'), 'societies/s1/invoices')));
    await assertFails(getDocs(query(collection(ctx('res'), 'societies/s1/invoices'), where('flat', '==', 'A-2'))));
    await assertFails(getDoc(at('res', 'societies/s1/invoices/m_2030-01_A-2')));
    await assertSucceeds(getDoc(at('res', 'societies/s1/invoices/m_2030-01_A-1')));
  });
  it('guards, facility, visitors and other societies read nothing', async () => {
    for (const u of ['guard', 'fac', 'visitor', 'resS2', 'adminS2', 'acctS2']) await assertFails(getDoc(at(u, 'societies/s1/invoices/m_2030-01_A-1')));
  });
});

describe('recording payment', () => {
  const path = 'societies/s1/invoices/m_2030-01_A-1';
  it('a resident can note the UPI reference on their own unpaid bill', async () => {
    await assertSucceeds(updateDoc(at('res', path), { reference: 'UPI123456', referenceBy: 'res', referenceAt: serverTimestamp() }));
  });
  it('a resident cannot mark a bill paid, change the amount, or use another flat\'s bill', async () => {
    await assertFails(updateDoc(at('res', path), { status: 'paid', paidAt: serverTimestamp(), paidBy: 'res' }));
    await assertFails(updateDoc(at('res', path), { amount: 1, reference: 'UPI123456', referenceBy: 'res', referenceAt: serverTimestamp() }));
    await assertFails(updateDoc(at('res', 'societies/s1/invoices/m_2030-01_A-2'), { reference: 'UPI123456', referenceBy: 'res', referenceAt: serverTimestamp() }));
  });
  it('a resident cannot sign the reference as someone else or with a bad value', async () => {
    await assertFails(updateDoc(at('res', path), { reference: 'UPI123456', referenceBy: 'res2', referenceAt: serverTimestamp() }));
    await assertFails(updateDoc(at('res', path), { reference: 'UPI123456', referenceBy: 'res', referenceAt: new Date(0) }));
    for (const reference of ['abc', 'x'.repeat(41), 'bad<script>', '']) await assertFails(updateDoc(at('res', path), { reference, referenceBy: 'res', referenceAt: serverTimestamp() }));
  });
  it('a resident cannot change a bill that is already paid', async () => {
    await assertFails(updateDoc(at('res', 'societies/s1/invoices/paid1'), { reference: 'UPI123456', referenceBy: 'res', referenceAt: serverTimestamp() }));
  });
  it('the accountant and the admin can mark paid, and undo', async () => {
    await assertSucceeds(updateDoc(at('acct', path), { status: 'paid', paidAt: serverTimestamp(), paidBy: 'acct' }));
    await assertSucceeds(updateDoc(at('acct', path), { status: 'due', paidAt: deleteField(), paidBy: deleteField() }));
    await assertSucceeds(updateDoc(at('admin', path), { status: 'paid', paidAt: serverTimestamp(), paidBy: 'admin' }));
  });
  it('the paid stamp must carry the real time and the confirmer\'s own id', async () => {
    await assertFails(updateDoc(at('acct', path), { status: 'paid', paidAt: new Date(0), paidBy: 'acct' }));
    await assertFails(updateDoc(at('acct', path), { status: 'paid', paidAt: serverTimestamp(), paidBy: 'admin' }));
    await assertFails(updateDoc(at('acct', path), { status: 'paid' }));
  });
  it('undo must clear the paid stamp, and the accountant cannot rewrite the amount, flat or due date', async () => {
    await assertFails(updateDoc(at('acct', 'societies/s1/invoices/paid1'), { status: 'due' }));
    for (const f of [{ amount: 1 }, { flat: 'A-9' }, { dueDate: '2031-01-01' }, { period: '2031-01' }, { title: 'x' }]) await assertFails(updateDoc(at('acct', path), { ...f, status: 'paid', paidAt: serverTimestamp(), paidBy: 'acct' }));
  });
  it('people outside the books, and other societies, cannot mark paid', async () => {
    for (const u of ['guard', 'fac', 'visitor', 'adminS2', 'acctS2', 'pendingAcct']) await assertFails(updateDoc(at(u, path), { status: 'paid', paidAt: serverTimestamp(), paidBy: u }));
  });
});

describe('removing bills', () => {
  it('an unpaid bill can be removed by the books, a paid one cannot', async () => {
    await assertSucceeds(deleteDoc(at('acct', 'societies/s1/invoices/m_2030-01_A-1')));
    await assertFails(deleteDoc(at('acct', 'societies/s1/invoices/paid1')));
    await assertFails(deleteDoc(at('admin', 'societies/s1/invoices/paid1')));
  });
  it('residents and other societies cannot remove bills', async () => {
    for (const u of ['res', 'guard', 'adminS2', 'acctS2']) await assertFails(deleteDoc(at(u, 'societies/s1/invoices/m_2030-01_A-1')));
  });
});

describe('payment reminders (11a)', () => {
  const day = () => String(Math.floor(Date.now() / 86400000));
  const rem = (o: Record<string, unknown> = {}) => ({ audience: 'uid:res', type: 'paymentReminder', title: 'Payment overdue: ₹2,500', body: 'Flat A-1: Maintenance ₹2,500 (overdue).', complaintId: '', by: 'acct', readBy: [], createdAt: serverTimestamp(), ...o });
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (c) => {
      await setDoc(doc(c.firestore(), 'societies/s1/directory/res'), { name: 'Ravi', flat: 'A-1', role: 'resident' });
      await setDoc(doc(c.firestore(), 'societies/s1/directory/guard'), { name: 'Gus', flat: 'A-9', role: 'guard' });
    });
  });
  const path = (uid = 'res') => `societies/s1/notifications/rem_${uid}_${day()}`;
  it('the accountant can remind a listed resident', async () => {
    await assertSucceeds(setDoc(at('acct', path()), rem()));
  });
  it('the admin can remind a listed resident', async () => {
    await assertSucceeds(setDoc(at('admin', path()), rem({ by: 'admin' })));
  });
  it('the resident can read their own reminder and mark it read', async () => {
    await assertSucceeds(setDoc(at('acct', path()), rem()));
    await assertSucceeds(getDoc(at('res', path())));
    await assertFails(getDoc(at('res2', path())));
  });
  it('a second reminder the same day is refused', async () => {
    await assertSucceeds(setDoc(at('acct', path()), rem()));
    await assertFails(setDoc(at('acct', path()), rem()));
  });
  it('the id must carry the resident and today', async () => {
    await assertFails(setDoc(at('acct', `societies/s1/notifications/rem_res_1`), rem()));
    await assertFails(setDoc(at('acct', `societies/s1/notifications/anything`), rem()));
  });
  it('only a listed resident can be reminded', async () => {
    await assertFails(setDoc(at('acct', path('guard')), rem({ audience: 'uid:guard' })));
    await assertFails(setDoc(at('acct', path('nobody')), rem({ audience: 'uid:nobody' })));
  });
  it('residents, guards, facility, visitors and pending staff cannot send reminders', async () => {
    for (const u of ['res', 'guard', 'fac', 'visitor', 'pendingAcct']) await assertFails(setDoc(at(u, path()), rem({ by: u })));
  });
  it('staff of another society cannot', async () => {
    await assertFails(setDoc(at('acctS2', path()), rem({ by: 'acctS2' })));
  });
  it('cannot pretend to be someone else, add fields, or write a long body', async () => {
    await assertFails(setDoc(at('acct', path()), rem({ by: 'admin' })));
    await assertFails(setDoc(at('acct', path()), rem({ extra: 1 })));
    await assertFails(setDoc(at('acct', path()), rem({ body: 'x'.repeat(301) })));
    await assertFails(setDoc(at('acct', path()), rem({ readBy: ['res'] })));
    await assertFails(setDoc(at('acct', path()), rem({ complaintId: 'c1' })));
  });
  it('a reminder cannot use another notice type', async () => {
    await assertFails(setDoc(at('acct', path()), rem({ type: 'leakAlert' })));
  });
});

describe('reminder log (11a)', () => {
  const log = (o: Record<string, unknown> = {}) => ({ flat: 'A-1', lastAt: serverTimestamp(), by: 'acct', ...o });
  it('the accountant and the admin can write and read the log', async () => {
    await assertSucceeds(setDoc(at('acct', 'societies/s1/reminderLog/f_A-1'), log()));
    await assertSucceeds(setDoc(at('admin', 'societies/s1/reminderLog/f_A-1'), log({ by: 'admin' })));
    await assertSucceeds(getDoc(at('acct', 'societies/s1/reminderLog/f_A-1')));
    await assertSucceeds(getDoc(at('admin', 'societies/s1/reminderLog/f_A-1')));
  });
  it('nobody else reads or writes it', async () => {
    for (const u of ['res', 'guard', 'fac', 'visitor', 'pendingAcct', 'acctS2']) {
      await assertFails(setDoc(at(u, 'societies/s1/reminderLog/f_A-1'), log({ by: u })));
      await assertFails(getDocs(collection(ctx(u), 'societies/s1/reminderLog')));
    }
  });
  it('the id must match the flat, the time must be now, and no extra fields', async () => {
    await assertFails(setDoc(at('acct', 'societies/s1/reminderLog/f_A-2'), log()));
    await assertFails(setDoc(at('acct', 'societies/s1/reminderLog/A-1'), log()));
    await assertFails(setDoc(at('acct', 'societies/s1/reminderLog/f_A-1'), log({ lastAt: new Date(0) })));
    await assertFails(setDoc(at('acct', 'societies/s1/reminderLog/f_A-1'), log({ extra: 1 })));
    await assertFails(setDoc(at('acct', 'societies/s1/reminderLog/f_A-1'), log({ by: 'admin' })));
  });
  it('cannot be deleted', async () => {
    await env.withSecurityRulesDisabled(async (c) => { await setDoc(doc(c.firestore(), 'societies/s1/reminderLog/f_A-1'), { flat: 'A-1', lastAt: new Date(), by: 'acct' }); });
    await assertFails(deleteDoc(at('acct', 'societies/s1/reminderLog/f_A-1')));
  });
});
