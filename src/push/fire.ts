/** Fire alert notices (Phase 19). Pure helpers, matched to the 10-minute slot in firestore.rules. */
export const FIRE_ROLES = ['societyAdmin', 'facility', 'guard', 'resident', 'maintenance', 'accountant'] as const;
export const FIRE_SLOT_MS = 600_000;
export const fireDocId = (role: string, now: number) => `fireAlert_${role}_${Math.floor(now / FIRE_SLOT_MS)}`;
/** Plain English on purpose: fire wording is never machine translated. */
export const FIRE_TEXT = {
  title: 'FIRE DETECTED',
  body: 'The fire sensor is reporting fire now. If you smell smoke or see flames, leave the building and call the fire brigade on 101. This is not a certified alarm.',
};
