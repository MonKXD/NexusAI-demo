import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DICTS } from './I18nProvider';
import { P40 } from './p40';
import { ROLE_LABEL } from '../auth/types';

const codes = ['hi', 'gu', 'mr', 'ta', 'te', 'kn', 'ml', 'bn', 'pa', 'or', 'ur'] as const;
const names = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();
const unq = (s: string) => s.replace(/\\'/g, "'").replace(/\\"/g, '"');

describe('Phase 40 translations (floor plans)', () => {
  it('has 12 columns, no empty cells, no duplicates, the same {placeholders}, and never copies English', () => {
    expect(new Set(P40.map((r) => r[0])).size).toBe(P40.length);
    for (const r of P40) {
      expect(r.length, r[0]).toBe(12);
      for (const c of r) expect(c.trim(), r[0]).not.toBe('');
      for (const c of r.slice(1)) { expect(names(c), r[0]).toBe(names(r[0])); if (!/^[A-Za-z0-9 ]+$/.test(r[0]) || r[0].length > 8) expect(c, r[0]).not.toBe(r[0]); }
    }
  });
  it('covers every phrase the floor-plan screens and messages use, in every language', () => {
    const keys = new Set<string>();
    for (const f of ['screens/plans/PlansScreen.tsx', 'screens/plans/PlanEditor.tsx', 'screens/plans/PlanCanvas.tsx', 'screens/twin/InteriorView.tsx'])
      for (const m of readFileSync('src/' + f, 'utf8').matchAll(/\bt?r?\(\s*(?:'((?:\\.|[^'\\])*)'|"((?:\\.|[^"\\])*)")/g)) if (m[1] ?? m[2]) keys.add(unq(m[1] ?? m[2]));
    // texts looked up by variable: tool names, sides, kinds, check messages, upload and reading errors
    for (const f of ['plans/types.ts', 'plans/ai.ts', 'plans/image.ts', 'plans/service.ts'])
      for (const m of readFileSync('src/' + f, 'utf8').matchAll(/(?:return|new Error\(|text:|\w+:)\s*'((?:\\.|[^'\\])+)'/g)) if (!/\$\{/.test(m[1]) && /^[A-Z][^.]*[.?]$/.test(m[1]) && m[1].includes(' ')) keys.add(unq(m[1]));
    for (const m of readFileSync('src/screens/plans/PlanEditor.tsx', 'utf8').matchAll(/\['(?:select|scale|door|window|entry|[nswe]|[xzwd])', '([^']+)'\]/g)) keys.add(m[1]);
    for (const k of ['SOS sent to your society. Told so far: {who}.', 'Still trying to tell: {who}.', 'Could not confirm: {who}. Call them if you can.', ROLE_LABEL.societyAdmin, ROLE_LABEL.facility, ROLE_LABEL.guard, 'Floor plans', 'Left', 'Undo', 'Cancel', 'Block', 'Loading…']) keys.add(k);
    // the text is English only where it is a name chosen by the admin or a Unicode symbol
    const skip = new Set(['', 'select']);
    const missing = [...keys].filter((k) => !skip.has(k) && /^[A-Z]/.test(k) && codes.some((c) => !DICTS[c][k]));
    expect(missing).toEqual([]);
    expect(keys.size).toBeGreaterThan(60);
  });
});
