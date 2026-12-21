import { describe, expect, it } from 'vitest';
import { checkContact, filterContacts, type Contact } from './types';

const L: Contact[] = [
  { id: '1', name: 'Dr. Mehta', category: 'doctor', phone: '98765 43210', note: 'Evenings' },
  { id: '2', name: 'City Hospital', category: 'hospital', phone: '022 2345 6789', note: '' },
  { id: '3', name: 'Ramesh', category: 'plumber', phone: '99999 11111', note: 'Speaks Hindi' },
  { id: '4', name: 'Dr. Anand', category: 'doctor', phone: '91111 22222', note: '' },
];
describe('contacts', () => {
  it('checks the form', () => {
    expect(checkContact('Dr. Mehta', '98765 43210', '')).toBe('');
    expect(checkContact(' ', '98765 43210', '')).toContain('Dr. Mehta');
    expect(checkContact('A', 'abc', '')).not.toBe('');
    expect(checkContact('A', '1'.repeat(21), '')).not.toBe('');
    expect(checkContact('A', '98765', 'x'.repeat(121))).not.toBe('');
  });
  it('sorts by category then name, and filters by text and category', () => {
    expect(filterContacts(L, '', 'all').map((c) => c.id)).toEqual(['4', '1', '2', '3']);
    expect(filterContacts(L, 'hindi', 'all').map((c) => c.id)).toEqual(['3']);
    expect(filterContacts(L, '98765', 'all').map((c) => c.id)).toEqual(['1']);
    expect(filterContacts(L, '', 'doctor').map((c) => c.id)).toEqual(['4', '1']);
    expect(filterContacts(L, 'zzz', 'all')).toEqual([]);
  });
});
