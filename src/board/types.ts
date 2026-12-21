/** Notice board with expiry (Phase 24). Matches firestore.rules. */
export const AUDIENCES = ['all', 'resident', 'guard', 'facility', 'accountant', 'maintenance', 'societyAdmin', 'visitor'] as const;
export type Audience = (typeof AUDIENCES)[number];
export const AUDIENCE_LABEL: Record<Audience, string> = { all: 'Everyone', resident: 'Residents', guard: 'Guards', facility: 'Facility managers', accountant: 'Accountants', maintenance: 'Maintenance staff', societyAdmin: 'Admins', visitor: 'Visitors' };

export interface BoardNotice {
  id: string; title: string; body: string; audience: Audience;
  /** "2026-12-25", the first and last day it shows (the last day included). */
  startDay: string; endDay: string; pinned: boolean; urgent: boolean; createdByName: string; createdAtMs: number;
}

const DAY = /^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
export const dayStr = (now: number) => { const d = new Date(now); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export const isLive = (n: Pick<BoardNotice, 'startDay' | 'endDay'>, today: string) => n.startDay <= today && today <= n.endDay;
export const isPast = (n: Pick<BoardNotice, 'endDay'>, today: string) => n.endDay < today;
export const isUpcoming = (n: Pick<BoardNotice, 'startDay'>, today: string) => n.startDay > today;
/** Can this person see the notice? (Managers also see all, so they can manage them.) */
export const seenBy = (n: Pick<BoardNotice, 'audience'>, role: string) => n.audience === 'all' || n.audience === role;

/** Pinned first, then urgent, then newest. */
export function sortBoard(l: BoardNotice[]): BoardNotice[] {
  return [...l].sort((a, b) => Number(b.pinned) - Number(a.pinned) || Number(b.urgent) - Number(a.urgent) || b.createdAtMs - a.createdAtMs);
}

export function checkNotice(f: { title: string; body: string; startDay: string; endDay: string }): string {
  if (!f.title.trim()) return 'Enter a title.';
  if (f.title.trim().length > 80) return 'The title must be 80 letters or fewer.';
  if (!f.body.trim()) return 'Write the notice.';
  if (f.body.trim().length > 600) return 'The notice must be 600 letters or fewer.';
  if (!DAY.test(f.startDay) || !DAY.test(f.endDay)) return 'Pick a start and an end date.';
  if (f.endDay < f.startDay) return 'The end date cannot be before the start date.';
  return '';
}

/** The short alert that goes to phones. Fits the notification limits. */
export function alertText(n: { title: string; body: string; urgent: boolean }) {
  return { title: `${n.urgent ? 'URGENT: ' : ''}${n.title.trim()}`.slice(0, 120), body: n.body.trim().replace(/\s+/g, ' ').slice(0, 300) };
}
