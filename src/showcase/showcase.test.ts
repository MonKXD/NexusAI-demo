import { describe, expect, it } from 'vitest';
import { IMG_PREFIX, MAX_ITEMS, checkShowcase, cleanLink } from './types';

const pic = IMG_PREFIX + 'AAAA';

describe('cleanLink', () => {
  it('keeps plain https addresses and trims them', () => {
    expect(cleanLink('')).toBe('');
    expect(cleanLink('   ')).toBe('');
    expect(cleanLink(' https://www.youtube.com/watch?v=abc ')).toBe('https://www.youtube.com/watch?v=abc');
  });
  it('refuses anything else', () => {
    for (const bad of ['http://example.com/v', 'javascript:alert(1)', 'data:text/html,hi', 'ftp://example.com', 'https://user:pw@example.com/v', 'https://localhost/v', 'not a link', 'https://' + 'a'.repeat(300) + '.com']) expect(cleanLink(bad), bad).toBeNull();
  });
});

describe('checkShowcase', () => {
  it('accepts a good entry', () => expect(checkShowcase('Lobby', 'New lobby', pic, pic, '', 0)).toBe(''));
  it('says what is wrong', () => {
    expect(checkShowcase(' ', '', pic, pic, '', 0)).toMatch(/title/);
    expect(checkShowcase('x'.repeat(61), '', pic, pic, '', 0)).toMatch(/60/);
    expect(checkShowcase('a', 'x'.repeat(201), pic, pic, '', 0)).toMatch(/200/);
    expect(checkShowcase('a', '', '', pic, '', 0)).toMatch(/From this/);
    expect(checkShowcase('a', '', pic, '', '', 0)).toMatch(/To this/);
    expect(checkShowcase('a', '', pic, pic, 'http://x.com', 0)).toMatch(/https/);
    expect(checkShowcase('a', '', pic, pic, '', MAX_ITEMS)).toMatch(/at most/);
  });
});
