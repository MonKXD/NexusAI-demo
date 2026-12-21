# Move in / move out checklist (Phase 26)

The admin starts a checklist for a flat and a person. The resident it is for can watch the progress. Nobody else can see it.

## Steps
**Move in:** approved in the app (ticks itself once the person is in the directory) · documents checked · gate pass / helpers registered · parking slot given.
**Move out:** all dues cleared (ticks itself when the flat has no unpaid bills) · parking slot and gate pass returned · flat inspected, keys returned · account closed (the last step: the admin ends the checklist).

The admin can Tick, Skip or Undo a hand step. A step the app cannot prove (still loading, or the person is not in the app) stays open; it is never ticked by guesswork. End checklist is enabled when every step above the last one is done or skipped.

## Where
`/moves` (admin and resident). The admin also has a Home link; a resident sees a progress card on Home while a checklist is open. Starting, ending and reopening are written to the audit log.

## Data
`societies/{sid}/moveChecklists/{id}`. Only the admin writes; the admin and the named person read. Rules tests: `rules-tests/move.test.ts`.

## Limits
- It does not close or delete the resident's account by itself. The admin does that in the usual screens.
- No documents are stored here, only a tick.
- Translated in Phase 27 (machine drafts, see docs/TRANSLATIONS.md).
- Auto steps use the viewer's data: unpaid bills are matched by flat.
