export interface Amenity { id: string; name: string; openTime: string; closeTime: string; slotMinutes: number; capacity: number; active: boolean; cover: string }
export interface Booking { id: string; amenityId: string; amenityName: string; date: string; start: string; end: string; uid: string; name: string; flat: string; status: 'booked' | 'cancelled' }
export interface Slot { start: string; end: string }

const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const toTime = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/** Slots from opening to closing. A slot that would run past closing time is left out. */
export function generateSlots(open: string, close: string, minutes: number): Slot[] {
  const out: Slot[] = [];
  if (!(minutes >= 15)) return out;
  for (let m = toMin(open); m + minutes <= toMin(close); m += minutes) out.push({ start: toTime(m), end: toTime(m + minutes) });
  return out;
}

export const slotId = (amenityId: string, date: string, start: string) => `${amenityId}_${date}_${start}`;
export const bookingId = (amenityId: string, date: string, start: string, uid: string) => `${slotId(amenityId, date, start)}_${uid}`;

export const localDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** The next `n` calendar days from `from`, as YYYY-MM-DD. */
export function nextDays(from: Date, n: number): string[] {
  return Array.from({ length: n }, (_, i) => localDate(new Date(from.getFullYear(), from.getMonth(), from.getDate() + i)));
}

export interface SlotView { slot: Slot; taken: number; mine: boolean; past: boolean; full: boolean }

/** What the booking screen shows per slot. Slots that already started are past and cannot be booked. */
export function slotViews(a: Amenity, date: string, counts: Map<string, number>, mine: Set<string>, now: Date): SlotView[] {
  return generateSlots(a.openTime, a.closeTime, a.slotMinutes).map((slot) => {
    const taken = counts.get(slotId(a.id, date, slot.start)) ?? 0;
    const startMs = new Date(`${date}T${slot.start}:00`).getTime();
    return { slot, taken, mine: mine.has(slotId(a.id, date, slot.start)), past: startMs <= now.getTime(), full: taken >= a.capacity };
  });
}

export function checkAmenity(i: { name: string; openTime: string; closeTime: string; slotMinutes: number; capacity: number; cover?: string }): string {
  if (i.cover && !isCover(i.cover)) return 'The cover photo is not valid or is too large. Pick it again.';
  if (!i.name.trim()) return 'Give the amenity a name.';
  if (i.name.trim().length > 40) return 'The name is too long (40 characters at most).';
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(i.openTime) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(i.closeTime)) return 'Enter opening and closing times like 06:00.';
  if (i.closeTime <= i.openTime) return 'Closing time must be after opening time.';
  if (!Number.isInteger(i.slotMinutes) || i.slotMinutes < 15 || i.slotMinutes > 240) return 'Slot length must be 15 to 240 minutes.';
  if (!Number.isInteger(i.capacity) || i.capacity < 1 || i.capacity > 200) return 'Capacity must be a whole number from 1 to 200.';
  if (!generateSlots(i.openTime, i.closeTime, i.slotMinutes).length) return 'That slot length does not fit between opening and closing.';
  return '';
}

export type SlotTone = 'free' | 'busy' | 'full' | 'mine' | 'past';
/** Colour group for a slot tile: free, busy (half full or more), full, yours, or already started. */
export function slotTone(v: SlotView, capacity: number): SlotTone {
  if (v.mine) return 'mine';
  if (v.past) return 'past';
  if (v.full) return 'full';
  return v.taken * 2 >= capacity && capacity > 1 ? 'busy' : 'free';
}

export interface MonthCell { date: string; day: number; inMonth: boolean; selectable: boolean }
/** A Monday-first month grid. Only days from `today` up to `maxDays` ahead can be picked. */
export function monthGrid(year: number, month: number, today: Date, maxDays: number): MonthCell[] {
  const first = new Date(year, month, 1);
  const lead = (first.getDay() + 6) % 7;
  const start = new Date(year, month, 1 - lead);
  const t0 = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const last = t0 + maxDays * 86400000;
  const cells: MonthCell[] = [];
  const days = new Date(year, month + 1, 0).getDate();
  const total = Math.ceil((lead + days) / 7) * 7;
  for (let i = 0; i < total; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    const ms = d.getTime();
    cells.push({ date: localDate(d), day: d.getDate(), inMonth: d.getMonth() === month, selectable: ms >= t0 && ms <= last });
  }
  return cells;
}

/** A cover photo is a small JPEG stored with the amenity as a data link (no Cloud Storage needed). */
export const COVER_PREFIX = 'data:image/jpeg;base64,';
export const COVER_MAX_CHARS = 150_000;
export const isCover = (v: string) => v.startsWith(COVER_PREFIX) && v.length <= COVER_MAX_CHARS;

/** Size to draw a photo at so its width is at most maxW, keeping the shape. */
export function fitSize(w: number, h: number, maxW: number): { w: number; h: number } {
  if (!(w > 0) || !(h > 0)) return { w: 0, h: 0 };
  const k = Math.min(1, maxW / w);
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}
