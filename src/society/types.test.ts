import { describe, expect, it } from 'vitest';
import { filterDirectory, groupFlats, isHttpsLink, parseFlatNumbers } from './types';

describe('parseFlatNumbers', () => {
  it('splits on commas, semicolons and new lines, trims, drops blanks and repeats', () => {
    expect(parseFlatNumbers(' A-101, A-102;\nA-103,, a-101 ').numbers).toEqual(['A-101', 'A-102', 'A-103']);
  });
  it('reports names that are too long instead of saving them', () => {
    const r = parseFlatNumbers(`A-1, ${'x'.repeat(21)}`);
    expect(r.numbers).toEqual(['A-1']);
    expect(r.tooLong).toHaveLength(1);
  });
  it('empty input gives nothing', () => { expect(parseFlatNumbers('  \n ,').numbers).toEqual([]); });
});

describe('isHttpsLink', () => {
  it.each(['https://drive.google.com/file/d/1/view', 'https://example.com/plan.pdf'])('accepts %s', (u) => expect(isHttpsLink(u)).toBe(true));
  it.each(['http://example.com/a', 'javascript:alert(1)', 'file:///x', 'https://', 'https://a b.com', 'drive.google.com/x', ''])('refuses %s', (u) => expect(isHttpsLink(u)).toBe(false));
});

describe('groupFlats', () => {
  const blocks = [{ id: 'b', name: 'Tower B', floorPlanUrl: null }, { id: 'a', name: 'Tower A', floorPlanUrl: null }];
  const flats = [
    { id: '1', block: 'Tower A', floor: 1, number: 'A-10' }, { id: '2', block: 'Tower A', floor: 1, number: 'A-2' },
    { id: '3', block: 'Tower A', floor: 2, number: 'A-201' },
  ];
  it('orders blocks, puts the top floor first and sorts numbers naturally', () => {
    const g = groupFlats(blocks, flats);
    expect(g.map((x) => x.name)).toEqual(['Tower A', 'Tower B']);
    expect(g[0].floors.map((f) => f.floor)).toEqual([2, 1]);
    expect(g[0].floors[1].flats.map((f) => f.number)).toEqual(['A-2', 'A-10']);
    expect(g[1].floors).toEqual([]);
  });
});

describe('filterDirectory', () => {
  const list = [
    { uid: '1', name: 'Ravi Kumar', flat: 'A-10', role: 'resident' },
    { uid: '2', name: 'Gita', flat: 'A-2', role: 'guard' },
  ];
  const label = (r: string) => (r === 'guard' ? 'Security guard' : 'Resident');
  it('shows everyone sorted by flat when the search is empty', () => { expect(filterDirectory(list, '', label).map((e) => e.uid)).toEqual(['2', '1']); });
  it('matches name, flat and role', () => {
    expect(filterDirectory(list, 'ravi', label)).toHaveLength(1);
    expect(filterDirectory(list, 'a-2', label)[0].uid).toBe('2');
    expect(filterDirectory(list, 'security', label)[0].uid).toBe('2');
  });
  it('shows nobody for a search with no match', () => { expect(filterDirectory(list, 'zzz', label)).toEqual([]); });
});

describe('household members', () => {
  it('groups by the resident who listed them, and checks names', async () => {
    const { membersByOwner, checkMember } = await import('./types');
    const m = (id: string, ownerUid: string) => ({ id, ownerUid, flat: 'A-1', name: id, relation: 'Child' as const });
    const g = membersByOwner([m('a', 'u1'), m('b', 'u1'), m('c', 'u2')]);
    expect(g.get('u1')!.map((x) => x.id)).toEqual(['a', 'b']);
    expect(g.get('u2')!.length).toBe(1);
    expect(checkMember('  ')).toMatch(/name/);
    expect(checkMember('x'.repeat(61))).toMatch(/too long/);
    expect(checkMember('Meera')).toBe('');
  });
});
