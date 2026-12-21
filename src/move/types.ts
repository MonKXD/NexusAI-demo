/** Move-in / move-out checklists (Phase 26). Matches firestore.rules. */
export type MoveKind = 'in' | 'out';
export type StepKey = 'approved' | 'documents' | 'gatepass' | 'parking' | 'dues' | 'returns' | 'keys' | 'closed';
export interface StepDef { key: StepKey; label: string; hint: string; /** Worked out by the app from other records. */ auto: boolean }

export const STEPS: Record<MoveKind, StepDef[]> = {
  in: [
    { key: 'approved', label: 'Approved in the app', hint: 'Ticks itself once the person is in the society directory.', auto: true },
    { key: 'documents', label: 'Documents checked (ID, agreement)', hint: 'The admin ticks this by hand. No files are stored here.', auto: false },
    { key: 'gatepass', label: 'Gate pass / helpers registered', hint: 'The admin ticks this by hand.', auto: false },
    { key: 'parking', label: 'Parking slot given', hint: 'The admin ticks this by hand.', auto: false },
  ],
  out: [
    { key: 'dues', label: 'All dues cleared', hint: 'Ticks itself when the flat has no unpaid bills.', auto: true },
    { key: 'returns', label: 'Parking slot and gate pass returned', hint: 'The admin ticks this by hand.', auto: false },
    { key: 'keys', label: 'Flat inspected, keys returned', hint: 'The admin ticks this by hand.', auto: false },
    { key: 'closed', label: 'Account closed', hint: 'The last step. The admin ends the checklist.', auto: false },
  ],
};
export const ALL_KEYS: StepKey[] = ['approved', 'documents', 'gatepass', 'parking', 'dues', 'returns', 'keys', 'closed'];

export interface Checklist {
  id: string; kind: MoveKind; flat: string; personUid: string; personName: string;
  done: StepKey[]; skipped: StepKey[]; status: 'open' | 'complete'; createdAtMs: number; completedAtMs: number | null;
}
/** What the app can work out by itself. `null` means unknown, so the step is not ticked. */
export interface AutoFacts { approved: boolean | null; unpaid: number | null }

export type StepState = 'done' | 'auto' | 'skipped' | 'todo';
export function stepState(c: Pick<Checklist, 'done' | 'skipped'>, def: StepDef, facts: AutoFacts): StepState {
  if (c.done.includes(def.key)) return 'done';
  if (c.skipped.includes(def.key)) return 'skipped';
  if (def.auto) {
    if (def.key === 'approved' && facts.approved === true) return 'auto';
    if (def.key === 'dues' && facts.unpaid === 0) return 'auto';
  }
  return 'todo';
}
export const stepsOf = (c: Pick<Checklist, 'kind'>) => STEPS[c.kind];
export function progress(c: Checklist, facts: AutoFacts): { done: number; total: number; left: StepDef[] } {
  const defs = stepsOf(c);
  const left = defs.filter((d) => stepState(c, d, facts) === 'todo');
  return { done: defs.length - left.length, total: defs.length, left };
}
/** The checklist can be ended when every step other than the last is done, skipped or ticked by the app. */
export function canComplete(c: Checklist, facts: AutoFacts): boolean {
  return stepsOf(c).filter((d) => d.key !== 'closed').every((d) => stepState(c, d, facts) !== 'todo');
}

export function checkNew(f: { kind: MoveKind; flat: string; personName: string }): string {
  if (f.kind !== 'in' && f.kind !== 'out') return 'Pick move-in or move-out.';
  if (!f.flat.trim()) return 'Enter the flat number.';
  if (f.flat.trim().length > 20) return 'The flat must be 20 characters or fewer.';
  if (!f.personName.trim()) return 'Enter the person\'s name.';
  if (f.personName.trim().length > 60) return 'The name must be 60 letters or fewer.';
  return '';
}
