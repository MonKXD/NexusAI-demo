import { describe, expect, it } from 'vitest';
import { MAX_PER_FLAT, checkVehicle, filterVehicles, flatKeyOf, freeSlot, plateKey, slotId, type Vehicle } from './types';

const v = (o: Partial<Vehicle> = {}): Vehicle => ({ id: 'MH12AB1234', plate: 'MH 12 AB 1234', kind: 'car', make: '', colour: '', parking: '', sticker: '', flat: 'A-1', flatKey: 'a1', ownerUid: 'u', ownerName: 'Asha', slot: 1, createdAt: 1, ...o });
const input = { plate: 'MH 12 AB 1234', kind: 'car' as const, make: '', colour: '', parking: '', sticker: '' };

describe('vehicle registry helpers', () => {
  it('turns a plate into its id: capitals and digits only', () => {
    expect(plateKey('mh 12-ab 1234')).toBe('MH12AB1234');
    expect(plateKey(' ?? ')).toBe('');
    expect(flatKeyOf('A - 1')).toBe('a1');
    expect(slotId('a1', 2)).toBe('a1_2');
  });
  it('checks the form', () => {
    expect(checkVehicle({ ...input, plate: ' - ' })).toBe('Enter the number plate.');
    expect(checkVehicle({ ...input, plate: 'AB1' })).toBe('The number plate must have 4 to 12 letters and digits.');
    expect(checkVehicle({ ...input, plate: 'A'.repeat(13) })).toBe('The number plate must have 4 to 12 letters and digits.');
    expect(checkVehicle({ ...input, make: 'x'.repeat(41) })).toBe('The make must be 40 letters or fewer.');
    expect(checkVehicle({ ...input, colour: 'x'.repeat(31) })).toBe('The colour must be 30 letters or fewer.');
    expect(checkVehicle({ ...input, parking: 'x'.repeat(21) })).toBe('The parking slot must be 20 letters or fewer.');
    expect(checkVehicle({ ...input, sticker: 'x'.repeat(21) })).toBe('The sticker number must be 20 letters or fewer.');
    expect(checkVehicle({ ...input, kind: 'boat' as never })).toBe('Choose the vehicle type.');
    expect(checkVehicle(input)).toBe('');
    expect(checkVehicle({ ...input, plate: '' }, false)).toBe('');
  });
  it('gives the lowest free slot and stops at 3', () => {
    expect(MAX_PER_FLAT).toBe(3);
    expect(freeSlot([], 'a1')).toBe(1);
    expect(freeSlot([v({ slot: 1 }), v({ slot: 3 })], 'a1')).toBe(2);
    expect(freeSlot([v({ slot: 1 }), v({ slot: 2 }), v({ slot: 3 })], 'a1')).toBe(0);
    expect(freeSlot([v({ slot: 1, flatKey: 'b2' })], 'a1')).toBe(1);
  });
  it('searches by plate, flat or owner, in flat order', () => {
    const list = [v({ id: 'KA01XY9999', flat: 'B-2', flatKey: 'b2', ownerName: 'Ben' }), v(), v({ id: 'MH12ZZ0001', slot: 2 })];
    expect(filterVehicles(list, 'mh 12 ab').map((x) => x.id)).toEqual(['MH12AB1234']);
    expect(filterVehicles(list, 'ben').map((x) => x.id)).toEqual(['KA01XY9999']);
    expect(filterVehicles(list, 'a-1').map((x) => x.id)).toEqual(['MH12AB1234', 'MH12ZZ0001']);
    expect(filterVehicles(list, '').map((x) => x.flat)).toEqual(['A-1', 'A-1', 'B-2']);
  });
});
