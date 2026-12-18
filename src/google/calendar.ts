// "Add to Google Calendar" opens a prefilled Google page in a new tab. No sign-in, no key and nothing is sent by the app:
// the person looks at the event and presses Save on Google's own page.

export interface CalEvent { title: string; details?: string; location?: string; date: string; start?: string; end?: string }

const DATE_RE = /^20[0-9]{2}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/;
const TIME_RE = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;
const digits = (s: string) => s.replace(/-/g, '');

function nextDate(date: string): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/** The link, or null when the date or time is not valid. A time range gives a timed event in the person's own time zone, a date alone gives an all-day event. */
export function calendarUrl(e: CalEvent): string | null {
  if (!DATE_RE.test(e.date) || !e.title.trim()) return null;
  let dates: string;
  if (e.start !== undefined || e.end !== undefined) {
    if (!e.start || !e.end || !TIME_RE.test(e.start) || !TIME_RE.test(e.end) || e.end <= e.start) return null;
    dates = `${digits(e.date)}T${e.start.replace(':', '')}00/${digits(e.date)}T${e.end.replace(':', '')}00`;
  } else {
    dates = `${digits(e.date)}/${digits(nextDate(e.date))}`;
  }
  const q = new URLSearchParams({ action: 'TEMPLATE', text: e.title.trim().slice(0, 200), dates });
  if (e.details) q.set('details', e.details.slice(0, 800));
  if (e.location) q.set('location', e.location.slice(0, 200));
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
}

const p2 = (n: number) => String(n).padStart(2, '0');
const localStamp = (ms: number) => { const d = new Date(ms); return `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}T${p2(d.getHours())}${p2(d.getMinutes())}00`; };

/** An event between two moments in the person's own time zone (it may run past midnight). null when the end is not after the start. */
export function calendarUrlMs(e: { title: string; details?: string; startMs: number; endMs: number }): string | null {
  if (!e.title.trim() || !Number.isFinite(e.startMs) || !Number.isFinite(e.endMs) || e.endMs <= e.startMs) return null;
  const q = new URLSearchParams({ action: 'TEMPLATE', text: e.title.trim().slice(0, 200), dates: `${localStamp(e.startMs)}/${localStamp(e.endMs)}` });
  if (e.details) q.set('details', e.details.slice(0, 800));
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
}
