import { describe, expect, it } from 'vitest';
import { filterSlots, summarise, type ParkingSlot } from './service';

const s = (o: Partial<ParkingSlot>): ParkingSlot => ({ id: 'x', label: 'V-1', kind: 'visitor', flat: '', occupied: false, note: '', passId: '', visitorName: '', ...o });
const list = [s({ id: '1', label: 'V-1' }), s({ id: '2', label: 'V-2', occupied: true, visitorName: 'Rahul', note: 'KA01' }), s({ id: '3', label: 'R-1', kind: 'resident', flat: 'A-101' })];

describe('parking summary and filters', () => {
  it('counts', () => { expect(summarise(list)).toEqual({ total: 3, free: 2, inUse: 1, visitorFree: 1, visitorTotal: 2 }); });
  it('filters by type, status and search', () => {
    expect(filterSlots(list, 'visitor', 'all', '').map((x) => x.id)).toEqual(['1', '2']);
    expect(filterSlots(list, 'all', 'inuse', '').map((x) => x.id)).toEqual(['2']);
    expect(filterSlots(list, 'all', 'free', 'a-101').map((x) => x.id)).toEqual(['3']);
    expect(filterSlots(list, 'all', 'all', 'rahul').map((x) => x.id)).toEqual(['2']);
    expect(filterSlots([], 'all', 'all', '')).toEqual([]);
  });
});
