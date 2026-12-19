import { afterEach, describe, expect, it } from 'vitest';
import { LOG_KEY, MAX_ENTRIES, clearLog, readLog, record, reportText, scrub, whereOf } from './log';

afterEach(() => localStorage.clear());

describe('problem log', () => {
  it('scrubs emails, phone numbers, link queries and long ids', () => {
    const s = scrub('Failed for harsh@example.com phone +91 98765 43210 at https://x.web.app/home?token=abc&uid=1#frag id 7Qh2LmZp0aRtYu81bNcVx3KdFg');
    expect(s).not.toMatch(/@|98765|token|uid=|frag|7Qh2Lm/);
    expect(s).toContain('https://x.web.app/home');
  });
  it('keeps only the file name and line of a stack', () => {
    expect(whereOf('Error: x\n    at f (https://app.example/assets/index-abc.js:12:34)')).toBe('index-abc.js:12');
    expect(whereOf(undefined)).toBe('');
  });
  it('counts repeats instead of filling the log, and keeps at most 50 entries', () => {
    record('error', 'same', 'at a (f.js:1:1)', 1); record('error', 'same', 'at a (f.js:1:1)', 2);
    expect(readLog()).toHaveLength(1); expect(readLog()[0].count).toBe(2);
    for (let i = 0; i < 80; i++) record('error', `different ${i}`, undefined, i);
    expect(readLog().length).toBeLessThanOrEqual(MAX_ENTRIES);
  });
  it('survives a damaged log, and clears', () => {
    localStorage.setItem(LOG_KEY, '{not json');
    expect(readLog()).toEqual([]);
    record('promise', 'x'); clearLog();
    expect(readLog()).toEqual([]);
  });
  it('writes a report with no personal data header and an empty case', () => {
    expect(reportText([], { version: '1.0', agent: 'UA' })).toMatch(/No problems recorded/);
    expect(reportText([{ at: 0, kind: 'error', message: 'm', where: 'f.js:1', count: 2 }], { version: '1.0', agent: 'UA' })).toMatch(/error x2 f\.js:1 m/);
  });
});
