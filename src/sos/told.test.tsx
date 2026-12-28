import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ tx: [] as { id: string; ok: () => void; no: () => void }[], push: [] as string[] }));
vi.mock('firebase/firestore', async (real) => ({
  ...(await real<typeof import('firebase/firestore')>()),
  doc: (...a: unknown[]) => a[a.length - 1], serverTimestamp: () => 'now', onSnapshot: () => () => {}, collection: () => ({}), query: () => ({}), where: () => ({}),
  runTransaction: (_: unknown, f: (t: { set: (id: string) => void }) => Promise<void>) => new Promise<void>((ok, no) => { void f({ set: (id) => h.tx.push({ id, ok: () => ok(), no: () => no(new Error('refused')) }) }); }),
}));
vi.mock('../firebase/config', () => ({ getFirebase: () => ({ db: {}, auth: {} }) }));
vi.mock('../push/send', () => ({ sendPushAll: (_: string, ids: string[]) => h.push.push(...ids) }));
const me = vi.hoisted(() => ({ uid: 'u1', societyId: 's1', name: 'Ravi', role: 'resident', flat: 'A-1', phone: '' }));
vi.mock('../screens/complaints/shared', () => ({ useMe: () => me }));

import { SosScreen } from '../screens/sos/SosScreen';
import { raiseSosSlot } from './service';
import type { Profile } from '../auth/types';

const flush = () => act(async () => { await vi.advanceTimersByTimeAsync(0); });
const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const of = (role: string) => h.tx.filter((x) => x.id.startsWith(`sos_${role}_`));
beforeEach(() => { h.tx.length = 0; h.push.length = 0; vi.useFakeTimers(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

async function press() {
  render(<MemoryRouter><SosScreen /></MemoryRouter>);
  fireEvent.keyDown(screen.getByRole('button', { name: 'Hold to send SOS' }), { key: ' ' });
  await wait(2000);
  for (let i = 0; i < 11; i++) await wait(1000);
  expect(h.tx).toHaveLength(3);
}

describe('SOS says "sent" as soon as the first person has been told', () => {
  it('names who has been told, keeps trying the others, then says all three', async () => {
    await press();
    expect(screen.queryByText(/SOS sent/)).toBeNull(); // nobody told yet: never claims it was sent
    of('guard')[0].ok(); await flush();
    expect(screen.getByRole('status').textContent).toMatch(/SOS sent to your society\. Told so far: [^.]*guard[^.]*\. Still trying to tell: [^.]*admin[^.]*facility[^.]*\./i);
    expect(screen.getByText('Share your location?')).toBeTruthy();
    expect(h.push).toHaveLength(1); // the phone alert does not wait for the others either
    of('facility')[0].ok(); of('societyAdmin')[0].ok(); await flush();
    expect(screen.getByRole('status').textContent).toMatch(/admin, facility manager and guard/); expect(h.push).toHaveLength(3);
  });
  it('says who could not be confirmed, and never that all were told', async () => {
    await press();
    of('guard')[0].ok(); for (const r of ['facility', 'societyAdmin']) of(r)[0].no(); await flush();
    for (const r of ['facility', 'societyAdmin']) of(r)[1].no(); await flush();
    expect(screen.getByRole('status').textContent).toMatch(/Could not confirm: .*Call them if you can/);
  });
  it('says NOT sent when nobody could be told', async () => {
    await press();
    for (const x of [...h.tx]) x.no(); await flush();
    for (const x of h.tx.slice(3)) x.no(); await flush();
    expect(screen.getByRole('alert').textContent).toMatch(/SOS was NOT sent/);
  });
  it('corrects itself if a slow alert arrives after the time limit, but not once the person has closed it', async () => {
    await press();
    await wait(10_001); await wait(10_001);
    expect(screen.getByRole('alert').textContent).toMatch(/SOS was NOT sent/);
    of('guard')[0].ok(); await flush();
    expect(screen.getByRole('status').textContent).toMatch(/Told so far: [^.]*guard.*Could not confirm/i);
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    of('facility')[0].ok(); await flush();
    expect(screen.getByRole('button', { name: 'Hold to send SOS' })).toBeTruthy();
  });
  it('counts and alerts each role once, even if both tries arrive', async () => {
    const seen: number[] = [], p = raiseSosSlot(me as unknown as Profile, 1_700_000_000_000, 1000, (r) => seen.push(r.length));
    await wait(1001); // every first try timed out, the second ones are under way
    for (const x of [...h.tx]) x.ok(); await flush();
    expect((await p).count).toBe(3); expect(seen).toEqual([1, 2, 3]); expect(h.push).toHaveLength(3);
  });
});
