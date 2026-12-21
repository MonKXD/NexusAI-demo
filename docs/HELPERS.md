# Domestic helpers (Phase 21)

A resident registers a helper (maid, driver, cook, cleaner, nanny, other). The app makes a 6-digit pass code. The guard types the code at the gate and taps **Log IN** or **Log OUT**.

- **Resident** (`/helpers`): add a helper (name, type, optional phone). Each card shows the pass code, status, days present this month, and last in/out. **Stop this pass** blocks the code; **Resume** turns it back on. The code is never changed.
- **Guard**: type the code, **Check code**, then Log IN / Log OUT. A stopped or unknown code shows "Do not let in" and the guard can **Record this refusal**.
- **Admin**: read-only list of all helpers (without pass codes) and the recent gate log.
- On **IN**, the resident gets a notice ("<name> (<type>) has arrived") and a phone alert if push is on.

## Honest limits
- A pass code alone is not proof of who is at the gate. The guard is told to check the face and name.
- Adding a helper needs internet (the code must be unique on the server). Logging at the gate works offline and syncs later.
- Codes are 6 digits, so they can be guessed. They only allow a log entry, never entry to the building.
- The gate log is written by the guard's app and is not tamper-proof.
- Translated in Phase 27 (machine drafts, see docs/TRANSLATIONS.md).

## Rules
`societies/{sid}/helpers/{code}` (doc id is the code; resident create; owner may change only `active`, `name`, `phone`; no delete) and `societies/{sid}/helperLog/{id}` (guard create only, never changed). The arrival notice must be written in the same batch as an IN row for that owner.
