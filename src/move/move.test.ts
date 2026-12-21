import { describe, expect, it } from 'vitest';
import { ALL_KEYS, STEPS, canComplete, checkNew, progress, stepState, type Checklist } from './types';

const C = (o: Partial<Checklist> = {}): Checklist => ({ id: 'c', kind: 'in', flat: 'A-1', personUid: 'u1', personName: 'Asha', done: [], skipped: [], status: 'open', createdAtMs: 0, completedAtMs: null, ...o });
const none = { approved: null, unpaid: null };

describe('move checklists', () => {
  it('has the chosen steps and all keys are known', () => {
    expect(STEPS.in.map((s) => s.key)).toEqual(['approved', 'documents', 'gatepass', 'parking']);
    expect(STEPS.out.map((s) => s.key)).toEqual(['dues', 'returns', 'keys', 'closed']);
    for (const s of [...STEPS.in, ...STEPS.out]) expect(ALL_KEYS).toContain(s.key);
  });
  it('auto steps tick only on proof, never on unknown', () => {
    const [approved] = STEPS.in;
    expect(stepState(C(), approved, none)).toBe('todo');
    expect(stepState(C(), approved, { approved: false, unpaid: null })).toBe('todo');
    expect(stepState(C(), approved, { approved: true, unpaid: null })).toBe('auto');
    const dues = STEPS.out[0];
    expect(stepState(C({ kind: 'out' }), dues, { approved: null, unpaid: null })).toBe('todo');
    expect(stepState(C({ kind: 'out' }), dues, { approved: null, unpaid: 2 })).toBe('todo');
    expect(stepState(C({ kind: 'out' }), dues, { approved: null, unpaid: 0 })).toBe('auto');
  });
  it('hand steps are done or skipped only when the admin says so', () => {
    const [, docs] = STEPS.in;
    expect(stepState(C(), docs, { approved: true, unpaid: 0 })).toBe('todo');
    expect(stepState(C({ done: ['documents'] }), docs, none)).toBe('done');
    expect(stepState(C({ skipped: ['documents'] }), docs, none)).toBe('skipped');
  });
  it('counts progress and says when it can be ended', () => {
    const f = { approved: true, unpaid: 0 };
    expect(progress(C(), f)).toMatchObject({ done: 1, total: 4 });
    expect(canComplete(C(), f)).toBe(false);
    expect(canComplete(C({ done: ['documents', 'gatepass'], skipped: ['parking'] }), f)).toBe(true);
    expect(canComplete(C({ done: ['documents', 'gatepass', 'parking'] }), none)).toBe(false);
  });
  it('move-out can be ended before the last step is ticked, because the last step is ending it', () => {
    const o = C({ kind: 'out', done: ['returns', 'keys'] });
    expect(canComplete(o, { approved: null, unpaid: 0 })).toBe(true);
    expect(canComplete(o, { approved: null, unpaid: 3 })).toBe(false);
    expect(canComplete({ ...o, skipped: ['dues'] }, { approved: null, unpaid: 3 })).toBe(true);
  });
  it('checks the start form', () => {
    expect(checkNew({ kind: 'in', flat: 'A-1', personName: 'Asha' })).toBe('');
    expect(checkNew({ kind: 'in', flat: '', personName: 'Asha' })).not.toBe('');
    expect(checkNew({ kind: 'in', flat: 'A-1', personName: ' ' })).not.toBe('');
    expect(checkNew({ kind: 'x' as never, flat: 'A-1', personName: 'A' })).not.toBe('');
    expect(checkNew({ kind: 'in', flat: 'A'.repeat(21), personName: 'A' })).not.toBe('');
  });
});
