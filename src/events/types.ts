/** Society events calendar (Phase 25). Matches firestore.rules. */
export const EVENT_TYPES = ['festival', 'meeting', 'maintenance', 'sports', 'other'] as const;
export type EventType = (typeof EVENT_TYPES)[number];
export const EVENT_TYPE_LABEL: Record<EventType, string> = { festival: 'Festival', meeting: 'Meeting', maintenance: 'Maintenance day', sports: 'Sports', other: 'Other' };

export interface SocietyEvent {
  id: string; title: string; description: string; place: string; type: EventType;
  /** "2026-12-25" */ day: string; /** "18:30" */ start: string; end: string;
  /** 0 = no limit */ limit: number; goingCount: number; createdByName: string;
}

const DAY = /^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export function checkEvent(f: { title: string; description: string; place: string; day: string; start: string; end: string; limit: number }): string {
  if (!f.title.trim()) return 'Enter a title.';
  if (f.title.trim().length > 80) return 'The title must be 80 letters or fewer.';
  if (f.description.trim().length > 600) return 'The description must be 600 letters or fewer.';
  if (f.place.trim().length > 80) return 'The place must be 80 letters or fewer.';
  if (!DAY.test(f.day)) return 'Pick the date.';
  if (!TIME.test(f.start) || !TIME.test(f.end)) return 'Pick the start and end time.';
  if (f.end <= f.start) return 'The end time must be after the start time.';
  if (!Number.isInteger(f.limit) || f.limit < 0 || f.limit > 1000) return 'Places must be a whole number from 0 to 1000 (0 means no limit).';
  return '';
}

export const dayStr = (now: number) => { const d = new Date(now); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
/** Has it finished? A same-day event is upcoming until its end time. */
export const isOver = (e: Pick<SocietyEvent, 'day' | 'end'>, now: number) => { const d = new Date(now); const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; const today = dayStr(now); return e.day < today || (e.day === today && e.end <= hm); };
export const byStart = (a: SocietyEvent, b: SocietyEvent) => a.day.localeCompare(b.day) || a.start.localeCompare(b.start) || a.title.localeCompare(b.title);

/** Places left, or null when there is no limit. */
export const placesLeft = (e: Pick<SocietyEvent, 'limit' | 'goingCount'>) => (e.limit > 0 ? Math.max(0, e.limit - e.goingCount) : null);
export const isFull = (e: Pick<SocietyEvent, 'limit' | 'goingCount'>) => e.limit > 0 && e.goingCount >= e.limit;

/** Weeks (Monday first) of a month; null for blank cells. `count` is how many events fall on that day. */
export function monthGrid(year: number, month0: number, events: Pick<SocietyEvent, 'day'>[]): { day: string; n: number; count: number }[][] {
  const first = new Date(year, month0, 1);
  const lead = (first.getDay() + 6) % 7;
  const days = new Date(year, month0 + 1, 0).getDate();
  const cells: ({ day: string; n: number; count: number } | null)[] = Array(lead).fill(null);
  for (let n = 1; n <= days; n++) { const day = `${year}-${String(month0 + 1).padStart(2, '0')}-${String(n).padStart(2, '0')}`; cells.push({ day, n, count: events.filter((e) => e.day === day).length }); }
  while (cells.length % 7) cells.push(null);
  const weeks: ReturnType<typeof monthGrid> = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7) as never);
  return weeks;
}

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const stamp = (day: string, hm: string) => `${day.replace(/-/g, '')}T${hm.replace(':', '')}00`;
/** A calendar file (.ics) for one event. Times are "floating" local times, so they show at the same clock time wherever it is opened. */
export function icsFor(e: SocietyEvent, now = Date.now()): string {
  const utc = new Date(now).toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Nexus AI//Society events//EN', 'BEGIN:VEVENT', `UID:${e.id}@nexus.local`, `DTSTAMP:${utc}`, `DTSTART:${stamp(e.day, e.start)}`, `DTEND:${stamp(e.day, e.end)}`,
    `SUMMARY:${esc(e.title)}`, ...(e.place ? [`LOCATION:${esc(e.place)}`] : []), ...(e.description ? [`DESCRIPTION:${esc(e.description)}`] : []), 'END:VEVENT', 'END:VCALENDAR'].join('\r\n') + '\r\n';
}

export function alertText(e: Pick<SocietyEvent, 'title' | 'day' | 'start' | 'place'>) {
  return { title: `New event: ${e.title.trim()}`.slice(0, 120), body: `${e.day} at ${e.start}${e.place.trim() ? ` · ${e.place.trim()}` : ''}. Open Events to say if you are coming.`.slice(0, 300) };
}
