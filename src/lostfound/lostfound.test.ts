import { describe, expect, it } from 'vitest';
import { DAY_MS, checkItem, newText, returnedText, sortItems, visibleItems, type LostItem } from './types';

const item = (o: Partial<LostItem> = {}): LostItem => ({ id: 'a', kind: 'lost', title: 'Blue umbrella', description: '', place: '', date: '', keptAt: '', photo: '', status: 'open', createdBy: 'u', createdByName: 'Asha', createdAt: 1000, closedAt: null, closedBy: '', ...o });

describe('lost and found', () => {
  it('checks the form', () => {
    expect(checkItem('lost', '  ', '', '', '', '')).toBe('Enter what the item is.');
    expect(checkItem('lost', 'x'.repeat(61), '', '', '', '')).toBe('The title must be 60 letters or fewer.');
    expect(checkItem('lost', 'Keys', 'x'.repeat(301), '', '', '')).toBe('The description must be 300 letters or fewer.');
    expect(checkItem('lost', 'Keys', '', 'x'.repeat(61), '', '')).toBe('The place must be 60 letters or fewer.');
    expect(checkItem('lost', 'Keys', '', '', '2026-13-40', '')).toBe('Choose a valid date.');
    expect(checkItem('found', 'Keys', '', '', '', 'x'.repeat(41))).toBe('The kept-at note must be 40 letters or fewer.');
    expect(checkItem('lost', 'Keys', '', 'Lift', '2026-12-20', '')).toBe('');
    expect(checkItem('found', 'Keys', 'On a bench', 'Park', '', 'Guard room')).toBe('');
  });
  it('hides returned items after 30 days but never open ones', () => {
    const now = 100 * DAY_MS;
    const list = [item({ id: 'o', createdAt: 1 }), item({ id: 'r1', status: 'returned', closedAt: now - 29 * DAY_MS }), item({ id: 'r2', status: 'returned', closedAt: now - 31 * DAY_MS })];
    expect(visibleItems(list, now).map((i) => i.id)).toEqual(['o', 'r1']);
  });
  it('lists open items first, newest first', () => {
    const list = [item({ id: 'old', createdAt: 1 }), item({ id: 'ret', status: 'returned', closedAt: 99999 }), item({ id: 'new', createdAt: 500 })];
    expect(sortItems(list).map((i) => i.id)).toEqual(['new', 'old', 'ret']);
  });
  it('writes the alert texts', () => {
    expect(newText(item({ kind: 'found', title: 'Keys', keptAt: 'Guard room' }))).toEqual({ title: 'Found: Keys', body: 'Posted on the lost and found board. Kept at Guard room.' });
    expect(newText(item({ place: 'Lift' })).body).toContain('Place: Lift.');
    expect(returnedText(item({ title: 'Keys' }), 'Gita').body).toBe('Gita marked your lost and found post as returned.');
  });
});
