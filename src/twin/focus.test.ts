import { describe, expect, it } from 'vitest';
import { alertLink, alertTarget, canShowIn3D, parseAlert } from './focus';
import { layoutTwin } from './layout';

const layout = layoutTwin([{ id: 'b1', name: 'A', floors: 2 } as never], [{ id: 'f1', number: 'A-101', block: 'A', floor: 1 } as never, { id: 'f2', number: 'A-201', block: 'A', floor: 2 } as never]);

describe('Show in 3D', () => {
  it('is only for the five alert types and roles that can open the 3D view', () => {
    for (const t of ['leakAlert', 'fireAlert', 'waterAlert', 'tankSoon', 'sosAlert']) expect(canShowIn3D(t, 'resident')).toBe(true);
    expect(canShowIn3D('paymentReminder', 'resident')).toBe(false);
    expect(canShowIn3D('sosAlert', 'visitor')).toBe(false);
    expect(canShowIn3D('sosAlert', 'superAdmin')).toBe(false);
    expect(canShowIn3D('sosAlert', undefined)).toBe(false);
  });
  it('round-trips the link; refuses unknown types and bad times', () => {
    const l = alertLink('sosAlert', new Date(1700000000000), 'uid1');
    expect(parseAlert(l.split('?')[1])).toEqual({ type: 'sosAlert', at: 1700000000000, by: 'uid1' });
    expect(alertLink('fireAlert', null, 'x')).toBe('/twin?alert=fireAlert');
    expect(parseAlert('alert=hack')).toBeNull();
    expect(parseAlert('')).toBeNull();
    expect(parseAlert('alert=leakAlert&t=abc')).toEqual({ type: 'leakAlert', at: null, by: '' });
  });
  it('points an SOS to the sender flat, a tank alert to the tank, everything else nowhere', () => {
    expect(alertTarget({ type: 'sosAlert', at: 1, by: 'u' }, 'a-201', layout, true)).toEqual({ kind: 'flat', id: layout.flats.find((f) => f.number === 'A-201')!.id });
    expect(alertTarget({ type: 'sosAlert', at: 1, by: 'u' }, 'Z-9', layout, true)).toEqual({ kind: 'none' });
    expect(alertTarget({ type: 'sosAlert', at: 1, by: 'u' }, null, layout, true)).toEqual({ kind: 'none' });
    expect(alertTarget({ type: 'tankSoon', at: 1, by: '' }, null, layout, true)).toEqual({ kind: 'facility', id: 'fac:tank:main' });
    expect(alertTarget({ type: 'tankSoon', at: 1, by: '' }, null, layout, false)).toEqual({ kind: 'none' });
    for (const t of ['leakAlert', 'fireAlert', 'waterAlert'] as const) expect(alertTarget({ type: t, at: 1, by: '' }, 'A-101', layout, true)).toEqual({ kind: 'none' });
  });
});
