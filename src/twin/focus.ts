import type { NoticeType } from '../data/types';
import { facilityId } from './facilities';
import { sameFlat, type TwinLayout } from './layout';

// "Show in 3D" on an alert. This file only works out WHERE an alert points (and is tested). Alerts from society-wide sensors
// (leak, fire, water quality) carry no place, so they open the whole-society view with a note. We never guess a place.

export const FLY_TYPES = ['leakAlert', 'fireAlert', 'waterAlert', 'tankSoon', 'sosAlert'] as const;
export type FlyType = (typeof FLY_TYPES)[number];

export const isFlyType = (t: string): t is FlyType => (FLY_TYPES as readonly string[]).includes(t);

/** The button is only for the alert types above, and only for roles that can open the 3D view (and so already see the alert). */
export function canShowIn3D(type: NoticeType | string, role: string | undefined): boolean {
  return isFlyType(type) && !!role && role !== 'visitor' && role !== 'superAdmin';
}

export const ALERT_LABEL: Record<FlyType, string> = { leakAlert: 'Leak alert', fireAlert: 'Fire alert', waterAlert: 'Water quality alert', tankSoon: 'Tank alert', sosAlert: 'SOS alert' };

/** The link the button opens: the alert type, when it happened, and (for an SOS) who sent it. */
export function alertLink(type: FlyType, at: Date | null, by?: string): string {
  const q = new URLSearchParams({ alert: type });
  if (at) q.set('t', String(at.getTime()));
  if (type === 'sosAlert' && by) q.set('by', by.slice(0, 128));
  return `/twin?${q.toString()}`;
}

export interface AlertFocus { type: FlyType; at: number | null; by: string }

/** Reads the link back. Anything that is not a known alert type gives null. */
export function parseAlert(search: string): AlertFocus | null {
  const q = new URLSearchParams(search);
  const type = q.get('alert') ?? '';
  if (!isFlyType(type)) return null;
  const t = Number(q.get('t'));
  return { type, at: Number.isFinite(t) && t > 0 ? t : null, by: (q.get('by') ?? '').slice(0, 128) };
}

export type AlertTarget = { kind: 'flat'; id: string } | { kind: 'facility'; id: string } | { kind: 'none' };

/**
 * Where the alert is. An SOS points to the flat its sender lives in (from the directory); a tank alert points to the water tank;
 * everything else, and anything we cannot find, has no place.
 */
export function alertTarget(f: AlertFocus, senderFlat: string | null, layout: TwinLayout, hasTank: boolean): AlertTarget {
  if (f.type === 'sosAlert' && senderFlat) {
    const hit = layout.flats.find((x) => sameFlat(x.number, senderFlat));
    if (hit) return { kind: 'flat', id: hit.id };
  }
  if (f.type === 'tankSoon' && hasTank) return { kind: 'facility', id: facilityId('tank', 'main') };
  return { kind: 'none' };
}
