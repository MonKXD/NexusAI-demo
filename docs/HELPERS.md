# Domestic helpers (Phase 21)

A resident registers a helper (maid, driver, cook, cleaner, nanny, other). The app makes a 6-digit pass code. The guard types the code at the gate and taps **Log IN** or **Log OUT**.

- **Resident** (`/helpers`): add a helper (name, type, optional phone). Each card shows the pass code, status, days present this month, and last in/out. **Stop this pass** blocks the code; **Resume** turns it back on. The code is never changed.
- **Guard**: type the code, **Check code**, then Log IN / Log OUT. A stopped or unknown code shows "Do not let in" and the guard can **Record this refusal**.
- **Admin**: read-only list of all helpers (without pass codes) and the recent gate log.
- On **IN**, the resident gets a notice ("<name> (<type>) has arrived") and a phone alert if push is on.

## Monthly attendance (Phase 31)
- On **Helpers**, a resident picks a month (this month or any of the 11 before) and taps **Save as CSV (Excel)** or **Save as PDF (print)**. Only the resident's own helpers are included. The guard and admin do not see this card.
- A day counts when the guard logged the helper **IN** at least once. The sheet shows a tick for each day present, the total days, the **total hours**, the weekday of each date, the helper's phone, and the **first IN and last OUT** time of each day. Hours are counted from the first IN to the last OUT, and only on days that have both (a day with no OUT adds 0 hours). A day with only an OUT, or only a refused entry, is not counted.
- The CSV has the tick grid first (with phone, days and hours) and a times table below it (with weekday and hours). It opens in Excel and Google Sheets.
- The PDF is a portrait A4 sheet made on the phone (nothing uploaded): days run down the page, each helper has a column with a tick and the IN-OUT times, Sundays are shaded, and a sign-off block (salary paid, date, signatures, notes) is at the end. Up to 4 helpers per page. Its font cannot draw Hindi, Gujarati or other scripts, so those letters show as "?". The CSV shows them correctly.
- Times use the phone's own clock and time zone. They come from the guard's app, so a wrong guard-phone clock gives wrong times.
- Untested: the downloads inside the Android, iOS and Windows app shells, Excel itself, printing the PDF, and a helper with a very long name.

## Photo (Phase 30)
- The resident can **Add photo** (camera or gallery) on a helper's card, **Change photo** or **Remove photo**. Only the resident who added the helper can do this.
- The photo is cut to a small square (up to 240 px, about 15 KB) on the phone and saved in its own record. No photo storage service is needed, so it stays free.
- The guard sees it **only after typing a valid pass code**, next to the name. The guard cannot list or browse photos. With no photo the guard sees "No photo on file."
- The admin list and the gate log show no photos.
- Untested: the camera and gallery pickers on real Android and iPhone phones, photo quality on real faces, and very old phones that cannot shrink images.

## Honest limits
- A photo is a help, not proof. The guard still has to look at the real face.
- A pass code alone is not proof of who is at the gate. The guard is told to check the face and name.
- Adding a helper needs internet (the code must be unique on the server). Logging at the gate works offline and syncs later.
- Codes are 6 digits, so they can be guessed. They only allow a log entry, never entry to the building.
- The gate log is written by the guard's app and is not tamper-proof.
- Translated in Phase 27 (machine drafts, see docs/TRANSLATIONS.md).

## Rules
`societies/{sid}/helpers/{code}` (doc id is the code; resident create; owner may change only `active`, `name`, `phone`; no delete) and `societies/{sid}/helperLog/{id}` (guard create only, never changed). The arrival notice must be written in the same batch as an IN row for that owner.
